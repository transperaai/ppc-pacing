import type { Channel } from "@/lib/clients";
import { applyTemplate, changeWords, formatKpi, KPIS, kpiOfAlertType, mainOf, OVERALL, scopeLabel, type ClientKpiSetup, type ClientType, type KpiKey, type KpiReading, type KpiScope } from "@/lib/kpis";

// Ticket #17: KPI readings turned into what the screens show (plain data, so client
// components can take it). The board, the client page and KPI targets all word a KPI the
// same way through these.

/** One KPI chip: "ROAS 2.58× ▲1% vs target". */
export type KpiChipView = { kpi: KpiKey; name: string; value: string; change?: string; good?: boolean; against?: string; alert: boolean; title: string };

const STATE_WORDS: Record<KpiReading["state"], string> = {
  breach: "On alert",
  watch: "Past the threshold on the latest day",
  ok: "Within threshold",
  low: "Not enough volume to judge",
  nodata: "No figures yet",
};

export function chipOf(r: KpiReading, alerting: boolean): KpiChipView {
  const c = changeWords(r);
  const ref = r.target !== null ? `Target ${formatKpi(r.kpi, r.target)}` : "No target: compared with its 4-week average";
  return {
    kpi: r.kpi,
    name: KPIS[r.kpi].name,
    value: formatKpi(r.kpi, r.value),
    change: c ? c.text.replace(/ vs .*$/, "") : undefined,
    good: c?.good,
    against: c ? c.text.replace(/^.* (vs .*)$/, "$1") : undefined,
    alert: alerting,
    title: `${ref}. ${STATE_WORDS[r.state]}.`,
  };
}

/** A channel's chips, its alerting KPIs marked. */
export function chipsOf(readings: readonly KpiReading[], alertTypes: readonly string[]): KpiChipView[] {
  const alerting = new Set(alertTypes.map(kpiOfAlertType).filter(Boolean));
  return readings.map((r) => chipOf(r, alerting.has(r.kpi)));
}

/** What the KPI edit pop-up needs for one client. */
export type KpiEditorClient = {
  id: string;
  name: string;
  channels: Channel[];
  setup: ClientKpiSetup;
  /** The latest window's value of each KPI, formatted, per scope. */
  now: Partial<Record<KpiScope, Partial<Record<KpiKey, string>>>>;
  /** KPIs on alert now, per scope. */
  alerting: Partial<Record<KpiScope, KpiKey[]>>;
  /** The scope Set up opens on: the first channel with no main KPI. */
  firstMissing: KpiScope | null;
  rule: string;
};

/** What a client type's template would fill on one client, scope by scope (the bulk dialog's preview). */
export function templateFills(s: ClientKpiSetup, type: ClientType, channels: readonly Channel[]): { scope: KpiScope; label: string; main: KpiKey | null; add: KpiKey[] }[] {
  const after = applyTemplate(s, type, channels);
  return ([...channels, OVERALL] as KpiScope[]).flatMap((scope) => {
    const was = s.scopes[scope];
    const now = after.scopes[scope];
    if (!now) return [];
    const add = now.kpis.filter((l) => !was?.kpis.some((x) => x.kpi === l.kpi)).map((l) => l.kpi);
    const main = mainOf(s, scope) ? null : now.main;
    return add.length || main ? [{ scope, label: scopeLabel(scope), main, add }] : [];
  });
}
