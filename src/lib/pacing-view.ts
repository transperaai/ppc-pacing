import type { Status } from "@/components/ui";
import type { Channel } from "./clients";
import { formatVariance, monthInput, monthOf, pace, PACE_LABELS, statusFor, tabOf, worse, type ExtraLine, type Pacing, type PacingInput, type PaceStatus, type PaceTab, type Thresholds } from "./pacing";
import { engineLines, type StoredLine } from "./budget-edit";
import type { FeedLabel } from "./windsor-load";

// How one client channel's pacing reads on the board and the client page (ticket #9).
// Every screen words a status the same way, from here.

/** Short channel names for the client pill ("Critical · G −32%"), as the prototype writes them. */
export const CHANNEL_SHORT: Record<Channel, string> = {
  google_ads: "G",
  meta: "M",
  microsoft: "Ms",
  linkedin: "Li",
  tiktok: "Tt",
  pinterest: "Pi",
  reddit: "Rd",
  chatgpt: "AI",
};

/**
 * What a channel shows in the Pace column:
 * - paced: a status from the engine.
 * - no_data: the feed is out of date, so the figures are old ("No data"). Counts as critical, as in the prototype.
 * - no_budget: spend with no budget in HubSpot. Counts as critical (an immediate alert in ticket #10).
 * - budget_missing: no budget this month for a channel that spent last month (ticket #16, month rollover).
 * - not_paced: nothing to compare yet (waiting for data, budget but nothing to pace, currency to set up).
 */
export type ChannelPaceKind = "paced" | "no_data" | "no_budget" | "budget_missing" | "not_paced";

export type ChannelPace = {
  kind: ChannelPaceKind;
  /** The engine's figures, when there are any (also for out-of-date feeds: figures to the last good day). */
  pacing: Pacing | null;
  /** The status for sorting, counting and tabs. Not paced channels have none. */
  status: PaceStatus | null;
  label: string;
  tone: Status;
  /** What the engine was given (without the Extras), so the Flight planner can preview a change (ticket #16). */
  input?: Omit<PacingInput, "extras">;
};

const TONE: Record<PaceStatus, Status> = { critical_over: "critical", critical_under: "critical", over: "over", under: "under", on_track: "on-track" };

/** "Critical −32%", "Over +8%", "On track". */
export function paceWords(p: Pick<Pacing, "status" | "variance" | "criticalBecause" | "forecast" | "budget">): string {
  if (p.status === "on_track") return "On track";
  if (p.criticalBecause === "forecast") return `Critical · ${forecastShare(p)}`;
  return `${PACE_LABELS[p.status]} ${formatVariance(p.variance)}`;
}

/** "On track", "Under −12%": an Extra's own pace in words (Austin, 17 Dec). */
export const ownWords = (o: Pick<Pacing["extras"][number]["own"], "status" | "variance" | "criticalBecause" | "forecast">, amount: number) =>
  paceWords({ status: o.status, variance: o.variance, criticalBecause: o.criticalBecause, forecast: o.forecast, budget: amount });

/** "forecast 116%": the month-end forecast as a share of budget. */
const forecastShare = (p: Pick<Pacing, "forecast" | "budget">) => `forecast ${p.budget > 0 ? Math.round((p.forecast / p.budget) * 100) : 0}%`;

/** A channel's dated lines this month (ticket #13, F-10), and when they were saved. */
export type ChannelLines = { lines: StoredLine[]; savedAt: string };

type ShapeChange = { effectiveFrom: string; monthlyBudget: number | null; previousBudget: number | null; recordedAt?: string };

/**
 * The month a channel is paced on. Normally one line over the month at the budget it
 * started on, then each budget change from its date. With dated lines (ticket #13), the
 * lines are the plan, and only changes recorded after they were saved apply on top
 * (the lines already include the ones before).
 */
export function channelShape(today: string, budget: number | null, changes: ShapeChange[], lines?: ChannelLines | null): Pick<PacingInput, "periodStart" | "periodEnd" | "lines" | "changes"> {
  if (!lines || !lines.lines.length) return monthInput(today, budget ?? 0, changes.map((c) => ({ ...c, monthlyBudget: c.monthlyBudget ?? 0 })));
  const m = monthOf(today);
  const after = changes
    .filter((c) => c.recordedAt && c.recordedAt > lines.savedAt && c.effectiveFrom > m.start && c.effectiveFrom <= m.end)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return { periodStart: m.start, periodEnd: m.end, lines: engineLines(lines.lines), changes: after.map((c) => ({ from: c.effectiveFrom, total: c.monthlyBudget ?? 0 })) };
}

export type ChannelPaceInput = {
  today: string;
  budget: number | null;
  changes: ShapeChange[];
  /** Dated lines this month, when the channel has them. */
  lines?: ChannelLines | null;
  /** Daily spend for this client channel, all linked accounts added together. */
  spend: Record<string, number>;
  feed: FeedLabel;
  /** The feed's last good day (the newest day with figures). */
  lastGoodDate: string | null;
  /** Budget but no linked account (ticket #8). */
  nothingToPace: boolean;
  /** Paused in HubSpot (deal stage Paused): figures shown, no status, no alerts (AC-18). */
  paused?: boolean;
  thresholds: Thresholds;
  /** Extras on this channel (ticket #16). Only those inside this month count. */
  extras?: ExtraLine[];
  /** A day in the month to pace, when it isn't today's (ticket #16: closing last month's Extras). */
  monthDay?: string;
  /** What the channel spent last month, for "Budget missing" (ticket #16). */
  spentLastMonth?: number;
};

