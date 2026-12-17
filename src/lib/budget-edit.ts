import type { SizeBand } from "./clients";
import type { BudgetLine } from "./pacing";
import { addDays, daysBetween } from "./windsor-load";

// Edit budget (ticket #13; F-06, F-10; AC-15): the rules a budget save goes through,
// as plain functions. The pop-up uses them to show what's wrong as you type, and the
// server runs the same ones again before anything is saved, so the two always agree.
//
// - Whole client: a new monthly budget, shared across the channels in the same
//   proportions as now (any channel can then be changed). The channels must add up to it.
// - One channel: the channel's dated lines for the month. "Change from a date" splits the
//   line holding that date in two; ✕ merges a line into the one before. Past lines are
//   locked, and a line can't go below what was planned before today. The monthly budget
//   moves by the channel's change; other channels stay the same.
// - Every save needs a reason and the new amount typed again (paste is blocked in the
//   pop-up). A big change (by size band, both the % and the $ reached) also needs the
//   "client approved" tick, and so does moving money between channels when the client's
//   split is Locked.

export const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + Math.round(x * 100), 0)) / 100;

/** What counts as a big change, per size band: both the % and the $ must be reached (agreed 11 Dec 2026). */
export const BIG_CHANGE: Record<SizeBand, { pct: number; amount: number }> = {
  small: { pct: 100, amount: 1000 },
  medium: { pct: 75, amount: 3000 },
  large: { pct: 50, amount: 5000 },
};

/** A client with no size band yet is judged as Medium. */
export function isBigChange(band: SizeBand | null | undefined, before: number | null, after: number): boolean {
  const rule = BIG_CHANGE[band ?? "medium"];
  const was = before ?? 0;
  const by = Math.abs(after - was);
  const pct = was > 0 ? (by / was) * 100 : Infinity;
  return by >= rule.amount - 0.005 && pct >= rule.pct - 1e-9;
}

/** "$6,600" / "$6,600.50". */
export const money = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: Number.isInteger(cents(n)) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Read a typed amount: "6,600", "$6600.00" → 6600. Empty or not a number → null. */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[$,\s]/g, "");
  if (!s || !/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return cents(Number(s));
}

export const sameMoney = (a: number | null | undefined, b: number | null | undefined) => Math.abs((a ?? 0) - (b ?? 0)) < 0.005;

/**
 * Share a new monthly budget across channels in the same proportions as now, to the
 * dollar; the biggest channel takes the rounding. With no budgets yet, it's shared evenly.
 */
export function shareTotal(total: number, current: { id: string; amount: number }[]): Record<string, number> {
  if (!current.length) return {};
  const base = sum(current.map((c) => c.amount));
  const big = [...current].sort((a, b) => b.amount - a.amount)[0].id;
  const out: Record<string, number> = {};
  let left = Math.round(total);
  for (const c of current) {
    if (c.id === big) continue;
    out[c.id] = Math.round(base > 0 ? (total * c.amount) / base : total / current.length);
    left -= out[c.id];
  }
  out[big] = cents(left + (total - Math.round(total)));
  return out;
}

// ---------- Dated lines (F-10) ----------

/** A line as the pop-up edits it. `plannedBefore` is what the plan had for its days before today (can't be taken away). */
export type EditLine = { start: string; end: string; amount: number; plannedBefore: number; name?: string | null };

/** A line as it is stored: what was planned up to `lockedThrough` stays as it was. */
export type StoredLine = { start: string; end: string; amount: number; lockedAmount: number; lockedThrough: string | null; name?: string | null };

/** The lines the pacing engine uses: a line running across the day it was saved is two straight lines (before and from that day). */
export function engineLines(lines: StoredLine[]): BudgetLine[] {
  return lines.flatMap((l) => {
    if (l.lockedThrough && l.lockedThrough >= l.start && l.lockedThrough < l.end) {
      return [
        { start: l.start, end: l.lockedThrough, amount: l.lockedAmount },
        { start: addDays(l.lockedThrough, 1), end: l.end, amount: cents(l.amount - l.lockedAmount) },
      ];
    }
    return [{ start: l.start, end: l.end, amount: l.amount }];
  });
}

