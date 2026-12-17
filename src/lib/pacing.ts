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
// - Ticket #16: Extras sit on top of the normal budget, each spread evenly over its own dates,
//   stacked on the plan. Actual spend is always combined. Once the figures reach an Extra's
//   last day it has ended: what it spent is the spend over its dates above the rest of the plan
//   (combined, never more than the Extra or less than $0), its plan becomes what it spent, and
//   the unspent part is not carried forward. With an Extra in the month the forecast follows the
//   plan: spend to date + (last 7 days' spend ÷ last 7 days' plan) × the plan still to come.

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

/** Money on top of the normal budget for set dates (ticket #16). */
export type ExtraLine = {
  id?: string;
  start: string;
  end: string;
  amount: number;
  /**
   * The spend of the campaigns that run this flight, by day (Austin, 17 Dec: a flight is tied to
   * its campaigns). When given, the flight's spend is exactly this on its dates and the normal
   * budget is paced on the rest; without it (an Extra saved before campaigns were linked) the
   * flight's spend is the spend above the rest of the plan.
   */
  spend?: Record<string, number>;
};

export type ExtraPace = {
  id: string | null;
  start: string;
  end: string;
  amount: number;
  /** The Extra's own plan to `through` (before it ends), never more than its amount. */
  plannedToDate: number;
  /** The figures have reached its last day. */
  ended: boolean;
  /** Once ended: what it spent (its campaigns' spend on its dates, or the spend above the rest of the plan), $0 to its amount. */
  spent: number | null;
  /** Once ended: amount − spent. Not carried forward. */
  unspent: number | null;
  /** The Extra paced in its own right (Austin, 17 Dec): its plan, spend and forecast over its own dates. */
  own: ExtraOwnPace;
};

/**
 * An Extra's own pacing. Platforms report one spend figure per channel a day, so the Extra's
 * spend is the channel's spend on the Extra's dates above the rest of the plan (the normal
 * budget and any other Extra), never less than $0 or more than the Extra. That is the same rule
 * that settles an ended Extra, so the line and the "ended, $X unspent" figure agree.
 */