export function channelPace(i: ChannelPaceInput): ChannelPace {
  if (i.nothingToPace) return { kind: "not_paced", pacing: null, status: null, label: "Budget but nothing to pace", tone: "over" };
  if (i.feed.label === "Waiting for data" || i.feed.label === "Needs setup: currency" || !i.lastGoodDate) {
    return { kind: "not_paced", pacing: null, status: null, label: i.feed.label === "Up to date" ? "Waiting for data" : i.feed.label, tone: i.feed.tone === "on-track" ? "neutral" : i.feed.tone };
  }
  const through = i.lastGoodDate < i.today ? i.lastGoodDate : null;
  const shape = channelShape(i.monthDay ?? i.today, i.budget, i.changes, i.lines);
  const m = monthOf(i.monthDay ?? i.today);
  const extras = (i.extras ?? []).filter((x) => x.start <= m.end && x.end >= m.start).map((x) => ({ ...x, start: x.start < m.start ? m.start : x.start, end: x.end > m.end ? m.end : x.end }));
  const input = { ...shape, spend: i.spend, through: through && through >= shape.periodStart ? through : null, thresholds: i.thresholds };
  const p = pace({ ...input, extras });
  if (i.paused) return { kind: "not_paced", pacing: p, status: null, label: "Paused", tone: "under" };
  if (!(p.normalBudget > 0)) {
    if (p.spent > 0) return { kind: "no_budget", pacing: p, status: "critical_over", label: "Spend, no budget", tone: "critical" };
    if ((i.spentLastMonth ?? 0) > 0) return { kind: "budget_missing", pacing: p, status: null, label: "Budget missing", tone: "over" };
    return { kind: "not_paced", pacing: p, status: null, label: "No budget", tone: "neutral" };
  }
  // Still sorted with the critical ones (prototype), but amber until it has lasted a day (alert colours, 17 Dec).
  if (i.feed.outOfDate) return { kind: "no_data", pacing: p, status: "critical_over", label: "No data", tone: i.feed.escalated ? "critical" : "over" };
  return { kind: "paced", pacing: p, status: p.status, label: paceWords(p), tone: TONE[p.status], input };
}

export type ClientPace = {
  /** The worst channel, or null when no channel is paced yet. */
  worst: { channel: Channel; pace: ChannelPace } | null;
  tab: PaceTab | null;
  label: string;
  tone: Status;
};

const rank = (c: ChannelPace) => ({ status: c.status ?? "on_track", variance: c.kind === "paced" ? (c.pacing?.variance ?? 0) : 0 });

/** Worst first: critical (incl. no data and spend with no budget), then over or under, then on track; ties by size of variance. */
export function compareChannelPace(a: ChannelPace, b: ChannelPace): number {
  if (!a.status !== !b.status) return a.status ? -1 : 1;
  return worse(rank(a), rank(b));
}

/** The client row and header pill: its worst channel ("Critical · G −32%", "Critical · Rd no data") or "On track". */
export function clientPace(channels: { channel: Channel; pace: ChannelPace }[]): ClientPace {
  const paced = channels.filter((c) => c.pace.status);
  if (!paced.length) {
    const first = channels[0];
    return { worst: null, tab: null, label: first ? first.pace.label : "No channels", tone: first ? first.pace.tone : "neutral" };
  }
  const w = [...paced].sort((a, b) => compareChannelPace(a.pace, b.pace))[0];
  const s = w.pace.status!;
  const tab = tabOf(s);
  if (tab === "on_track") return { worst: w, tab, label: "On track", tone: "on-track" };
  const short = CHANNEL_SHORT[w.channel];
  const what =
    w.pace.kind === "no_data" ? "no data" : w.pace.kind === "no_budget" ? "no budget" : w.pace.pacing?.criticalBecause === "forecast" ? forecastShare(w.pace.pacing) : formatVariance(w.pace.pacing?.variance ?? null);
  // A fresh No data is a warning, so it isn't called Critical until it escalates.
  if (w.pace.kind === "no_data" && w.pace.tone !== "critical") return { worst: w, tab, label: `No data · ${short}`, tone: w.pace.tone };
  return { worst: w, tab, label: `${PACE_LABELS[s]} · ${short} ${what}`, tone: w.pace.tone };
}

export type OverallPace = { spent: number; expected: number; budget: number; forecast: number; variance: number | null; status: PaceStatus; criticalBecause: "spend" | "forecast" | null; channels: number };

/**
 * The client page's Overall pace and Month-end forecast tiles: every paced channel added
 * together (spend, expected, budget, forecast), judged by the same thresholds. Channels with
 * nothing to pace, no data or no budget are left out, so the tiles never mix old figures in.
 */
export function overallPace(channels: ChannelPace[], t: Thresholds): OverallPace | null {
  const ps = channels.filter((c) => c.kind === "paced" && c.pacing).map((c) => c.pacing!);
  if (!ps.length) return null;
  const add = (f: (p: Pacing) => number) => Math.round(ps.reduce((s, p) => s + Math.round(f(p) * 100), 0)) / 100;
  const spent = add((p) => p.spent);
  const expected = add((p) => p.expected);
  const budget = add((p) => p.budget);
  const forecast = add((p) => p.forecast);
  const variance = expected > 0 ? (spent - expected) / expected : null;
  const s = statusFor(variance, budget > 0 ? forecast / budget : null, t);
  return { spent, expected, budget, forecast, variance, status: s.status, criticalBecause: s.because, channels: ps.length };
}

export const PACE_TONE = TONE;