/**
 * The channel's lines for the pop-up. `planTo(day)` is the plan so far through a day
 * (the pacing engine's cumulative plan), so each line knows what was planned before today.
 */
export function linesForEdit(o: { monthStart: string; monthEnd: string; today: string; budget: number; stored: StoredLine[] | null; planTo: (day: string) => number }): EditLine[] {
  const before = (start: string, end: string) => {
    if (start >= o.today) return 0;
    const last = end < o.today ? end : addDays(o.today, -1);
    return cents(o.planTo(last) - (start > o.monthStart ? o.planTo(addDays(start, -1)) : 0));
  };
  if (o.stored && o.stored.length) {
    return [...o.stored].sort((a, b) => a.start.localeCompare(b.start)).map((l) => ({ start: l.start, end: l.end, amount: l.amount, plannedBefore: before(l.start, l.end), name: l.name ?? null }));
  }
  return [{ start: o.monthStart, end: o.monthEnd, amount: o.budget, plannedBefore: before(o.monthStart, o.monthEnd), name: null }];
}

/** Days of a line from today on. */
const daysLeftIn = (l: { start: string; end: string }, today: string) => (l.end < today ? 0 : daysBetween(l.start > today ? l.start : today, l.end));

/** The days a new line can start on: today to the month's end, except days a line already starts on. */
export function splitDays(lines: EditLine[], today: string, monthEnd: string): string[] {
  const out: string[] = [];
  for (let d = today; d <= monthEnd; d = addDays(d, 1)) if (!lines.some((l) => l.start === d)) out.push(d);
  return out;
}

/**
 * "Change from a date": split the line holding `day` into two. What's left of the line
 * after what was planned before today is shared by the days each part has left.
 */
export function splitLine(lines: EditLine[], day: string, today: string): EditLine[] {
  const i = lines.findIndex((l) => l.start < day && l.end >= day);
  if (i < 0 || day < today) return lines;
  const l = lines[i];
  const left = daysLeftIn(l, today);
  const rest = cents(l.amount - l.plannedBefore);
  const aDays = daysLeftIn({ start: l.start, end: addDays(day, -1) }, today);
  const aAmount = cents(l.plannedBefore + (left ? (rest * aDays) / left : 0));
  const a: EditLine = { ...l, end: addDays(day, -1), amount: aAmount };
  const b: EditLine = { start: day, end: l.end, amount: cents(l.amount - aAmount), plannedBefore: 0, name: null };
  return [...lines.slice(0, i), a, b, ...lines.slice(i + 1)];
}

/** ✕: a line's days (and amount) join the line before. Only lines from today on can be removed. */
export function mergeLine(lines: EditLine[], i: number, today: string): EditLine[] {
  if (i < 1 || i >= lines.length || lines[i].start < today) return lines;
  const prev = lines[i - 1];
  const merged: EditLine = { ...prev, end: lines[i].end, amount: cents(prev.amount + lines[i].amount), plannedBefore: cents(prev.plannedBefore + lines[i].plannedBefore) };
  return [...lines.slice(0, i - 1), merged, ...lines.slice(i + 1)];
}

/** Share a change to the channel's month across its lines by the days each has left; days before today keep their plan. */
export function respreadLines(lines: EditLine[], newTotal: number, today: string): EditLine[] {
  const delta = cents(newTotal - sum(lines.map((l) => l.amount)));
  const open = lines.map((l) => daysLeftIn(l, today));
  const days = open.reduce((s, n) => s + n, 0);
  if (!days || Math.abs(delta) < 0.005) return lines;
  let given = 0;
  const lastOpen = open.map((n, i) => (n ? i : -1)).filter((i) => i >= 0).at(-1)!;
  return lines.map((l, i) => {
    if (!open[i]) return l;
    const share = i === lastOpen ? cents(delta - given) : cents((delta * open[i]) / days);
    given = cents(given + share);
    return { ...l, amount: cents(l.amount + share) };
  });
}

