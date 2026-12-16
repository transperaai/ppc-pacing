import { addDays, daysBetween } from "./windsor-load";

// The pacing engine (ticket #9; F-14, F-24; AC-05 core, AC-06 statuses). Plain functions,
// so every figure is tested without a database and anyone can check one on a calculator:
//
// - Expected spend is a straight line from each budget line's start to its end. Consecutive
//   dated lines each have their own line. A calendar month is one line, 1st to last day.
// - A budget change part-way through (from HubSpot, or later from the app) keeps what has
//   been spent before its start date, and spreads the rest of the new budget evenly over the
//   remaining budgeted days (so across any remaining dated lines by their remaining days).
// - Forecast = spend to date + the last 7 days' average × the budgeted days left.
// - Status compares spend with expected (variance) against the pacing thresholds in Settings,
//   plus critical overspend when the forecast passes budget by the forecast threshold.
// - Money is worked to the cent; variance is kept unrounded and shown to 0.1%.

export const cents = (v: number) => Math.round(v * 100) / 100;
const sumCents = (xs: number[]) => Math.round(xs.reduce((s, x) => s + Math.round(x * 100), 0)) / 100;

/** A budget line: an amount spread evenly from its first to its last day, inclusive. */
export type BudgetLine = { start: string; end: string; amount: number };

/** A budget change from a date: the period's new total. Spend before `from` is kept. */
export type BudgetChange = { from: string; total: number };

export type Thresholds = {
  /** On track from (e.g. −10). Below is underpacing. Percent. */
  onTrackLower: number;
  /** On track up to (e.g. +5). Above is overpacing. */
  onTrackUpper: number;
  /** Critical underpacing below (e.g. −25). */
  criticalUnder: number;
  /** Critical overspend above (e.g. +15). */
  criticalOver: number;
  /** Critical overspend when the forecast passes budget by more than this (e.g. 10 = 110%). */
  forecastOver: number;
};

export const DEFAULT_THRESHOLDS: Thresholds = { onTrackLower: -10, onTrackUpper: 5, criticalUnder: -25, criticalOver: 15, forecastOver: 10 };

export type PaceStatus = "critical_over" | "critical_under" | "over" | "under" | "on_track";

export const PACE_LABELS: Record<PaceStatus, string> = {
  critical_over: "Critical",
  critical_under: "Critical",
  over: "Over",
  under: "Under",
  on_track: "On track",
};

/** The board's status tabs. */
export type PaceTab = "critical" | "over" | "under" | "on_track";
export const tabOf = (s: PaceStatus): PaceTab => (s === "critical_over" || s === "critical_under" ? "critical" : s);

export type PacingInput = {
  /** First and last day of what is paced: the calendar month, or a lifetime budget's flight. */
  periodStart: string;
  periodEnd: string;
  /** The budget lines inside the period. One line over the whole month is the normal case. */
  lines: BudgetLine[];
  /** Changes part-way through, oldest first. */
  changes?: BudgetChange[];
  /** Daily spend, all linked accounts added together. Days before the period are used only for the 7-day average. */
  spend: Record<string, number>;
  /** The last day with loaded figures (yesterday after the morning load), or null when nothing has loaded. */
  through: string | null;
  thresholds?: Thresholds;
};

export type PlanPoint = { date: string; plan: number; spent: number | null; forecast: number | null };

export type Pacing = {
  budget: number;
  spent: number;
  /** Planned spend to `through`. */
  expected: number;
  /** spent − expected, to the cent: positive is ahead of plan. */
  aheadBy: number;
  /** (spent − expected) ÷ expected, as a fraction; null before the first planned day. */
  variance: number | null;
  /** spent ÷ budget. */
  used: number | null;
  forecast: number;
  /** Budgeted days after `through`. */
  daysLeft: number;
  /** The last 7 days' average spend a day. */
  perDayNow: number;
  /** Spend a day needed over the days left to land on budget (never below 0). */
  perDayNeeded: number | null;
  status: PaceStatus;
  /** Why it is critical overspend, when it is: spend against plan, or the forecast. */
  criticalBecause: "spend" | "forecast" | null;
  /** The day the current run off pace started ("Went over pace · 4 Dec"), or null when on track. */
  offPaceSince: string | null;
  /** One point a day across the period: the plan line, cumulative spend to `through`, and the forecast after it. */
  points: PlanPoint[];
};

const days = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

/** Planned spend on each day from the lines alone: each line spread evenly over its days. */
function linePlan(lines: BudgetLine[]): Map<string, number> {
  const per = new Map<string, number>();
  for (const l of lines) {
    if (l.end < l.start) continue;
    const n = daysBetween(l.start, l.end);
    for (const d of days(l.start, l.end)) per.set(d, (per.get(d) ?? 0) + l.amount / n);
  }
  return per;
}

