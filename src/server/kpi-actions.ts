import { z } from "zod";
import { agencyToday, clientView } from "@/lib/client-state";
import type { Channel, Client } from "@/lib/clients";
import {
  CLIENT_TYPES,
  KPI_KEYS,
  OVERALL,
  applyTemplate,
  cleanSetup,
  diffSetup,
  emptySetup,
  kpiApplies,
  scopeLabel,
  type ClientKpiSetup,
  type ClientType,
  type KpiScope,
} from "@/lib/kpis";
import type { Deps, KpiLogEntry } from "./deps";
import { guarded, jsonResponse } from "./guard";
import { runKpiAlerts } from "./kpis";

// Ticket #17 (F-18, AC-07, AC-12): set a client's KPIs and targets, or apply a client type's
// template to several clients at once. Editors and Admins, checked on the server. A reason
// is required; every change is written to the change log with who, when, old and new, in
// the same transaction as the change. KPI alerts for the client are judged again straight
// away, so switching a KPI off closes its alert.

const SCOPES = ["overall", "google_ads", "meta", "microsoft", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt"] as const;
const line = z.object({ kpi: z.enum(KPI_KEYS), target: z.number().positive().finite().nullable() }).strict();
const scopeSetup = z.object({ main: z.enum(KPI_KEYS).nullable(), kpis: z.array(line).max(KPI_KEYS.length) }).strict();
const reason = z.string().trim().min(1, "Say why: it's saved in the change log.").max(500);

const saveBody = z
  .object({
    clientId: z.string().uuid(),
    clientType: z.enum(CLIENT_TYPES).nullable(),
    scopes: z.partialRecord(z.enum(SCOPES), scopeSetup),
    reason,
  })
  .strict();

const templateBody = z
  .object({
    clientIds: z.array(z.string().uuid()).min(1, "Choose at least one client.").max(200),
    template: z.enum(["lead_gen", "ecommerce", "awareness"]),
    reason,
  })
  .strict();

/** The channels a client runs now (live channel deals with a channel). */
async function liveChannels(deps: Deps, client: Client): Promise<Channel[]> {
  const [deals, links] = await Promise.all([deps.deals.list(), deps.linkedAccounts.list()]);
  const v = clientView(client, deals, agencyToday(deps.now()), new Set(links.map((l) => l.dealId)));
  return [...new Set(v.liveLines.flatMap((d) => (d.channel ? [d.channel] : [])))];
}

/** The change-log lines for a setup change: "Leaselab · Google Ads", "KPIs and targets", old → new. */
export function logLines(client: Pick<Client, "name">, before: ClientKpiSetup, after: ClientKpiSetup): KpiLogEntry[] {
  return diffSetup(before, after).map((l) =>
    l.scope === "type"
      ? { subject: client.name, scopeLabel: "Client type", before: l.before, after: l.after }
      : { subject: `${client.name} · ${scopeLabel(l.scope as KpiScope)}`, scopeLabel: "KPIs and targets", before: l.before, after: l.after },
  );
}

export const saveKpiSetup = guarded("kpiTargets.write", async (req, { user, deps }) => {
  const parsed = saveBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the targets." }, 400);
  const { clientId, clientType, scopes, reason: why } = parsed.data;
  const client = await deps.clients.get(clientId);
  if (!client) return jsonResponse({ error: "No such client." }, 404);
  const channels = await liveChannels(deps, client);
  for (const [scope, sc] of Object.entries(scopes) as [KpiScope, z.infer<typeof scopeSetup>][]) {
    if (scope !== OVERALL && !channels.includes(scope)) return jsonResponse({ error: `${client.name} doesn't run ${scopeLabel(scope)} now.` }, 400);
    const bad = sc.kpis.find((l) => !kpiApplies(l.kpi, scope));
    if (bad) return jsonResponse({ error: `${bad.kpi.toUpperCase()} can't be set on ${scopeLabel(scope)}.` }, 400);
  }
  const before = (await deps.kpis.list()).find((s) => s.clientId === clientId) ?? emptySetup(clientId);
  const after = cleanSetup({ clientId, clientType, scopes }, channels);
  const log = logLines(client, before, after);
  if (!log.length) return jsonResponse({ error: "Nothing has changed yet." }, 409);
  const entries = await deps.kpis.save({ setup: after, actor: { id: user.id, name: user.name ?? user.email }, reason: why, log });
  const alerts = await runKpiAlerts(deps, { runId: null, clientId });
  return jsonResponse({ setup: after, changes: entries.length, alerts: { opened: alerts.opened.map((a) => a.ref), closed: alerts.closed.map((a) => a.ref) } }, 200);
});

/** What a template would fill, per client: used by the preview and by the save, so they always agree. */
export function templatePlan(setups: ClientKpiSetup[], clients: { client: Client; channels: Channel[] }[], template: ClientType) {
  return clients.map(({ client, channels }) => {
    const before = setups.find((s) => s.clientId === client.id) ?? emptySetup(client.id);
    const after = applyTemplate(before, template, channels);
    return { client, channels, before, after, log: logLines(client, before, after) };
  });
}

export const applyKpiTemplate = guarded("kpiTargets.write", async (req, { user, deps }) => {
  const parsed = templateBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Choose clients and a template." }, 400);
  const { clientIds, template, reason: why } = parsed.data;
  const all = await deps.clients.list();
  const chosen = clientIds.map((id) => all.find((c) => c.id === id));
  if (chosen.some((c) => !c)) return jsonResponse({ error: "One of those clients isn't there any more. Refresh and try again." }, 404);
  const withChannels = await Promise.all((chosen as Client[]).map(async (client) => ({ client, channels: await liveChannels(deps, client) })));
  const plan = templatePlan(await deps.kpis.list(), withChannels, template).filter((p) => p.log.length);
  if (!plan.length) return jsonResponse({ error: "Nothing to fill: these clients already have this type's KPIs and a main KPI on every channel." }, 409);
  const actor = { id: user.id, name: user.name ?? user.email };
  let changes = 0;
  for (const p of plan) {
    changes += (await deps.kpis.save({ setup: p.after, actor, reason: why, log: p.log })).length;
    await runKpiAlerts(deps, { runId: null, clientId: p.client.id });
  }
  return jsonResponse({ clients: plan.length, changes }, 200);
});
