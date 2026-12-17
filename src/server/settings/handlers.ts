import { z } from "zod";
import { canSetAt } from "@/lib/auth/permissions";
import { CHANNEL_LABELS, CHANNELS, SIZE_BAND_LABELS, SIZE_BANDS, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { parseValue, settingDef, TEST_MODE_KEY, type SettingValue } from "@/lib/settings/catalogue";
import { targetKey, type Target } from "@/lib/settings/resolve";
import type { AppUser, Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { ensureSeed } from "../test-mode/handlers";

const targetSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("global") }).strict(),
  z.object({ scope: z.literal("size_band"), sizeBand: z.enum(SIZE_BANDS) }).strict(),
  z.object({ scope: z.literal("client"), clientId: z.string().min(1) }).strict(),
  z.object({ scope: z.literal("client_channel"), clientId: z.string().min(1), channel: z.enum(CHANNELS) }).strict(),
]);

const saveBody = z
  .object({
    key: z.string(),
    target: targetSchema,
    value: z.unknown(),
    reason: z.string().trim().max(500),
  })
  .strict();

export function scopeLabel(target: Target, client: Client | null): string {
  switch (target.scope) {
    case "global":
      return "Everyone (normal value)";
    case "size_band":
      return `${SIZE_BAND_LABELS[target.sizeBand]} size band`;
    case "client":
      return client?.name ?? "Unknown client";
    case "client_channel":
      return `${client?.name ?? "Unknown client"} · ${CHANNEL_LABELS[target.channel]}`;
  }
}

const ONLY_ADMINS = "Only Admins can change normal and size-band values. Editors can set exceptions on a client's Settings tab.";

const actorOf = (u: AppUser) => ({ id: u.id, name: u.name ?? u.email });

type Checked = { ok: true; client: Client | null } | { ok: false; status: number; error: string };

async function checkTarget(deps: Deps, target: Target): Promise<Checked> {
  if (target.scope !== "client" && target.scope !== "client_channel") return { ok: true, client: null };
  const client = await deps.clients.get(target.clientId);
  if (!client) return { ok: false, status: 404, error: "No such client." };
  if (target.scope === "client_channel" && !client.channels.includes(target.channel)) {
    return { ok: false, status: 400, error: `${client.name} doesn't run ${CHANNEL_LABELS[target.channel]}.` };
  }
  return { ok: true, client };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * F-22: change a setting at one scope, or remove it there (value null) so the next
 * scope down applies. A reason is required; the change and its log row are written together.
 */
export const saveSetting = guarded("clientSettings.write", async (req, { user, deps }) => {
  const parsed = saveBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Check the fields and try again." }, 400);
  const { key, target, reason } = parsed.data;
  // Editors may set client and channel exceptions; normal and size-band values stay Admin only.
  if (!canSetAt(user.role, target.scope)) return jsonResponse({ error: ONLY_ADMINS }, 403);

  const def = settingDef(key);
  if (!def) return jsonResponse({ error: "No such setting." }, 404);
  if (!def.scopes.includes(target.scope)) return jsonResponse({ error: "This setting can't be set there." }, 400);
  if (!reason) return jsonResponse({ error: "Say why you're making this change." }, 400);

  let value: SettingValue | null = null;
  if (parsed.data.value !== null) {
    const v = parseValue(def, parsed.data.value);
    if (!v.ok) return jsonResponse({ error: v.error }, 400);
    value = v.value;
  }

  // Speed (17 Dec): the client check and the current values are read at the same time.
  const [checked, stored] = await Promise.all([checkTarget(deps, target), deps.settingsStore.list()]);
  if (!checked.ok) return jsonResponse({ error: checked.error }, checked.status);

  const current = stored.find((s) => s.key === key && targetKey(s.target) === targetKey(target));
  if (same(current?.value, value)) return jsonResponse({ error: "That is already the value." }, 409);

  const entry = await deps.settingsStore.save({
    key,
    target,
    value,
    actor: actorOf(user),
    reason,
    subject: def.label,
    scopeLabel: scopeLabel(target, checked.client),
    clientId: checked.client?.id ?? null,
  });
  // Switching test mode on for the first time loads the seed, so the board is never empty in test mode.
  if (key === TEST_MODE_KEY && value === true) await ensureSeed(deps, user.id);
  return jsonResponse(entry, 201);
});

/** F-22: one click puts back the value from before a logged settings change. The restore is logged too. */
export const restoreChange = guarded("clientSettings.write", async (_req, { user, deps, params }) => {
  const id = Number(params.id);
  const entry = Number.isSafeInteger(id) ? await deps.changeLog.get(id) : null;
  if (!entry) return jsonResponse({ error: "No such change." }, 404);
  if (entry.kind !== "setting" || !entry.settingKey || !entry.settingTarget) {
    return jsonResponse({ error: "This change can't be restored here." }, 400);
  }
  if (!canSetAt(user.role, entry.settingTarget.scope)) return jsonResponse({ error: ONLY_ADMINS }, 403);
  if (entry.restoredById) return jsonResponse({ error: "This change has already been restored." }, 409);

  const def = settingDef(entry.settingKey);
  if (!def) return jsonResponse({ error: "That setting no longer exists." }, 409);
  const checked = await checkTarget(deps, entry.settingTarget);
  if (!checked.ok) return jsonResponse({ error: checked.error }, 409);

  const restored = await deps.settingsStore.save({
    key: entry.settingKey,
    target: entry.settingTarget,
    value: (entry.before ?? null) as SettingValue | null,
    actor: actorOf(user),
    reason: `Restored the value from before the change on ${formatWhen(entry.at)}`,
    subject: def.label,
    scopeLabel: scopeLabel(entry.settingTarget, checked.client),
    clientId: checked.client?.id ?? null,
    restoresId: entry.id,
  });
  if (entry.settingKey === TEST_MODE_KEY && entry.before === true) await ensureSeed(deps, user.id);
  return jsonResponse(restored, 201);
});