/** What's wrong with a set of lines, by line index; "lines" for the whole set. */
export function lineErrors(lines: EditLine[], o: { monthStart: string; monthEnd: string; today: string; original: EditLine[] }): Record<string, string> {
  const err: Record<string, string> = {};
  if (!lines.length || lines[0].start !== o.monthStart || lines.at(-1)!.end !== o.monthEnd) err.lines = "The lines must cover the whole month.";
  lines.forEach((l, i) => {
    if (i > 0 && lines[i - 1].end !== addDays(l.start, -1)) err.lines = "The lines must follow on from each other, with no gaps.";
    if (l.end < o.today) {
      const was = o.original.find((x) => x.start === l.start && x.end === l.end);
      if (!was || !sameMoney(was.amount, l.amount)) err[`line-${i}`] = "This line has ended, so it can't change.";
    }
    if (!(l.amount >= 0)) err[`line-${i}`] = "Enter an amount.";
    else if (l.amount < l.plannedBefore - 0.005) err[`line-${i}`] = `Can't be less than what was planned before today (${money(l.plannedBefore)}).`;
  });
  return err;
}

/** How the lines are stored: what was planned before today is kept as it was. */
export function toStored(lines: EditLine[], today: string): StoredLine[] {
  return lines.map((l) => ({
    start: l.start,
    end: l.end,
    amount: cents(l.amount),
    lockedAmount: l.start < today ? cents(l.plannedBefore) : 0,
    lockedThrough: l.start < today ? (l.end < today ? l.end : addDays(today, -1)) : null,
    name: l.name ?? null,
  }));
}

export const linesChanged = (a: EditLine[], b: EditLine[]) =>
  a.length !== b.length || a.some((l, i) => l.start !== b[i].start || l.end !== b[i].end || !sameMoney(l.amount, b[i].amount));

// ---------- One save ----------

export type EditDeal = { id: string; label: string; budget: number | null; lines: EditLine[] };

export type EditInput = {
  mode: "client" | "channel";
  /** Whole client: the new monthly budget and each channel's new amount. */
  total?: number | null;
  channels?: Record<string, number | null>;
  /** One channel: the channel and its lines after the edit. */
  dealId?: string;
  lines?: EditLine[];
  /** Whole client: the day it starts (today or later). One channel: the dates are in the lines. */
  startsOn?: string;
  reason: string;
  retype: string;
  clientApproved: boolean;
};

export type EditContext = {
  sizeBand: SizeBand | null | undefined;
  total: number | null;
  splitLocked: boolean;
  deals: EditDeal[];
  today: string;
  monthStart: string;
  monthEnd: string;
  /** The last day a change may start on. */
  lastStart: string;
};

export type PlannedChange = { dealId: string | null; label: string; before: number | null; after: number; big: boolean };

export type EditPlan = {
  changes: PlannedChange[];
  totalBefore: number | null;
  totalAfter: number;
  /** The amount to type again. */
  retypeAmount: number;
  big: boolean;
  needsApproval: boolean;
  startsOn: string;
  /** Each changed channel's lines after the save (One channel, or a channel with dated lines). null: no dated lines. */
  lineSets: { dealId: string; lines: EditLine[] | null }[];
  errors: Record<string, string>;
};

