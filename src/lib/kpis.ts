import { CHANNEL_LABELS, type Channel } from "./clients";
import { addDays } from "./windsor-load";

// KPI targets and KPI alerts (ticket #17; F-17, F-18; AC-07). Plain functions, so the
// rules are tested without a database:
//
// - Which KPIs exist, which way is worse and what volume each needs.
// - Client types and their templates (Lead gen, Ecommerce, Awareness, Custom).
// - A client's KPI setup: per channel (and Overall), the KPIs switched on, each with a
//   target or none (baseline only), and the main KPI.
// - The rule: worse than target, or than its previous 4-week average, by more than 20%,
//   for 2 days in a row, measured over the last 7 days; never below 10 conversions
//   (1,000 impressions for the impression-based KPIs).
// - What changed between two setups, in words, for the change log.

export const KPI_KEYS = ["cpa", "roas", "cpm", "cpc", "ctr", "conv", "cvr", "value", "islost", "freq"] as const;
export type KpiKey = (typeof KPI_KEYS)[number];

type Unit = "money" | "ratio" | "percent" | "count" | "number" | "dollars";

export type KpiDef = {
  name: string;
  /** "higher": a higher value is worse (CPA, CPM, CPC, IS lost, frequency); "lower": a lower value is worse. */
  worse: "higher" | "lower";
  /** What counts as enough volume: conversions, or impressions. */
  volume: "conv" | "impr";
  unit: Unit;
  /** Only these channels report it. */
  only?: readonly Channel[];
  /** Channels that don't report what it needs. */
  not?: readonly Channel[];
  /** Shown for the whole client (Overall). Platform-only measures (IS lost, frequency) aren't. */
  overall: boolean;
};

export const KPIS: Record<KpiKey, KpiDef> = {
  cpa: { name: "CPA", worse: "higher", volume: "conv", unit: "money", overall: true },
  // LinkedIn reports no conversion value through Windsor.
  roas: { name: "ROAS", worse: "lower", volume: "conv", unit: "ratio", not: ["linkedin"], overall: true },
  cpm: { name: "CPM", worse: "higher", volume: "impr", unit: "money", overall: true },
  cpc: { name: "CPC", worse: "higher", volume: "impr", unit: "money", overall: true },
  ctr: { name: "CTR", worse: "lower", volume: "impr", unit: "percent", overall: true },
  conv: { name: "Conversions", worse: "lower", volume: "conv", unit: "count", overall: true },
  cvr: { name: "Conv. rate", worse: "lower", volume: "conv", unit: "percent", overall: true },
  value: { name: "Conv. value", worse: "lower", volume: "conv", unit: "dollars", not: ["linkedin"], overall: true },
  islost: { name: "IS lost (budget)", worse: "higher", volume: "impr", unit: "percent", only: ["google_ads", "microsoft"], overall: false },
  freq: { name: "Frequency", worse: "higher", volume: "impr", unit: "number", only: ["meta", "linkedin", "pinterest", "reddit"], overall: false },
};

export const OVERALL = "overall" as const;
/** Where a KPI is set: one channel, or the whole client ("overall", shown but never alerted). */
export type KpiScope = Channel | typeof OVERALL;

export const scopeLabel = (s: KpiScope) => (s === OVERALL ? "Overall" : CHANNEL_LABELS[s]);

/** Whether a KPI can be set on a channel (or Overall). */
export function kpiApplies(k: KpiKey, scope: KpiScope): boolean {
  const d = KPIS[k];
  if (scope === OVERALL) return d.overall;
  return (!d.only || d.only.includes(scope)) && !d.not?.includes(scope);
}

export const isKpiKey = (v: unknown): v is KpiKey => typeof v === "string" && (KPI_KEYS as readonly string[]).includes(v);

/* ---------------- Client types ---------------- */

