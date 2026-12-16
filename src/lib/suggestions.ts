import { cents } from "./pacing";
import { addDays, daysBetween, type MetricRow } from "./windsor-load";

// Budget suggestions (ticket #19; F-20; AC-09). Plain functions, so every figure can be
// checked on a calculator and tested without a database:
//
// - Daily needed = the channel's remaining budget ÷ its days left (from the pacing engine).
// - Current total = the active daily budgets, plus each active lifetime budget's per-day
//   equivalent (what is left of it ÷ the days left in its flight). A shared budget is one pool.
// - A budget is suggested where it lives: on the campaign, or on each ad set / ad group.
// - A lifetime budget's suggestion is its per-day equivalent ("to finish lifetime").
// - The rest of what is needed is shared across the active daily budgets in proportion to
//   their current budgets, rounded to the nearest $5 (a setting).
// - No suggestion where the platform has no budget set (ChatGPT ads with no spend limit), and
//   none where one would be a guess (no remaining budget to spread, or a lifetime budget whose
//   end date the platform doesn't report).
// - Nothing here (or anywhere in the app) writes to an ad platform.

/** The row fields the suggestions read: one day's campaign and ad set / ad group rows. */
export type SuggestRow = Pick<
  MetricRow,
  | "accountId"
  | "level"
  | "entityId"
  | "campaignId"
  | "campaignName"
  | "campaignStatus"
  | "adGroupName"
  | "adGroupStatus"
  | "dailyBudget"
  | "lifetimeBudget"
  | "sharedBudgetId"
  | "budgetStart"
  | "budgetEnd"
>;

/** Platform statuses that mean a campaign or ad set is running. An ad set with no status of its own follows its campaign. */
const RUNNING = new Set(["ENABLED", "ACTIVE", "ENABLE", "RUNNING", "Active", "Enabled"]);
export const isRunning = (s: string | null) => s === null || RUNNING.has(s);

export type HolderKind = "daily" | "lifetime" | "shared";

/** One budget as it is set in the platform: on a campaign, on an ad set / ad group, or a shared pool. */
export type BudgetHolder = {
  /** Account + entity, so two linked accounts never collide. A shared pool is keyed by its pool. */
  key: string;
  level: "campaign" | "ad_group";
  kind: HolderKind;
  /** The campaign row (or ad set row) that carries the budget. */
  entityId: string;
  campaignId: string;
  name: string;
  /** Running (campaign and, for an ad set budget, the ad set). Paused budgets aren't counted. */
  active: boolean;
  /** A daily (or shared) budget: per day. A lifetime budget: the whole amount. */
  amount: number;
  /** Shared pool id (Microsoft shared budgets), when kind is shared. */
  sharedId: string | null;
  /** Lifetime budgets only. */
  flight: { start: string | null; end: string | null } | null;
};

/** Every budget set on a channel on one day, where it lives. Campaigns on one shared budget are one pool. */
export function budgetHolders(rows: SuggestRow[]): BudgetHolder[] {
  const out: BudgetHolder[] = [];
  const pools = new Set<string>();
  for (const c of rows.filter((r) => r.level === "campaign")) {
    const campaignActive = isRunning(c.campaignStatus);
    if (c.sharedBudgetId && c.dailyBudget !== null) {
      const key = `${c.accountId}:shared:${c.sharedBudgetId}`;
      if (pools.has(key)) {
        // One more campaign on the pool: the pool is running if any of its campaigns is.
        const pool = out.find((h) => h.key === key)!;
        pool.active = pool.active || campaignActive;
        continue;
      }
      pools.add(key);
      out.push({ key, level: "campaign", kind: "shared", entityId: c.entityId, campaignId: c.campaignId, name: c.campaignName, active: campaignActive, amount: c.dailyBudget, sharedId: c.sharedBudgetId, flight: null });
      continue;
    }
    if (c.dailyBudget !== null) {
      out.push({ key: `${c.accountId}:${c.entityId}`, level: "campaign", kind: "daily", entityId: c.entityId, campaignId: c.campaignId, name: c.campaignName, active: campaignActive, amount: c.dailyBudget, sharedId: null, flight: null });
      continue;
    }
    const kids = rows.filter((r) => r.level === "ad_group" && r.accountId === c.accountId && r.campaignId === c.campaignId && (r.dailyBudget !== null || r.lifetimeBudget !== null));
    if (kids.length === 0) {
      if (c.lifetimeBudget !== null) {
        out.push({ key: `${c.accountId}:${c.entityId}`, level: "campaign", kind: "lifetime", entityId: c.entityId, campaignId: c.campaignId, name: c.campaignName, active: campaignActive, amount: c.lifetimeBudget, sharedId: null, flight: { start: c.budgetStart, end: c.budgetEnd } });
      }
      continue;
    }
    for (const g of kids) {
      const active = campaignActive && isRunning(g.adGroupStatus);
      const base = { key: `${g.accountId}:${g.entityId}`, level: "ad_group" as const, entityId: g.entityId, campaignId: g.campaignId, name: g.adGroupName ?? g.campaignName, active, sharedId: null };
      if (g.dailyBudget !== null) out.push({ ...base, kind: "daily", amount: g.dailyBudget, flight: null });
      else out.push({ ...base, kind: "lifetime", amount: g.lifetimeBudget!, flight: { start: g.budgetStart, end: g.budgetEnd } });
    }
  }
  return out;
}