/** The status for a variance (fraction) and forecast, by the thresholds. Inclusive at each "from" / "up to" edge. */
export function statusFor(variance: number | null, forecastRatio: number | null, t: Thresholds = DEFAULT_THRESHOLDS): { status: PaceStatus; because: "spend" | "forecast" | null } {
  // Six decimals keep 0.05 from landing a hair either side of the edge.
  const v = variance === null ? 0 : Math.round(variance * 1e6) / 1e4; // percent
  const f = forecastRatio === null ? null : Math.round((forecastRatio - 1) * 1e6) / 1e4;
  if (v > t.criticalOver) return { status: "critical_over", because: "spend" };
  if (f !== null && f > t.forecastOver) return { status: "critical_over", because: "forecast" };
  if (v > t.onTrackUpper) return { status: "over", because: null };
  if (v < t.criticalUnder) return { status: "critical_under", because: null };
  if (v < t.onTrackLower) return { status: "under", because: null };
  return { status: "on_track", because: null };
}

/** The variance band alone (no forecast), used for each past day to find when spend went off pace. */
const bandFor = (variance: number | null, t: Thresholds) => statusFor(variance, null, t).status;

export function pace(input: PacingInput): Pacing {
  const t = input.thresholds ?? DEFAULT_THRESHOLDS;
  const period = days(input.periodStart, input.periodEnd);
  const base = linePlan(input.lines.map((l) => ({ ...l, start: l.start < input.periodStart ? input.periodStart : l.start, end: l.end > input.periodEnd ? input.periodEnd : l.end })));
  const budgeted = (d: string) => base.has(d);
  const spendOn = (d: string) => input.spend[d] ?? 0;
  const through = input.through && input.through >= input.periodStart ? (input.through > input.periodEnd ? input.periodEnd : input.through) : null;

  // Cumulative plan, day by day, with each change re-spreading what is left from its date.
  const cum = new Map<string, number>();
  let running = 0;
  for (const d of period) {
    running += base.get(d) ?? 0;
    cum.set(d, running);
  }
  let budget = sumCents(input.lines.map((l) => l.amount));
  for (const ch of input.changes ?? []) {
    if (ch.from > input.periodEnd) continue;
    const from = ch.from < input.periodStart ? input.periodStart : ch.from;
    const before = period.filter((d) => d < from);
    const kept = sumCents(before.map(spendOn));
    const rest = period.filter((d) => d >= from && budgeted(d));
    const perDay = rest.length ? (ch.total - kept) / rest.length : 0;
    let c = kept;
    for (const d of period.filter((x) => x >= from)) {
      if (budgeted(d)) c += perDay;
      cum.set(d, c);
    }
    budget = cents(ch.total);
  }

  const spentTo = (d: string) => sumCents(period.filter((x) => x <= d).map(spendOn));
  const spent = through ? spentTo(through) : 0;
  const expectedRaw = through ? (cum.get(through) ?? 0) : 0;
  const expected = cents(expectedRaw);
  const variance = expectedRaw > 0 ? (spent - expectedRaw) / expectedRaw : null;

  // Last 7 days' average: the 7 days to `through` (missing days count as $0), fewer at the start of the data.
  const firstDay = Object.keys(input.spend).sort()[0];
  const window = through ? days(addDays(through, -6), through).filter((d) => !firstDay || d >= firstDay) : [];
  const perDayNowRaw = window.length ? window.reduce((s, d) => s + spendOn(d), 0) / window.length : 0;
  const left = period.filter((d) => (!through || d > through) && budgeted(d));
  const daysLeft = left.length;
  const forecast = cents(spent + perDayNowRaw * daysLeft);
  const forecastRatio = budget > 0 && through ? forecast / budget : null;
  const { status, because } = through ? statusFor(variance, forecastRatio, t) : { status: "on_track" as const, because: null };

  // When the current run off pace began: walk back while each day's band matches today's.
  let offPaceSince: string | null = null;
  if (through && status !== "on_track") {
    const now = bandFor(variance, t);
    const side = (s: PaceStatus) => (s === "over" || s === "critical_over" ? 1 : s === "under" || s === "critical_under" ? -1 : 0);
    const want = because === "forecast" && side(now) === 0 ? 1 : side(now);
    if (want !== 0) {
      for (const d of period.filter((x) => x <= through).reverse()) {
        const p = cum.get(d) ?? 0;
        const v = p > 0 ? (spentTo(d) - p) / p : null;
        if (side(bandFor(v, t)) !== want) break;
        offPaceSince = d;
      }
    }
  }

  const points: PlanPoint[] = period.map((d) => ({
    date: d,
    plan: cents(cum.get(d) ?? 0),
    spent: through && d <= through ? spentTo(d) : null,
    forecast: through && d >= through ? cents(spent + perDayNowRaw * period.filter((x) => x > through && x <= d && budgeted(x)).length) : null,
  }));

  return {
    budget,
    spent,
    expected,
    aheadBy: cents(spent - expected),
    variance,
    used: budget > 0 ? spent / budget : null,
    forecast,
    daysLeft,
    perDayNow: cents(perDayNowRaw),
    perDayNeeded: daysLeft > 0 ? cents(Math.max(0, budget - spent) / daysLeft) : null,
    status,
    criticalBecause: because,
    offPaceSince,
    points,
  };
}

