import type { Channel, SizeBand } from "../clients";
import { settingDef, type Scope, type SettingValue } from "./catalogue";

/** Where a setting value is set. Exactly the fields its scope needs. */
export type Target =
  | { scope: "global" }
  | { scope: "size_band"; sizeBand: SizeBand }
  | { scope: "client"; clientId: string }
  | { scope: "client_channel"; clientId: string; channel: Channel };

export type StoredSetting = { key: string; target: Target; value: SettingValue };

/** What a client (or one of its channels) is being asked about. */
export type Subject = { clientId: string; sizeBand: SizeBand | null; channel?: Channel | null };

export type Source = "default" | Scope;

export type Effective = { value: SettingValue; from: Source };

export const SOURCE_LABELS: Record<Source, string> = {
  default: "Normal value",
  global: "Normal value",
  size_band: "from size band",
  client: "from client",
  client_channel: "from client + channel",
};

export function sameTarget(a: Target, b: Target): boolean {
  return targetKey(a) === targetKey(b);
}

/** One string per target, used as the database's unique key. */
export function targetKey(t: Target): string {
  switch (t.scope) {
    case "global":
      return "global";
    case "size_band":
      return `band:${t.sizeBand}`;
    case "client":
      return `client:${t.clientId}`;
    case "client_channel":
      return `cc:${t.clientId}:${t.channel}`;
  }
}

/**
 * The value a client or client + channel uses, and where it came from.
 * Most specific wins: client + channel over client over size band over global over the built-in default.
 * With no subject it is the global (normal) value.
 */
export function resolveSetting(key: string, stored: readonly StoredSetting[], subject?: Subject): Effective {
  const def = settingDef(key);
  if (!def) throw new Error(`Unknown setting ${key}`);
  const candidates: Target[] = [];
  if (subject) {
    if (subject.channel) candidates.push({ scope: "client_channel", clientId: subject.clientId, channel: subject.channel });
    candidates.push({ scope: "client", clientId: subject.clientId });
    if (subject.sizeBand) candidates.push({ scope: "size_band", sizeBand: subject.sizeBand });
  }
  candidates.push({ scope: "global" });
  for (const target of candidates) {
    if (!def.scopes.includes(target.scope)) continue;
    const hit = stored.find((s) => s.key === key && sameTarget(s.target, target));
    if (hit) return { value: hit.value, from: target.scope };
  }
  return { value: def.default, from: "default" };
}
