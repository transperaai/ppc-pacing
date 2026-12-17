import { CHANNEL_LABELS, SIZE_BAND_LABELS, type Client, type SizeBand } from "../clients";
import { CATALOGUE, formatValue, SETTING_GROUPS, type SettingDef } from "./catalogue";
import { resolveSetting, targetKey, type StoredSetting, type Target } from "./resolve";

/** The normal (global) value has been changed from the built-in default. */
export function isChangedFromDefault(def: SettingDef, stored: readonly StoredSetting[]): boolean {
  const own = stored.find((s) => s.key === def.key && s.target.scope === "global");
  return own !== undefined && JSON.stringify(own.value) !== JSON.stringify(def.default);
}

/** Size band, client and channel values: everything that isn't the normal value. */
export const exceptionsOf = (stored: readonly StoredSetting[], key?: string) =>
  stored.filter((s) => s.target.scope !== "global" && (!key || s.key === key));

/** "Only changed" keeps a setting that differs from its default or has any exception. */
export const changedOrExcepted = (def: SettingDef, stored: readonly StoredSetting[]) =>
  isChangedFromDefault(def, stored) || exceptionsOf(stored, def.key).length > 0;

/** "Find a setting" matches the name, the help and the group, ignoring case. */
export function matchesSearch(def: SettingDef, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const group = SETTING_GROUPS.find((g) => g.id === def.group)?.name ?? "";
  return `${def.label} ${def.help} ${def.section} ${group}`.toLowerCase().includes(needle);
}

/** What a band, client or channel would use without its own value: the next scope down. */
export function valueWithout(key: string, stored: readonly StoredSetting[], target: Target, sizeBand: SizeBand | null) {
  const rest = stored.filter((s) => !(s.key === key && targetKey(s.target) === targetKey(target)));
  if (target.scope === "global" || target.scope === "size_band") return resolveSetting(key, rest);
  const channel = target.scope === "client_channel" ? target.channel : null;
  return resolveSetting(key, rest, { clientId: target.clientId, sizeBand, channel });
}

/** The client's normal value: its size band's, or the global one. Shown as "Normal: …" on its Settings tab. */
export function clientNormal(def: SettingDef, stored: readonly StoredSetting[], sizeBand: SizeBand | null) {
  return resolveSetting(def.key, stored.filter((s) => s.target.scope === "global" || s.target.scope === "size_band"), { clientId: "", sizeBand });
}

/** Settings a client can have its own value for, in catalogue order. */
export const CLIENT_SCOPED = CATALOGUE.filter((d) => d.scopes.includes("client") || d.scopes.includes("client_channel"));

/** "All channels" or "Google Ads only", for a client's own value. */
export const exceptionWhere = (t: Target) => (t.scope === "client_channel" ? `${CHANNEL_LABELS[t.channel]} only` : "All channels");

/** "Medium clients" or "MUJI", for the Overrides list. */
export function exceptionOwner(t: Target, client: Client | null): string {
  if (t.scope === "size_band") return `${SIZE_BAND_LABELS[t.sizeBand]} clients`;
  if (t.scope === "global") return "Everyone";
  return client?.name ?? "Unknown client";
}

/** Each setting's value at one target, as the Change pop-up shows it ("Now: +15%"), or null when not set there. */
export function currentAt(stored: readonly StoredSetting[], target: Target): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const d of CATALOGUE) {
    const hit = stored.find((s) => s.key === d.key && targetKey(s.target) === targetKey(target));
    out[d.key] = hit ? formatValue(d, hit.value) : null;
  }
  return out;
}

/**
 * The stored values one client's Settings tab needs: the normal and size-band values and the
 * client's own. Another client's values are left out, since the tab is sent to the browser.
 */
export const settingsFor = (stored: StoredSetting[], clientId: string): StoredSetting[] =>
  stored.filter((s) => (s.target.scope !== "client" && s.target.scope !== "client_channel") || s.target.clientId === clientId);