/** Work out what a save changes, and what still stops it. */
export function planEdit(ctx: EditContext, input: EditInput): EditPlan {
  const errors: Record<string, string> = {};
  const totalBefore = ctx.total;
  const changes: PlannedChange[] = [];
  const lineSets: EditPlan["lineSets"] = [];
  let totalAfter = ctx.total ?? 0;
  let retypeAmount = 0;
  let startsOn = ctx.today;

  if (input.mode === "client") {
    const total = input.total ?? null;
    if (total === null || !(total > 0)) errors.total = "Enter the monthly budget.";
    totalAfter = total ?? 0;
    retypeAmount = totalAfter;
    startsOn = input.startsOn ?? ctx.today;
    if (startsOn < ctx.today) errors.startsOn = "Choose today or a later day.";
    else if (startsOn > ctx.lastStart) errors.startsOn = "Choose a day in the next two months.";
    const amounts = ctx.deals.map((d) => ({ d, after: input.channels?.[d.id] ?? null }));
    for (const { d, after } of amounts) {
      if (after === null || !(after >= 0)) {
        errors[`ch-${d.id}`] = "Enter an amount (0 for none).";
        continue;
      }
      if (sameMoney(after, d.budget)) continue;
      changes.push({ dealId: d.id, label: d.label, before: d.budget, after, big: isBigChange(ctx.sizeBand, d.budget, after) });
      if (d.lines.length > 1) {
        // A channel with dated lines takes the change across its remaining days; days before today keep their plan.
        // (A change starting later is worked out again on its day.)
        const next = respreadLines(d.lines, after, ctx.today);
        if (Object.keys(lineErrors(next, { monthStart: ctx.monthStart, monthEnd: ctx.monthEnd, today: ctx.today, original: d.lines })).length) {
          errors[`ch-${d.id}`] = `Can't be less than what was planned before today (${money(sum(d.lines.map((l) => l.plannedBefore)))}).`;
        }
        lineSets.push({ dealId: d.id, lines: next });
      }
    }
    const left = cents(totalAfter - sum(amounts.map((a) => a.after ?? 0)));
    if (!errors.total && Math.abs(left) >= 0.5) errors.left = left > 0 ? `${money(left)} still to share between the channels.` : `The channels are ${money(-left)} over the monthly budget.`;
    if (!sameMoney(totalAfter, ctx.total)) changes.unshift({ dealId: null, label: "Monthly budget", before: ctx.total, after: totalAfter, big: isBigChange(ctx.sizeBand, ctx.total, totalAfter) });
  } else {
    const d = ctx.deals.find((x) => x.id === input.dealId);
    if (!d) {
      errors.channel = "Choose a channel.";
    } else {
      const lines = input.lines ?? d.lines;
      Object.assign(errors, lineErrors(lines, { monthStart: ctx.monthStart, monthEnd: ctx.monthEnd, today: ctx.today, original: d.lines }));
      const after = sum(lines.map((l) => l.amount));
      retypeAmount = after;
      if (!sameMoney(after, d.budget)) {
        changes.push({ dealId: d.id, label: d.label, before: d.budget, after, big: isBigChange(ctx.sizeBand, d.budget, after) });
        totalAfter = cents((ctx.total ?? 0) + after - (d.budget ?? 0));
        changes.unshift({ dealId: null, label: "Monthly budget", before: ctx.total, after: totalAfter, big: isBigChange(ctx.sizeBand, ctx.total, totalAfter) });
      }
      if (linesChanged(lines, d.lines)) lineSets.push({ dealId: d.id, lines: lines.length > 1 ? lines : null });
      if (!changes.length && !linesChanged(lines, d.lines)) errors.none = "Nothing has changed yet.";
    }
  }
  if (input.mode === "client" && !changes.length) errors.none = "Nothing has changed yet.";

  const big = changes.some((c) => c.big);
  const moved = input.mode === "client" && changes.some((c) => c.dealId !== null) && sameMoney(totalAfter, ctx.total);
  const needsApproval = big || (ctx.splitLocked && (moved || changes.some((c) => c.dealId !== null)));
  if (!input.reason.trim()) errors.reason = "Add a reason.";
  const typed = parseAmount(input.retype);
  if (typed === null || !sameMoney(typed, retypeAmount)) errors.retype = `Type ${money(retypeAmount)} to confirm.`;
  if (needsApproval && !input.clientApproved) errors.approved = "Tick to confirm the client approved it.";
  return { changes, totalBefore, totalAfter, retypeAmount, big, needsApproval, startsOn, lineSets, errors };
}