/** The calendar month around a day: its first and last day. */
export function monthOf(day: string): { start: string; end: string; days: number } {
  const [y, m] = day.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(n).padStart(2, "0")}`, days: n };
}

/**
 * A channel's month from its HubSpot budget and the changes recorded this month: one line over
 * the month at the budget it started the month on, then each change from its date.
 */
export function monthInput(
  day: string,
  current: number,
  changes: { effectiveFrom: string; monthlyBudget: number; previousBudget: number | null }[],
): Pick<PacingInput, "periodStart" | "periodEnd" | "lines" | "changes"> {
  const m = monthOf(day);
  const inMonth = changes.filter((c) => c.effectiveFrom > m.start && c.effectiveFrom <= m.end).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const opening = inMonth.length ? (inMonth[0].previousBudget ?? 0) : current;
  return {
    periodStart: m.start,
    periodEnd: m.end,
    lines: [{ start: m.start, end: m.end, amount: opening }],
    changes: inMonth.map((c) => ({ from: c.effectiveFrom, total: c.monthlyBudget })),
  };
}

/** "Keep at / Raise to / Lower to ~$X/day": the spend a day needed, to the nearest $5, against the last 7 days. */
export function dailySuggestion(p: Pick<Pacing, "perDayNeeded" | "perDayNow">): { verb: "Keep at" | "Raise to" | "Lower to"; amount: number } | null {
  if (p.perDayNeeded === null) return null;
  const amount = Math.round(p.perDayNeeded / 5) * 5;
  const now = p.perDayNow;
  // Within 10% of what it spends now is close enough to keep.
  if (now > 0 && Math.abs(p.perDayNeeded / now - 1) <= 0.1) return { verb: "Keep at", amount };
  return { verb: p.perDayNeeded > now ? "Raise to" : "Lower to", amount };
}

/** How the month-end forecast reads against budget: "heading $261 over", "heading $40 under", "on track to spend 99%". */
export function forecastReading(forecast: number, budget: number, t: Thresholds = DEFAULT_THRESHOLDS): { kind: "over" | "under" | "on_track"; by: number; share: number } {
  const share = budget > 0 ? forecast / budget : 0;
  const pct = Math.round((share - 1) * 1e6) / 1e4;
  const by = cents(Math.abs(forecast - budget));
  if (budget > 0 && pct > t.onTrackUpper) return { kind: "over", by, share };
  if (budget > 0 && pct < t.onTrackLower) return { kind: "under", by, share };
  return { kind: "on_track", by, share };
}

/** "−2.2%" / "+7.0%" / "0%". */
export function formatVariance(v: number | null): string {
  if (v === null) return "0%";
  const p = Math.round(v * 1000) / 10;
  if (p === 0) return "0%";
  return `${p > 0 ? "+" : "−"}${Math.abs(p).toFixed(1).replace(/\.0$/, "")}%`;
}

const SEVERITY: Record<PaceStatus, number> = { critical_over: 4, critical_under: 4, over: 2, under: 2, on_track: 0 };

/** Worst first: status, then the size of the variance. */
export function worse(a: { status: PaceStatus; variance: number | null }, b: { status: PaceStatus; variance: number | null }): number {
  return SEVERITY[b.status] - SEVERITY[a.status] || Math.abs(b.variance ?? 0) - Math.abs(a.variance ?? 0);
}

/** The thresholds from the effective setting values (percent numbers). */
export function thresholdsFrom(get: (key: string) => number): Thresholds {
  return {
    onTrackLower: get("pacing.onTrackLower"),
    onTrackUpper: get("pacing.onTrackUpper"),
    criticalUnder: get("pacing.criticalUnderpacing"),
    criticalOver: get("pacing.criticalOverspend"),
    forecastOver: get("pacing.forecastOverspend"),
  };
}