export type ExtraOwnPace = {
  /** Spend counted to the Extra so far (its linked campaigns' spend on its dates; can pass its amount). */
  spent: number;
  /** True when the figure comes from its linked campaigns, false when estimated from the spend above the plan. */
  exact: boolean;
  /** The Extra's plan to `through`. */
  expected: number;
  /** (spent − expected) / expected; null before it starts. */
  variance: number | null;
  /** Where the Extra lands by its last day at the channel's recent pace. */
  forecast: number;
  status: PaceStatus;
  criticalBecause: "spend" | "forecast" | null;
  /** Days of the Extra after `through`. */
  daysLeft: number;
  /** On top of the normal budget, per day, to spend the rest of the Extra by its last day. */
  perDayNeeded: number | null;
  /** Not started yet (the figures haven't reached its first day). */
  upcoming: boolean;
  /** One point per day of the Extra: cumulative plan, spend (to `through`) and forecast (from `through`). */
  points: PlanPoint[];
};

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
  /** Extras on top of the normal budget (ticket #16). */
  extras?: ExtraLine[];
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
  /** The normal budget alone (budget less the Extras). */
  normalBudget: number;
  /** The normal budget's own plan to `through`. */
  normalExpected: number;
  /** Spend on the normal budget to `through`: all spend less the linked flights' campaigns on their dates. Null when any Extra isn't linked to campaigns (it can't be split exactly). */
  normalSpent: number | null;
  /** Each Extra, in the order given. */
  extras: ExtraPace[];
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

  // Extras: each spread evenly over its own dates (ticket #16).
  const extrasIn = (input.extras ?? []).filter((x) => x.end >= x.start && x.amount > 0);
  const extraDay = (x: ExtraLine, d: string) => (d >= x.start && d <= x.end ? x.amount / daysBetween(x.start, x.end) : 0);
  const extrasDay = (d: string, but?: ExtraLine) => extrasIn.reduce((s, x) => s + (x === but ? 0 : extraDay(x, d)), 0);

  // Cumulative plan for the normal budget, day by day, with each change re-spreading what is left from its date.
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
    // What the normal budget spent before the change: spend less the Extras' plan on those days.
    const kept = Math.max(0, sumCents(before.map(spendOn)) - before.reduce((s, d) => s + extrasDay(d), 0));
    const rest = period.filter((d) => d >= from && budgeted(d));
    const perDay = rest.length ? (ch.total - kept) / rest.length : 0;
    let c = kept;
    for (const d of period.filter((x) => x >= from)) {
      if (budgeted(d)) c += perDay;
      cum.set(d, c);
    }
    budget = cents(ch.total);
  }
  const normalBudget = budget;
  const baseCum = new Map(cum);
  const baseDay = (d: string) => (baseCum.get(d) ?? 0) - (baseCum.get(addDays(d, -1)) ?? 0);

  // An Extra has ended once the figures reach its last day: its plan becomes what it spent.
  const extras: ExtraPace[] = extrasIn.map((x) => {
    const own = period.filter((d) => d >= x.start && d <= x.end);
    const ended = !!through && through >= x.end;
    const plannedToDate = through ? Math.min(x.amount, cents(own.filter((d) => d <= through).reduce((s, d) => s + extraDay(x, d), 0))) : 0;
    const own0 = null as unknown as ExtraOwnPace; // filled in once the channel's forecast rate is known
    if (!ended) return { id: x.id ?? null, start: x.start, end: x.end, amount: cents(x.amount), plannedToDate, ended, spent: null, unspent: null, own: own0 };
    const above = x.spend ? own.reduce((s, d) => s + (x.spend![d] ?? 0), 0) : own.reduce((s, d) => s + spendOn(d) - baseDay(d) - extrasDay(d, x), 0);
    const spent = cents(Math.min(x.amount, Math.max(0, above)));
    return { id: x.id ?? null, start: x.start, end: x.end, amount: cents(x.amount), plannedToDate, ended, spent, unspent: cents(x.amount - spent), own: own0 };
  });
  const effDay = (d: string) =>
    baseDay(d) + extrasIn.reduce((s, x, i) => s + extraDay(x, d) * (extras[i].ended ? (extras[i].spent ?? 0) / x.amount : 1), 0);
  if (extrasIn.length) {
    let c = 0;
    for (const d of period) {
      c += effDay(d);
      cum.set(d, c);
    }
    budget = sumCents([normalBudget, ...extras.map((x) => (x.ended ? x.spent! : x.amount))]);
  }
  const hasPlan = (d: string) => budgeted(d) || extrasIn.some((x) => d >= x.start && d <= x.end);

  const spentTo = (d: string) => sumCents(period.filter((x) => x <= d).map(spendOn));
  const spent = through ? spentTo(through) : 0;
  const expectedRaw = through ? (cum.get(through) ?? 0) : 0;
  const expected = cents(expectedRaw);
  const variance = expectedRaw > 0 ? (spent - expectedRaw) / expectedRaw : null;

  // Last 7 days' average: the 7 days to `through` (missing days count as $0), fewer at the start of the data.
  const firstDay = Object.keys(input.spend).sort()[0];
  const window = through ? days(addDays(through, -6), through).filter((d) => !firstDay || d >= firstDay) : [];
  const perDayNowRaw = window.length ? window.reduce((s, d) => s + spendOn(d), 0) / window.length : 0;
  const left = period.filter((d) => (!through || d > through) && hasPlan(d));
  const daysLeft = left.length;
  // With Extras the forecast follows the plan: recent spend against recent plan, applied to the plan still to come.
  const recentPlan = window.reduce((s, d) => s + (period.includes(d) ? effDay(d) : 0), 0);
  const flightAware = extrasIn.length > 0 && recentPlan > 0;
  const rate = flightAware ? window.reduce((s, d) => s + spendOn(d), 0) / recentPlan : 0;
  const ahead = (to: string) =>
    flightAware
      ? rate * period.filter((x) => through !== null && x > through && x <= to).reduce((s, x) => s + effDay(x), 0)
      : perDayNowRaw * period.filter((x) => through !== null && x > through && x <= to && hasPlan(x)).length;
  const forecast = through ? cents(spent + ahead(input.periodEnd)) : cents(spent);

  // Each Extra paced in its own right: its campaigns' spend on its dates (or, unlinked, the spend above the rest of the plan), against its own plan.
  extrasIn.forEach((x, i) => {
    const own = period.filter((d) => d >= x.start && d <= x.end);
    const planTo = (d: string) => Math.min(x.amount, own.filter((y) => y <= d).reduce((s, y) => s + extraDay(x, y), 0));
    const exact = !!x.spend;
    const spentOwnTo = (d: string) =>
      exact
        ? sumCents(own.filter((y) => y <= d).map((y) => x.spend![y] ?? 0))
        : cents(Math.min(x.amount, Math.max(0, own.filter((y) => y <= d).reduce((s, y) => s + spendOn(y) - baseDay(y) - extrasDay(y, x), 0))));
    const upcoming = !through || through < x.start;
    const ownThrough = upcoming ? null : through! > x.end ? x.end : through!;
    const ownSpent = ownThrough ? spentOwnTo(ownThrough) : 0;
    const expectedOwn = ownThrough ? planTo(ownThrough) : 0;
    // Linked: the flight's own recent pace (its last 7 days of spend against its plan); unlinked: the channel's.
    const recentOwn = ownThrough ? own.filter((d) => d <= ownThrough).slice(-7) : [];
    const recentOwnPlan = recentOwn.reduce((s, d) => s + extraDay(x, d), 0);
    const rOwn = exact ? (recentOwnPlan > 0 ? recentOwn.reduce((s, d) => s + (x.spend![d] ?? 0), 0) / recentOwnPlan : 1) : flightAware ? rate : 1;
    const aheadOwn = (to: string) =>
      own
        .filter((d) => ownThrough !== null && d > ownThrough && d <= to)
        .reduce((s, d) => s + (exact ? rOwn * extraDay(x, d) : Math.max(0, rOwn * (baseDay(d) + extrasDay(d)) - baseDay(d) - extrasDay(d, x))), 0);
    const cap = (v: number) => (exact ? v : Math.min(x.amount, v));
    const ownForecast = upcoming ? cents(x.amount) : cents(cap(ownSpent + aheadOwn(x.end)));
    const variance = expectedOwn > 0 ? (ownSpent - expectedOwn) / expectedOwn : null;
    const { status, because } = upcoming ? { status: "on_track" as const, because: null } : statusFor(variance, x.amount > 0 ? ownForecast / x.amount : null, t);
    const daysLeftOwn = own.filter((d) => !ownThrough || d > ownThrough).length;
    extras[i].own = {
      spent: ownSpent,
      exact,
      expected: cents(expectedOwn),
      variance,
      forecast: ownForecast,
      status,
      criticalBecause: because,
      daysLeft: daysLeftOwn,
      perDayNeeded: daysLeftOwn > 0 ? cents(Math.max(0, x.amount - ownSpent) / daysLeftOwn) : null,
      upcoming,
      points: own.map((d) => ({
        date: d,
        plan: cents(planTo(d)),
        spent: ownThrough && d <= ownThrough ? spentOwnTo(d) : null,
        forecast: ownThrough && d >= ownThrough && ownThrough < x.end ? cents(cap(ownSpent + aheadOwn(d))) : null,
      })),
    };
  });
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
    forecast: through && d >= through ? cents(spent + ahead(d)) : null,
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
    normalBudget,
    normalExpected: through ? cents(period.filter((d) => d <= through).reduce((s, d) => s + baseDay(d), 0)) : 0,
    normalSpent: extrasIn.every((x) => x.spend)
      ? cents(spent - extrasIn.reduce((s, x) => s + period.filter((d) => d >= x.start && d <= x.end && !!through && d <= through).reduce((a, d) => a + (x.spend![d] ?? 0), 0), 0))
      : null,
    extras,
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
 * the month at the budget it started the month on (a change from the 1st sets it), then each
 * change from its date. Last month's lines and Extras never reach into this one.
 */
export function monthInput(
  day: string,
  current: number,
  changes: { effectiveFrom: string; monthlyBudget: number; previousBudget: number | null }[],
): Pick<PacingInput, "periodStart" | "periodEnd" | "lines" | "changes"> {
  const m = monthOf(day);
  const inMonth = changes.filter((c) => c.effectiveFrom > m.start && c.effectiveFrom <= m.end).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  // Ticket #16 (month rollover): a change from the 1st, such as one scheduled for 1 Jan, is the month's opening budget.
  const fromFirst = changes.filter((c) => c.effectiveFrom === m.start).at(-1);
  // A month already passed paces on the budget it had then: before any later change.
  const later = changes.filter((c) => c.effectiveFrom > m.end).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0];
  const opening = fromFirst ? fromFirst.monthlyBudget : inMonth.length ? (inMonth[0].previousBudget ?? 0) : later ? (later.previousBudget ?? 0) : current;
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
