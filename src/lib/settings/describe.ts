import { formatValue, settingDef } from "./catalogue";
import type { Target } from "./resolve";
import { extraDates, moneyCents, moneyWhole } from "../flights";

/** How an empty side of a settings change reads: the scope had no value of its own. */
export function describeSettingValue(key: string | null, target: Target | null, value: unknown): string {
  const def = key ? settingDef(key) : undefined;
  if (value === null || value === undefined) {
    if (!target || target.scope === "global") return def ? `${formatValue(def, def.default)} (default)` : "not set";
    return "normal value";
  }
  return formatValue(def, value);
}

const REMOVED: Record<string, string> = {
  deleted: "Deleted in HubSpot",
  left_pipeline: "Not in the Performance Pipeline",
  company_deleted: "Company deleted",
  merged: "Merged into another company",
};

/** Any change-log value in words: settings through their definition; clients and deals (ticket #4) as plain text. */
export function describeChange(e: { kind: string; scopeLabel: string; settingKey: string | null; settingTarget: Target | null }, value: unknown): string {
  if (e.kind === "setting") return describeSettingValue(e.settingKey, e.settingTarget, value);
  if (e.kind === "extra" && value && typeof value === "object") return describeExtra(value as Record<string, unknown>);
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return /budget/i.test(e.scopeLabel) ? `$${value.toLocaleString("en-AU", { maximumFractionDigits: 2 })}` : String(value);
  if (typeof value === "string") {
    if (e.scopeLabel === "Removed in HubSpot" && REMOVED[value]) return REMOVED[value];
    if (e.scopeLabel === "Mute alerts until" && /^\d{4}-\d{2}-\d{2}$/.test(value))
      return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    return value;
  }
  return JSON.stringify(value);
}

/** An Extra in the change log (ticket #16): "Boxing Day push · $2,000 · 10–19 Dec", or once ended "Ended: $1,700.00 spent, $300.00 unspent". */
function describeExtra(v: Record<string, unknown>): string {
  if (v.ended) return `Ended: ${moneyCents(Number(v.spent))} spent, ${moneyCents(Number(v.unspent))} unspent`;
  const dates = typeof v.start === "string" && typeof v.end === "string" ? ` · ${extraDates(v.start, v.end)}` : "";
  return `${String(v.name)} · ${moneyWhole(Number(v.amount))}${dates}${v.clientApproved ? " · client approved" : ""}`;
}
