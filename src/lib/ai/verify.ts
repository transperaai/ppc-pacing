// Ticket #21: every figure in an AI answer is checked by code against the data the app's
// own read-only queries gave the AI, before the answer is sent (AC-11: no answer sent with
// a figure that doesn't match). Plain code, no AI.
//
// What counts as a figure, and when it matches:
// - Money ("$2,709.68", "$2,710", "$2.7k", "US$0.50"): equal to a figure in the data to the
//   cent, or to the whole dollar as the board rounds it, or to the $100 for "k" amounts.
// - Percentages ("+18.5%", "18%", "−32%"): equal to a percentage in the data to one
//   decimal, or to the whole percent. The sign is read from the words ("over", "under").
// - Other numbers above 10: equal to a number in the data (rounded the same way as money).
//   Whole numbers up to 10 are counts ("3 clients", "2 channels") and pass.
// - Dates and times ("14 Dec", "December 2026", "2026-12-14", "9:00") are not figures.

export type FigureKind = "money" | "percent" | "number";
export type Figure = { raw: string; kind: FigureKind; value: number; /** "k" amounts are rounded to the $100. */ thousands: boolean };

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december";
const DATE_PATTERNS = [
  /\b\d{4}-\d{2}-\d{2}\b/g, // 2026-12-14
  new RegExp(`\\b(?:${MONTHS})\\.?,?\\s+(?:19|20)\\d{2}\\b`, "gi"), // December 2026, Dec 2026
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\b\\.?(?:\\s+\\d{4})?`, "gi"), // 14 Dec (2026)
  new RegExp(`\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`, "gi"), // Dec 14
  /\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, // 9:00 am
  /\b\d{1,2}\s*(?:am|pm)\b/gi, // 9am
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, // 14/12
  /\b(?:PA|ND|KA|SPD|REQ|ERR|JOB|HS|WN|BM)-\d+\b/g, // alert references
];

/** Take out what isn't a figure (dates, times, references, links). */
function strip(text: string): string {
  let t = text.replace(/<[^>|]*\|([^>]*)>/g, "$1").replace(/https?:\/\/\S+/g, " ");
  for (const p of DATE_PATTERNS) t = t.replace(p, " ");
  return t;
}

const num = (s: string) => Number(s.replace(/,/g, ""));

/** Every money amount, percentage and other number in a piece of text. */
export function extractFigures(text: string): Figure[] {
  const out: Figure[] = [];
  let t = strip(text);
  t = t.replace(/(?:US|A|AU)?\$\s?([+\-−]?)(\d[\d,]*(?:\.\d+)?)\s?([kKmM])?\b/g, (raw, _sign: string, n: string, unit: string | undefined) => {
    const mult = unit ? (unit.toLowerCase() === "k" ? 1000 : 1_000_000) : 1;
    out.push({ raw: raw.trim(), kind: "money", value: num(n) * mult, thousands: Boolean(unit) });
    return " ";
  });
  t = t.replace(/[+\-−]?(\d[\d,]*(?:\.\d+)?)\s?%/g, (raw, n: string) => {
    out.push({ raw: raw.trim(), kind: "percent", value: num(n), thousands: false });
    return " ";
  });
  t.replace(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)(?![\w%])/g, (raw, n: string) => {
    out.push({ raw: raw.trim(), kind: "number", value: num(n), thousands: false });
    return " ";
  });
  return out.filter((f) => Number.isFinite(f.value));
}

/** The figures the AI was given: every number in the tool results, and every figure written in their text. */
export type Allowed = { amounts: number[]; percents: number[] };

export function allowedFrom(data: unknown): Allowed {
  const amounts: number[] = [];
  const percents: number[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v)) amounts.push(Math.abs(v));
    else if (typeof v === "string") {
      for (const f of extractFigures(v)) (f.kind === "percent" ? percents : amounts).push(Math.abs(f.value));
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(data);
  return { amounts, percents };
}

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol + 1e-9;

function matches(f: Figure, allowed: Allowed): boolean {
  const v = Math.abs(f.value);
  if (f.kind === "percent") return allowed.percents.some((p) => near(v, p, 0.05) || (Number.isInteger(v) && Math.round(p) === v));
  if (f.kind === "number" && Number.isInteger(v) && v <= 10) return true;
  return allowed.amounts.some((a) => {
    if (f.thousands) return near(v, a, 50) || near(v, Math.round(a / 100) * 100, 0.5);
    if (near(v, a, 0.005)) return true;
    // Whole dollars, as the board shows them.
    return Number.isInteger(v) && Math.round(a) === v;
  });
}

export type Verdict = { ok: boolean; figures: Figure[]; mismatches: Figure[] };

/** Check every figure in an answer against the data it was built from. */
export function verifyAnswer(answer: string, data: unknown): Verdict {
  const figures = extractFigures(answer);
  const allowed = allowedFrom(data);
  const mismatches = figures.filter((f) => !matches(f, allowed));
  return { ok: mismatches.length === 0, figures, mismatches };
}