export const CLIENT_TYPES = ["lead_gen", "ecommerce", "awareness", "custom"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export type ClientTemplate = { name: string; main: KpiKey | null; kpis: readonly KpiKey[] };

/** The client types and what each switches on (settings inventory §4). Custom has no template. */
export const TEMPLATES: Record<ClientType, ClientTemplate> = {
  lead_gen: { name: "Lead gen", main: "cpa", kpis: ["cpa", "conv", "cvr", "ctr"] },
  ecommerce: { name: "Ecommerce", main: "roas", kpis: ["roas", "value", "cpa"] },
  awareness: { name: "Awareness", main: "cpm", kpis: ["cpm", "ctr", "freq"] },
  custom: { name: "Custom", main: null, kpis: [] },
};

export const isClientType = (v: unknown): v is ClientType => typeof v === "string" && (CLIENT_TYPES as readonly string[]).includes(v);

/* ---------------- A client's setup ---------------- */

/** One KPI switched on: its target, or null to compare only with its own 4-week average. */
export type KpiLine = { kpi: KpiKey; target: number | null };
export type ScopeSetup = { main: KpiKey | null; kpis: KpiLine[] };
export type ClientKpiSetup = { clientId: string; clientType: ClientType | null; scopes: Partial<Record<KpiScope, ScopeSetup>> };

export const emptySetup = (clientId: string): ClientKpiSetup => ({ clientId, clientType: null, scopes: {} });

/** The KPIs switched on for a scope, in the standard order. */
export const kpisOn = (s: ClientKpiSetup, scope: KpiScope): KpiLine[] =>
  [...(s.scopes[scope]?.kpis ?? [])].sort((a, b) => KPI_KEYS.indexOf(a.kpi) - KPI_KEYS.indexOf(b.kpi));

/** The scope's main KPI, if it is set and switched on. */
export function mainOf(s: ClientKpiSetup, scope: KpiScope): KpiKey | null {
  const sc = s.scopes[scope];
  return sc?.main && sc.kpis.some((l) => l.kpi === sc.main) ? sc.main : null;
}

/** The client's main KPI for the Main KPI tile and the KPI targets list: Overall's, else its type's default. */
export function overallMain(s: ClientKpiSetup): { kpi: KpiKey | null; fromType: boolean } {
  const m = mainOf(s, OVERALL);
  if (m) return { kpi: m, fromType: false };
  const t = s.clientType ? TEMPLATES[s.clientType].main : null;
  return { kpi: t, fromType: !!t };
}

/** Complete: every channel the client runs has a main KPI (a blank target still counts). */
export function setupProgress(s: ClientKpiSetup, channels: readonly Channel[]) {
  const missing = channels.filter((c) => !mainOf(s, c));
  return { complete: channels.length > 0 && missing.length === 0, missing, have: channels.length - missing.length, of: channels.length };
}

/** Whether any channel has a KPI switched on. None: pacing alerts only. */
export const hasAnyKpis = (s: ClientKpiSetup, channels: readonly Channel[]) => channels.some((c) => kpisOn(s, c).length > 0);

/**
 * Apply a client type's template, filling only what is missing: its KPIs are switched on
 * where they are off (no target), a scope with no main KPI gets the type's (or its first
 * KPI that applies), and existing KPIs and targets are kept. Overall is filled the same way.
 * The client takes the type if it has none.
 */
export function applyTemplate(s: ClientKpiSetup, type: ClientType, channels: readonly Channel[]): ClientKpiSetup {
  const t = TEMPLATES[type];
  const scopes: ClientKpiSetup["scopes"] = { ...s.scopes };
  for (const scope of [...channels, OVERALL] as KpiScope[]) {
    const fits = t.kpis.filter((k) => kpiApplies(k, scope));
    if (!fits.length) continue;
    const cur = s.scopes[scope] ?? { main: null, kpis: [] };
    const kpis = [...cur.kpis, ...fits.filter((k) => !cur.kpis.some((l) => l.kpi === k)).map((k) => ({ kpi: k, target: null }))];
    const hasMain = cur.main && kpis.some((l) => l.kpi === cur.main);
    const main = hasMain ? cur.main : t.main && fits.includes(t.main) ? t.main : fits[0];
    scopes[scope] = { main, kpis };
  }
  return { ...s, clientType: s.clientType ?? type, scopes };
}

/**
 * Change a client's type in the edit pop-up: every scope switches to the new type's KPIs
 * (its main KPI as main); targets for KPIs that stay are kept.
 */
export function switchType(s: ClientKpiSetup, type: ClientType, channels: readonly Channel[]): ClientKpiSetup {
  const t = TEMPLATES[type];
  if (type === "custom") return { ...s, clientType: type };
  const scopes: ClientKpiSetup["scopes"] = {};
  for (const scope of [...channels, OVERALL] as KpiScope[]) {
    const fits = t.kpis.filter((k) => kpiApplies(k, scope));
    if (!fits.length) continue;
    const old = s.scopes[scope]?.kpis ?? [];
    scopes[scope] = { main: t.main && fits.includes(t.main) ? t.main : fits[0], kpis: fits.map((k) => ({ kpi: k, target: old.find((l) => l.kpi === k)?.target ?? null })) };
  }
  return { ...s, clientType: type, scopes };
}

/** A setup made safe to store: known KPIs only, each where it applies, once; targets positive; main among those on. */
export function cleanSetup(s: ClientKpiSetup, channels: readonly Channel[]): ClientKpiSetup {
  const scopes: ClientKpiSetup["scopes"] = {};
  for (const scope of [...channels, OVERALL] as KpiScope[]) {
    const sc = s.scopes[scope];
    if (!sc) continue;
    const seen = new Set<KpiKey>();
    const kpis = sc.kpis.filter((l) => isKpiKey(l.kpi) && kpiApplies(l.kpi, scope) && !seen.has(l.kpi) && seen.add(l.kpi));
    if (!kpis.length) continue;
    const main = sc.main && kpis.some((l) => l.kpi === sc.main) ? sc.main : kpis[0].kpi;
    scopes[scope] = { main, kpis: kpis.map((l) => ({ kpi: l.kpi, target: l.target !== null && Number.isFinite(l.target) && l.target > 0 ? round(l.target, 4) : null })) };
  }
  return { clientId: s.clientId, clientType: s.clientType, scopes };
}

/* ---------------- Formatting ---------------- */

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** "$44.22", "2.58×", "2.03%", "60", "1.90", "$4,210". */
export function formatKpi(k: KpiKey, v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  switch (KPIS[k].unit) {
    case "money":
      return `$${v.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    case "dollars":
      return `$${Math.round(v).toLocaleString("en-AU")}`;
    case "ratio":
      return `${v.toFixed(2)}×`;
    case "percent":
      return `${(v * 100).toFixed(k === "islost" ? 1 : 2)}%`;
    case "count":
      return Number.isInteger(round(v, 2)) ? Math.round(v).toLocaleString("en-AU") : v.toLocaleString("en-AU", { maximumFractionDigits: 1 });
    case "number":
      return v.toFixed(2);
  }
}

/** A target as typed in the pop-up: percentages as percent ("1.8" for 1.8%), the rest as they read. */
export const targetToInput = (k: KpiKey, v: number | null) => (v === null ? "" : KPIS[k].unit === "percent" ? String(round(v * 100, 4)) : String(round(v, 4)));

/** Read a typed target back: "$80" → 80, "1.8%" → 0.018. Blank → null (no target). Not a positive number → NaN. */
export function targetFromInput(k: KpiKey, raw: string): number | null {
  const t = raw.replace(/[$,×x%\s]/gi, "");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return Number.NaN;
  return KPIS[k].unit === "percent" ? Number((n / 100).toFixed(8)) : n;
}

export const unitHint = (k: KpiKey) => ({ money: "$", dollars: "$", ratio: "×", percent: "%", count: "", number: "" })[KPIS[k].unit];

/** A scope's KPIs in words, for the change log: "CPA $80.00 (main) · CTR vs 4-wk avg". */
export function describeScope(sc: ScopeSetup | undefined): string {
  if (!sc || !sc.kpis.length) return "No KPIs";
  return [...sc.kpis]
    .sort((a, b) => KPI_KEYS.indexOf(a.kpi) - KPI_KEYS.indexOf(b.kpi))
    .map((l) => `${KPIS[l.kpi].name} ${l.target === null ? "vs 4-wk avg" : formatKpi(l.kpi, l.target)}${sc.main === l.kpi ? " (main)" : ""}`)
    .join(" · ");
}

export type KpiLogLine = { scope: KpiScope | "type"; scopeLabel: string; before: string; after: string };

/** What changed between two setups, one line per scope (and one for the client type). */
export function diffSetup(before: ClientKpiSetup, after: ClientKpiSetup): KpiLogLine[] {
  const out: KpiLogLine[] = [];
  const typeName = (t: ClientType | null) => (t ? TEMPLATES[t].name : "Not set");
  if (before.clientType !== after.clientType) out.push({ scope: "type", scopeLabel: "Client type", before: typeName(before.clientType), after: typeName(after.clientType) });
  const scopes = new Set([...Object.keys(before.scopes), ...Object.keys(after.scopes)] as KpiScope[]);
  const order = (s: KpiScope) => (s === OVERALL ? -1 : Object.keys(CHANNEL_LABELS).indexOf(s));
  for (const scope of [...scopes].sort((a, b) => order(a) - order(b))) {
    const b = describeScope(before.scopes[scope]);
    const a = describeScope(after.scopes[scope]);
    if (a !== b) out.push({ scope, scopeLabel: `${scopeLabel(scope)} KPIs`, before: b, after: a });
  }
  return out;
}

/* ---------------- The rule ---------------- */

/** The rule's settings (Settings → KPI alerts; global or per client + channel). */
export type KpiRules = {
  /** Worse than target or 4-week average by more than this percent. */
  threshold: number;
  /** Days in the measurement window. */
  windowDays: number;
  /** Days in a row the window must be past the threshold. */
  daysInRow: number;
  /** Weeks in the baseline (the previous weeks' average). */
  baselineWeeks: number;
  minConversions: number;
  minImpressions: number;
};

export const DEFAULT_RULES: KpiRules = { threshold: 20, windowDays: 7, daysInRow: 2, baselineWeeks: 4, minConversions: 10, minImpressions: 1000 };

/** Days of figures a channel needs for its KPIs to be judged fully: window, baseline, and the days in a row. */
export const historyDays = (r: KpiRules) => r.windowDays + r.baselineWeeks * 7 + r.daysInRow - 1;

/** One day's figures for a client channel, campaign level, every linked account added. */
export type DayFigures = {
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  /** Null where the channel reports no conversion value. */
  value: number | null;
  /** IS lost to budget × impressions, over the rows that report it, and those rows' impressions. */
  lostWeighted: number;
  lostImpressions: number;
  /** Frequency × impressions, over the rows that report it, and those rows' impressions. */
  freqWeighted: number;
  freqImpressions: number;
};

type Totals = Omit<DayFigures, "date"> & { days: number };

const ZERO: Totals = { spend: 0, impressions: 0, clicks: 0, conversions: 0, value: null, lostWeighted: 0, lostImpressions: 0, freqWeighted: 0, freqImpressions: 0, days: 0 };

function totals(fig: ReadonlyMap<string, DayFigures>, from: string, to: string): Totals {
  const t = { ...ZERO };
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const f = fig.get(d);
    if (!f) continue;
    t.days++;
    t.spend += f.spend;
    t.impressions += f.impressions;
    t.clicks += f.clicks;
    t.conversions += f.conversions;
    if (f.value !== null) t.value = (t.value ?? 0) + f.value;
    t.lostWeighted += f.lostWeighted;
    t.lostImpressions += f.lostImpressions;
    t.freqWeighted += f.freqWeighted;
    t.freqImpressions += f.freqImpressions;
  }
  return t;
}

/** A stored campaign-level row, as far as KPIs need it. */
export type KpiSourceRow = {
  clientId: string;
  channel: string;
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversionValue: number | null;
  budgetLostImpressionShare: number | null;
  frequency: number | null;
};

/** Campaign rows added up per client + channel + day. */
export function kpiDays(rows: readonly KpiSourceRow[]): (DayFigures & { clientId: string; channel: string })[] {
  const out = new Map<string, DayFigures & { clientId: string; channel: string }>();
  for (const r of rows) {
    const key = `${r.clientId}|${r.channel}|${r.date}`;
    const p = out.get(key) ?? { clientId: r.clientId, channel: r.channel, date: r.date, spend: 0, impressions: 0, clicks: 0, conversions: 0, value: null, lostWeighted: 0, lostImpressions: 0, freqWeighted: 0, freqImpressions: 0 };
    p.spend = round(p.spend + r.spend, 2);
    p.impressions += r.impressions;
    p.clicks += r.clicks;
    p.conversions = round(p.conversions + r.conversions, 2);
    if (r.conversionValue !== null) p.value = round((p.value ?? 0) + r.conversionValue, 2);
    if (r.budgetLostImpressionShare !== null && r.impressions > 0) {
      p.lostWeighted += r.budgetLostImpressionShare * r.impressions;
      p.lostImpressions += r.impressions;
    }
    if (r.frequency !== null && r.frequency > 0 && r.impressions > 0) {
      p.freqWeighted += r.frequency * r.impressions;
      p.freqImpressions += r.impressions;
    }
    out.set(key, p);
  }
  return [...out.values()];
}

/** One client channel's days, keyed by date. */
export function figuresFor(all: readonly (DayFigures & { clientId: string; channel: string })[], clientId: string, channel: string): Map<string, DayFigures> {
  return new Map(all.filter((f) => f.clientId === clientId && f.channel === channel).map((f) => [f.date, f]));
}

/** Add several channels' days together (Overall). */
export function addFigures(...maps: ReadonlyMap<string, DayFigures>[]): Map<string, DayFigures> {
  const out = new Map<string, DayFigures>();
  for (const m of maps)
    for (const [d, f] of m) {
      const p = out.get(d);
      out.set(
        d,
        p
          ? {
              date: d,
              spend: p.spend + f.spend,
              impressions: p.impressions + f.impressions,
              clicks: p.clicks + f.clicks,
              conversions: p.conversions + f.conversions,
              value: p.value === null && f.value === null ? null : (p.value ?? 0) + (f.value ?? 0),
              lostWeighted: p.lostWeighted + f.lostWeighted,
              lostImpressions: p.lostImpressions + f.lostImpressions,
              freqWeighted: p.freqWeighted + f.freqWeighted,
              freqImpressions: p.freqImpressions + f.freqImpressions,
            }
          : { ...f },
      );
    }
  return out;
}

const div = (a: number, b: number) => (b > 0 ? a / b : null);

/** A KPI's value over some figures. Counts (conversions, value) are totals for the period. */
function valueOf(k: KpiKey, t: Totals): number | null {
  if (!t.days) return null;
  switch (k) {
    case "cpa":
      return div(t.spend, t.conversions);
    case "roas":
      return t.value === null ? null : div(t.value, t.spend);
    case "cpm":
      return t.impressions > 0 ? (t.spend / t.impressions) * 1000 : null;
    case "cpc":
      return div(t.spend, t.clicks);
    case "ctr":
      return div(t.clicks, t.impressions);
    case "conv":
      return t.conversions;
    case "cvr":
      return div(t.conversions, t.clicks);
    case "value":
      return t.value;
    case "islost":
      return div(t.lostWeighted, t.lostImpressions);
    case "freq":
      return div(t.freqWeighted, t.freqImpressions);
  }
}

const isCount = (k: KpiKey) => k === "conv" || k === "value";

/** How much worse a value is than a reference, as a share (0.25 = 25% worse; negative = better). Null without both. */
export function worseBy(k: KpiKey, cur: number | null, ref: number | null): number | null {
  if (cur === null || ref === null || !(ref > 0)) return null;
  return round(KPIS[k].worse === "higher" ? cur / ref - 1 : 1 - cur / ref, 6);
}

export type KpiState =
  /** Past the threshold every day of the run: a KPI alert. */
  | "breach"
  /** Past the threshold on the latest day only. */
  | "watch"
  /** Within the threshold. */
  | "ok"
  /** Not enough conversions (or impressions) in the window to judge. */
  | "low"
  /** No figures for the window. */
  | "nodata";

export type KpiDay = { end: string; value: number | null; baseline: number | null; vsTarget: number | null; vsBaseline: number | null; volume: number; volumeOk: boolean; breach: boolean };

export type KpiReading = {
  kpi: KpiKey;
  target: number | null;
  /** The latest window's value (the 7 days to the newest day with figures). */
  value: number | null;
  /** Its previous 4-week average (per window, for counts). Null without enough history. */
  baseline: number | null;
  vsTarget: number | null;
  vsBaseline: number | null;
  state: KpiState;
  /** Conversions or impressions in the latest window, and the minimum. */
  volume: number;
  minVolume: number;
  days: KpiDay[];
  /** Which reference the change is shown against: the target, or the 4-week average. */
  shownAgainst: "target" | "baseline" | null;
  /** The change against it (positive = worse). */
  shownWorseBy: number | null;
};

/**
 * Judge one KPI on one client channel. The window is the `windowDays` to each of the last
 * `daysInRow` days with figures; the baseline is the `baselineWeeks` before each window.
 * A day breaches when there is enough volume and the value is worse than its target, or
 * than its baseline, by more than the threshold (a KPI with no target: baseline only).
 */
export function readKpi(k: KpiKey, target: number | null, fig: ReadonlyMap<string, DayFigures>, dataTo: string | null, rules: KpiRules = DEFAULT_RULES): KpiReading {
  const thr = rules.threshold / 100;
  const minVolume = KPIS[k].volume === "conv" ? rules.minConversions : rules.minImpressions;
  const days: KpiDay[] = [];
  if (dataTo) {
    for (let i = rules.daysInRow - 1; i >= 0; i--) {
      const end = addDays(dataTo, -i);
      const from = addDays(end, -(rules.windowDays - 1));
      const w = totals(fig, from, end);
      const b = totals(fig, addDays(from, -rules.baselineWeeks * 7), addDays(from, -1));
      const value = valueOf(k, w);
      // The baseline needs at least half its days with figures; counts are scaled to one window.
      const enough = b.days >= (rules.baselineWeeks * 7) / 2;
      const rawBase = enough ? valueOf(k, b) : null;
      const baseline = rawBase === null ? null : isCount(k) ? (rawBase * rules.windowDays) / b.days : rawBase;
      const vsTarget = worseBy(k, value, target);
      const vsBaseline = worseBy(k, value, baseline);
      const volume = KPIS[k].volume === "conv" ? w.conversions : w.impressions;
      const volumeOk = w.days > 0 && volume >= minVolume;
      const past = (x: number | null) => x !== null && x > thr;
      const breach = volumeOk && value !== null && (target === null ? past(vsBaseline) : past(vsTarget) || past(vsBaseline));
      days.push({ end, value, baseline, vsTarget, vsBaseline, volume: round(volume, 2), volumeOk, breach });
    }
  }
  const last = days.at(-1);
  const state: KpiState = !last || last.value === null ? "nodata" : !last.volumeOk ? "low" : days.every((d) => d.breach) ? "breach" : last.breach ? "watch" : "ok";
  // Shown against the target, or the 4-week average when there's no target or only the average is past the threshold.
  const useBase = target === null || ((state === "breach" || state === "watch") && !((last?.vsTarget ?? 0) > thr) && (last?.vsBaseline ?? 0) > thr);
  const shownAgainst = useBase ? (last?.baseline != null ? "baseline" : null) : "target";
  return {
    kpi: k,
    target,
    value: last?.value ?? null,
    baseline: last?.baseline ?? null,
    vsTarget: last?.vsTarget ?? null,
    vsBaseline: last?.vsBaseline ?? null,
    state,
    volume: last?.volume ?? 0,
    minVolume,
    days,
    shownAgainst,
    shownWorseBy: shownAgainst === "target" ? (last?.vsTarget ?? null) : shownAgainst === "baseline" ? (last?.vsBaseline ?? null) : null,
  };
}

/** Every KPI switched on for a scope, read. */
export function readScope(s: ClientKpiSetup, scope: KpiScope, fig: ReadonlyMap<string, DayFigures>, dataTo: string | null, rules: KpiRules = DEFAULT_RULES): KpiReading[] {
  return kpisOn(s, scope).map((l) => readKpi(l.kpi, l.target, fig, dataTo, rules));
}

/** "▲1% vs target", "▼13% better", "on target": the change, with the arrow for the value's direction. */
export function changeWords(r: Pick<KpiReading, "kpi" | "shownWorseBy" | "shownAgainst">, style: "vs" | "word" = "vs"): { text: string; good: boolean } | null {
  const w = r.shownWorseBy;
  if (w === null || r.shownAgainst === null) return null;
  const pct = Math.round(Math.abs(w) * 100);
  const up = KPIS[r.kpi].worse === "higher" ? w > 0 : w < 0;
  const arrow = pct === 0 ? "" : up ? "▲" : "▼";
  const against = r.shownAgainst === "target" ? "target" : "4-wk avg";
  const good = pct === 0 || w <= 0;
  if (style === "word") return { text: pct === 0 ? (r.shownAgainst === "target" ? "On target" : "Level with 4-wk avg") : `${arrow}${pct}% ${w > 0 ? "worse" : "better"}`, good };
  return { text: `${arrow}${pct}% vs ${against}`, good };
}

/** The KPI alert's wording: "CPA $100.00 over the last 7 days vs target $80.00: 25% worse, 2 days in a row (15 conversions)." */
export function alertDetail(r: KpiReading, rules: KpiRules = DEFAULT_RULES): string {
  const usesTarget = r.target !== null && (r.vsTarget ?? 0) > rules.threshold / 100;
  const ref = usesTarget ? `target ${formatKpi(r.kpi, r.target)}` : `its 4-week average ${formatKpi(r.kpi, r.baseline)}`;
  const by = Math.round((usesTarget ? r.vsTarget! : r.vsBaseline!) * 100);
  const vol = KPIS[r.kpi].volume === "conv" ? `${formatKpi("conv", r.volume)} conversions` : `${Math.round(r.volume).toLocaleString("en-AU")} impressions`;
  return `${KPIS[r.kpi].name} ${formatKpi(r.kpi, r.value)} over the last ${rules.windowDays} days vs ${ref}: ${by}% worse, ${rules.daysInRow} day${rules.daysInRow === 1 ? "" : "s"} in a row (${vol}).`;
}

/** The rule in one sentence, for the KPIs tab and the pop-up. */
export function ruleWords(rules: KpiRules, overall = false): string {
  if (overall) return `Overall KPIs show how the money works across all channels, compared with the client's overall targets. They don't raise alerts; each channel's own KPIs do.`;
  return `Alerts when a KPI is more than ${rules.threshold}% worse than its target or its ${rules.baselineWeeks}-week average for ${rules.daysInRow} days in a row, measured over a ${rules.windowDays}-day window. KPIs without a target compare with their own ${rules.baselineWeeks}-week average. Needs ${rules.minConversions} conversions (${rules.minImpressions.toLocaleString("en-AU")} impressions for CPM, CPC, CTR, IS lost and frequency).`;
}

/** The alert type a KPI alert is stored under: one per client + channel + KPI. */
export const kpiAlertType = (k: KpiKey) => `kpi_${k}`;
export const isKpiAlertType = (t: string) => t.startsWith("kpi_") && isKpiKey(t.slice(4));
export const kpiOfAlertType = (t: string): KpiKey | null => (isKpiAlertType(t) ? (t.slice(4) as KpiKey) : null);