export type HolderSuggestion = {
  holder: BudgetHolder;
  /** What the budget counts for per day now: the daily budget, or a lifetime budget's per-day equivalent (to the cent). */
  perDayNow: number;
  /** Suggested daily budget, rounded. A lifetime budget's is its per-day equivalent ("to finish lifetime"). */
  suggested: number;
  /** suggested − current daily budget (0 for lifetime budgets). */
  change: number;
  /** Lifetime budgets: what's left of it and the days left in its flight. */
  lifetime: { remaining: number; daysLeft: number } | null;
};

export type NotAvailable =
  /** No budget or spend limit set in the platform: the channel paces on its HubSpot budget only (ChatGPT ads fallback). */
  | "no_budget_field"
  /** Pacing has no daily figure to aim for: no budget, figures out of date, or no budgeted days left. */
  | "no_needed"
  /** A running lifetime budget whose end date the platform doesn't report, so its daily share can't be worked out. */
  | "lifetime_no_end"
  /** Budgets are set, but none of them is running. */
  | "none_active";

export type Suggestions =
  | { available: false; why: NotAvailable; needed: number | null; currentTotal: number | null; holders: BudgetHolder[]; unknownFlights: BudgetHolder[] }
  | {
      available: true;
      /** Spend a day needed to land on plan (remaining ÷ days left), to the cent. */
      needed: number;
      /** Active daily budgets plus lifetime per-day equivalents, to the cent. */
      currentTotal: number;
      dailyTotal: number;
      lifetimeTotal: number;
      /** needed − currentTotal: positive means budgets are too low. */
      gap: number;
      /** Every active budget with its suggestion, keyed by holder key. */
      byKey: Record<string, HolderSuggestion>;
      holders: BudgetHolder[];
    };

export type SuggestInput = {
  /** One day's rows for the channel (the newest loaded day), campaign and ad set / ad group level. */
  rows: SuggestRow[];
  /** Spend a day needed to land on plan, from the pacing engine; null when pacing has none. */
  needed: number | null;
  /** The last day with figures (yesterday after the morning load). Lifetime days left count from the day after. */
  through: string;
  /** Spend on a budget's own row from a day to `through`, for what's left of a lifetime budget. */
  spentSince: (holder: BudgetHolder, from: string) => number;
  /** Round suggestions to the nearest (dollars). */
  roundTo: number;
};

const round = (v: number, to: number) => (to > 0 ? Math.round(v / to) * to : cents(v));

/** Suggested daily budgets for one channel, to land on plan. */
export function suggest(i: SuggestInput): Suggestions {
  const holders = budgetHolders(i.rows);
  const fail = (why: NotAvailable, currentTotal: number | null = null, unknownFlights: BudgetHolder[] = []): Suggestions => ({ available: false, why, needed: i.needed, currentTotal, holders, unknownFlights });
  if (holders.length === 0) return fail("no_budget_field");
  const today = addDays(i.through, 1);
  const active = holders.filter((h) => h.active && (h.kind !== "lifetime" || !h.flight?.end || h.flight.end >= today));
  if (active.length === 0) return fail("none_active");
  const unknown = active.filter((h) => h.kind === "lifetime" && !h.flight?.end);
  if (unknown.length) return fail("lifetime_no_end", null, unknown);

  const byKey: Record<string, HolderSuggestion> = {};
  let lifetimeTotal = 0;
  for (const h of active.filter((x) => x.kind === "lifetime")) {
    const start = h.flight!.start ?? i.through;
    const end = h.flight!.end!;
    const daysLeft = daysBetween(start > today ? start : today, end);
    const remaining = cents(Math.max(0, h.amount - (start <= i.through ? i.spentSince(h, start) : 0)));
    const perDay = daysLeft > 0 ? remaining / daysLeft : 0;
    lifetimeTotal += perDay;
    byKey[h.key] = { holder: h, perDayNow: cents(perDay), suggested: round(perDay, i.roundTo), change: 0, lifetime: { remaining, daysLeft } };
  }
  const daily = active.filter((x) => x.kind !== "lifetime");
  const dailyTotal = cents(daily.reduce((s, h) => s + h.amount, 0));
  const currentTotal = cents(dailyTotal + lifetimeTotal);
  if (i.needed === null) return fail("no_needed", currentTotal);

  // What the daily budgets need to carry once the lifetime budgets take their share.
  const rest = Math.max(0, i.needed - lifetimeTotal);
  for (const h of daily) {
    const suggested = dailyTotal > 0 ? Math.max(0, round((h.amount * rest) / dailyTotal, i.roundTo)) : 0;
    byKey[h.key] = { holder: h, perDayNow: h.amount, suggested, change: cents(suggested - h.amount), lifetime: null };
  }
  return {
    available: true,
    needed: i.needed,
    currentTotal,
    dailyTotal,
    lifetimeTotal: cents(lifetimeTotal),
    gap: cents(i.needed - currentTotal),
    byKey,
    holders,
  };
}

/** "Budgets are $20/day too high", "about right" (within 10%), or "too low". */
export function verdict(s: { needed: number; currentTotal: number }): { kind: "about_right" | "too_high" | "too_low"; by: number } {
  const d = cents(s.currentTotal - s.needed);
  const rel = s.currentTotal > 0 ? d / s.currentTotal : s.needed > 0 ? -1 : 0;
  if (Math.abs(rel) <= 0.1) return { kind: "about_right", by: Math.abs(d) };
  return { kind: d > 0 ? "too_high" : "too_low", by: Math.abs(d) };
}
