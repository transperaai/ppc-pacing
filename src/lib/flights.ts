import { monthOf } from "./pacing";

// Ticket #16 (F-11, F-12): how Extras read, everywhere they show. The figures come from the
// pacing engine (src/lib/pacing.ts); this file only words them, so the client page, the
// board, the change log and the Slack summary all say the same thing.

export type ExtraLike = { name: string; amount: number; start: string; end: string; reason: string; endedAt?: string | null };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (d: string) => Number(d.slice(8, 10));
const monthName = (d: string) => MONTHS[Number(d.slice(5, 7)) - 1];

/** "10–19 Dec", "26 Dec", "1–31 Jan". Extras sit inside one month. */
export function extraDates(start: string, end: string): string {
  if (start === end) return `${dayOf(start)} ${monthName(start)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${dayOf(start)}–${dayOf(end)} ${monthName(end)}`;
  return `${dayOf(start)} ${monthName(start)}–${dayOf(end)} ${monthName(end)}`;
}

/** "$2,000.00". */
export const moneyCents = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "$2,000". */
export const moneyWhole = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

/** The one line when an Extra ends: "Extra 'Boxing Day push' ended, $300.00 underspent". Unspent money is not carried forward. */
export function extraEndedLine(name: string, unspent: number): string {
  return unspent > 0.004 ? `Extra '${name}' ended, ${moneyCents(unspent)} underspent` : `Extra '${name}' ended, fully spent`;
}

/** Extras running on a day (inside their dates and not ended). */
export function runningOn<T extends ExtraLike>(extras: T[], day: string): T[] {
  return extras.filter((x) => x.start <= day && x.end >= day && !x.endedAt);
}

/** The board's tag under a client name: "Extra: Black Friday" (or "2 Extras: A, B"). */
export function flightTag(running: ExtraLike[]): string | null {
  if (!running.length) return null;
  return running.length === 1 ? `Extra: ${running[0].name}` : `${running.length} Extras: ${running.map((x) => x.name).join(", ")}`;
}

/** The tag's tooltip: each Extra's amount, dates and reason. */
export function flightTip(running: ExtraLike[]): string {
  return running.map((x) => `${x.name}: ${moneyWhole(x.amount)} on top, ${extraDates(x.start, x.end)}. ${x.reason}`).join("\n");
}

/** Slack status lines inside a flight show its name and reason: " · Extra: Boxing Day push $2,000 (10–19 Dec), Boxing Day sale agreed with the client". */
export function flightStatusSuffix(running: ExtraLike[]): string {
  return running.map((x) => ` · Extra: ${x.name} ${moneyWhole(x.amount)} (${extraDates(x.start, x.end)}), ${x.reason}`).join("");
}

/** What an Extra save sends (Flight planner → /api/flights/extras). */
export type ExtraInput = {
  id: string | null;
  dealId: string;
  name: string;
  amount: number;
  start: string;
  end: string;
  reason: string;
  clientApproved: boolean;
  /** The campaigns that run this flight (Austin, 17 Dec): at least one. */
  campaigns: { id: string; name: string }[];
  /** The amount typed again, as a check (paste is blocked in the form). */
  retype: string;
  remove: boolean;
};

/** "2,000", "$2,000.00" → 2000. Anything else → NaN. */
export function parseAmount(v: string): number {
  const t = v.replace(/[$,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
}

/** Every rule an Extra save has to pass, in the order the form shows them. Returns the first problem, or null. */
export function extraProblem(x: ExtraInput, ctx: { today: string; existing: { amount: number; start: string; end: string } | null }): string | null {
  if (!x.reason.trim()) return x.remove ? "Say why it's being removed. It goes in the change log." : "Say why. It goes in the change log for everyone to see.";
  if (x.remove) return x.id ? null : "Choose an Extra to remove.";
  if (!x.name.trim()) return "Give the Extra a name, such as \"Boxing Day sale\".";
  if (!x.campaigns.length) return "Tick the campaigns that run this flight. For more budget without its own campaigns, use Edit budget to add a dated budget instead.";
  if (!(x.amount > 0) || Math.round(x.amount * 100) !== x.amount * 100) return "Enter an amount above $0, to the cent.";
  if (x.end < x.start) return "The end date is before the start date.";
  if (x.start.slice(0, 7) !== x.end.slice(0, 7)) return "An Extra sits inside one month. Add one for each month.";
  if (x.start < monthOf(ctx.today).start) return "An Extra can't start in an earlier month.";
  if (!x.id && x.end < ctx.today) return "This Extra would already be over. Pick dates from today onwards.";
  const raises = !ctx.existing || x.amount > ctx.existing.amount;
  if (raises && !x.clientApproved) return "Tick this to confirm the client approved the extra spend.";
  if (parseAmount(x.retype) !== x.amount) return `Type the amount again to confirm (${moneyCents(x.amount)}).`;
  return null;
}

