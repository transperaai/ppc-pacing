// Ticket #9 · F-14, F-24 · AC-05 (core), AC-06 (statuses): the pacing engine.
// AC-05: the worked cases match to the cent: calendar month, start/end dates, dated lines,
//        mid-month change (spend kept, remainder spread), two accounts summed, lifetime.
// AC-06: every case just inside and just outside each threshold gets the right status.
import { describe, expect, it } from "vitest";
import {
  dailySuggestion,
  DEFAULT_THRESHOLDS,
  forecastReading,
  formatVariance,
  monthInput,
  pace,
  statusFor,
  worse,
  type PacingInput,
} from "@/lib/pacing";
import { addDays } from "@/lib/windsor-load";

/** Even daily spend from `from` to `to`, adding up to `total` exactly (the last day takes the cents left). */
function evenSpend(from: string, to: string, total: number): Record<string, number> {
  const out: Record<string, number> = {};
  const ds: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) ds.push(d);
  const each = Math.floor((total * 100) / ds.length);
  ds.forEach((d, i) => (out[d] = (i === ds.length - 1 ? total * 100 - each * (ds.length - 1) : each) / 100));
  return out;
}

const month = (amount: number): Pick<PacingInput, "periodStart" | "periodEnd" | "lines"> => ({
  periodStart: "2026-12-01",
  periodEnd: "2026-12-31",
  lines: [{ start: "2026-12-01", end: "2026-12-31", amount }],
});

describe("AC-05 · the worked calculations match to the cent", () => {
  it("calendar month (scenario 1): Aussie Buckets Google $6,000, $2,650 spent to 14 Dec", () => {
    const p = pace({ ...month(6000), spend: evenSpend("2026-12-01", "2026-12-14", 2650), through: "2026-12-14" });
    expect(p.budget).toBe(6000);
    expect(p.spent).toBe(2650);
    expect(p.expected).toBe(2709.68); // 6,000 × 14 ÷ 31
    expect(formatVariance(p.variance)).toBe("−2.2%");
    expect(p.used).toBeCloseTo(2650 / 6000, 10);
    expect(p.status).toBe("on_track");
    expect(p.daysLeft).toBe(17);
    // Forecast = 2,650 + (last 7 days' average) × 17 days left.
    const spend = evenSpend("2026-12-01", "2026-12-14", 2650);
    const last7 = ["08", "09", "10", "11", "12", "13", "14"].reduce((s, d) => s + spend[`2026-12-${d}`], 0);
    expect(p.forecast).toBe(Math.round((2650 + (last7 / 7) * 17) * 100) / 100);
    expect(p.aheadBy).toBe(-59.68);
  });

  it("start and end dates: a line from 10 to 20 Dec is planned only on its own days", () => {
    const p = pace({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      lines: [{ start: "2026-12-10", end: "2026-12-20", amount: 1100 }],
      spend: evenSpend("2026-12-10", "2026-12-14", 520),
      through: "2026-12-14",
    });
    expect(p.expected).toBe(500); // $100 a day for 5 days
    expect(p.daysLeft).toBe(6); // 15 to 20 Dec
    expect(p.forecast).toBe(1144); // 520 + 104 × 6 (the 7-day average starts with the data)
    expect(p.perDayNeeded).toBe(96.67); // (1,100 − 520) ÷ 6
    expect(formatVariance(p.variance)).toBe("+4%");
  });

  it("consecutive dated lines each have their own straight line", () => {
    const p = pace({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      lines: [
        { start: "2026-12-01", end: "2026-12-19", amount: 3800 }, // $200 a day
        { start: "2026-12-20", end: "2026-12-31", amount: 1200 }, // wind-down, $100 a day
      ],
      spend: { ...evenSpend("2026-12-01", "2026-12-19", 3800), ...evenSpend("2026-12-20", "2026-12-25", 600) },
      through: "2026-12-25",
    });
    expect(p.budget).toBe(5000);
    expect(p.expected).toBe(4400); // 3,800 + 6 × 100
    expect(p.daysLeft).toBe(6);
    expect(p.points.find((x) => x.date === "2026-12-10")!.plan).toBe(2000);
    expect(p.status).toBe("on_track");
  });

  it("mid-month change (scenario 3): $6,000 to $7,500 from 15 Dec keeps the $2,700 spent and spreads the rest", () => {
    const changes = [{ effectiveFrom: "2026-12-15", monthlyBudget: 7500, previousBudget: 6000 }];
    const shape = monthInput("2026-12-15", 7500, changes);
    expect(shape.lines).toEqual([{ start: "2026-12-01", end: "2026-12-31", amount: 6000 }]);
    const spend = evenSpend("2026-12-01", "2026-12-14", 2700);
    const before = pace({ ...shape, spend, through: "2026-12-14" });
    // The past is judged on the old plan: the change starts tomorrow (15 Dec).
    expect(before.expected).toBe(2709.68);
    expect(before.budget).toBe(7500);
    const plan = (d: string) => before.points.find((x) => x.date === d)!.plan;
    expect(plan("2026-12-15")).toBe(2982.35); // 2,700 + 282.35
    expect(Math.round((plan("2026-12-31") - plan("2026-12-30")) * 100) / 100).toBe(282.35);
    expect(plan("2026-12-31")).toBe(7500);
    expect(before.perDayNeeded).toBe(282.35); // (7,500 − 2,700) ÷ 17

    // Two days later, $560 more spent: expected = 2,700 + 2 × 282.35.
    const later = pace({ ...shape, spend: { ...spend, "2026-12-15": 280, "2026-12-16": 280 }, through: "2026-12-16" });
    expect(later.expected).toBe(3264.71);
  });

  it("a change on the 1st is simply the month's budget", () => {
    const shape = monthInput("2026-12-10", 4000, [{ effectiveFrom: "2026-12-01", monthlyBudget: 4000, previousBudget: 3000 }]);
    expect(shape.lines[0].amount).toBe(4000);
    expect(shape.changes).toEqual([]);
  });

  it("two accounts on one channel: their spend is added before pacing", () => {
    const a = evenSpend("2026-12-01", "2026-12-14", 4200);
    const b = evenSpend("2026-12-01", "2026-12-14", 1800);
    const combined: Record<string, number> = {};
    for (const s of [a, b]) for (const [d, v] of Object.entries(s)) combined[d] = Math.round(((combined[d] ?? 0) + v) * 100) / 100;
    const p = pace({ ...month(15000), spend: combined, through: "2026-12-14" });
    expect(p.spent).toBe(6000);
    expect(p.expected).toBe(6774.19); // 15,000 × 14 ÷ 31
    expect(p.status).toBe("under"); // −11.4%
  });

  it("lifetime: $6,100 over 15 Nov to 14 Jan paces over its own flight", () => {
    const p = pace({
      periodStart: "2026-11-15",
      periodEnd: "2027-01-14",
      lines: [{ start: "2026-11-15", end: "2027-01-14", amount: 6100 }], // 61 days, $100 a day
      spend: evenSpend("2026-11-15", "2026-12-14", 3000),
      through: "2026-12-14",
    });
    expect(p.expected).toBe(3000); // 30 days
    expect(p.spent).toBe(3000);
    expect(p.daysLeft).toBe(31);
    expect(p.forecast).toBe(6100);
    expect(p.status).toBe("on_track");
  });

  it("the daily suggestion lands on budget, to the nearest $5", () => {
    expect(dailySuggestion({ perDayNeeded: 282.35, perDayNow: 192.86 })).toEqual({ verb: "Raise to", amount: 280 });
    expect(dailySuggestion({ perDayNeeded: 264, perDayNow: 245 })).toEqual({ verb: "Keep at", amount: 265 });
    expect(dailySuggestion({ perDayNeeded: 100, perDayNow: 140 })).toEqual({ verb: "Lower to", amount: 100 });
    expect(dailySuggestion({ perDayNeeded: null, perDayNow: 140 })).toBeNull();
  });

  it("the forecast reading: over, under or on track by the same bands", () => {
    expect(forecastReading(4261, 4000)).toEqual({ kind: "over", by: 261, share: 4261 / 4000 });
    expect(forecastReading(11900, 12000).kind).toBe("on_track");
    expect(forecastReading(3000, 4000)).toMatchObject({ kind: "under", by: 1000 });
  });
});

describe("AC-06 · every status lands exactly at its threshold", () => {
  const at = (pct: number) => statusFor(pct / 100, null).status;
  it("on track from −10% to +5%, inclusive", () => {
    expect(at(0)).toBe("on_track");
    expect(at(-10)).toBe("on_track");
    expect(at(5)).toBe("on_track");
  });
  it("underpacing just below −10% to −25%", () => {
    expect(at(-10.01)).toBe("under");
    expect(at(-25)).toBe("under");
  });
  it("critical underpacing below −25%", () => {
    expect(at(-25.01)).toBe("critical_under");
  });
  it("overpacing just above +5% to +15%", () => {
    expect(at(5.01)).toBe("over");
    expect(at(15)).toBe("over");
  });
  it("critical overspend above +15%", () => {
    expect(at(15.01)).toBe("critical_over");
  });
  it("critical overspend when the forecast is over 110% of budget, even on track", () => {
    expect(statusFor(0, 1.1)).toEqual({ status: "on_track", because: null });
    expect(statusFor(0, 1.1001)).toEqual({ status: "critical_over", because: "forecast" });
  });
  it("thresholds come from Settings", () => {
    expect(statusFor(0.06, null, { ...DEFAULT_THRESHOLDS, onTrackUpper: 8 }).status).toBe("on_track");
  });

  it("scenario 2: $2,900 is Overpacing; $3,200 is Critical overspend", () => {
    const a = pace({ ...month(6000), spend: evenSpend("2026-12-01", "2026-12-14", 2900), through: "2026-12-14" });
    expect(formatVariance(a.variance)).toBe("+7%");
    expect(a.status).toBe("over");
    const b = pace({ ...month(6000), spend: evenSpend("2026-12-01", "2026-12-14", 3200), through: "2026-12-14" });
    expect(formatVariance(b.variance)).toBe("+18.1%");
    expect(b.status).toBe("critical_over");
    expect(b.criticalBecause).toBe("spend");
  });

  it("finds the day spend went off pace", () => {
    // On plan to 4 Dec, then $50 a day more than plan.
    const spend: Record<string, number> = {};
    for (let d = "2026-12-01"; d <= "2026-12-14"; d = addDays(d, 1)) spend[d] = d <= "2026-12-04" ? 100 : 160;
    const p = pace({ ...month(3100), spend, through: "2026-12-14" });
    expect(p.status).not.toBe("on_track");
    expect(p.offPaceSince).not.toBeNull();
    expect(p.offPaceSince! > "2026-12-04").toBe(true);
    const day = p.points.find((x) => x.date === p.offPaceSince)!;
    expect(day.spent! / day.plan - 1).toBeGreaterThan(0.05);
  });

  it("worst first: status, then the size of the variance", () => {
    const xs = [
      { status: "on_track" as const, variance: 0.01 },
      { status: "critical_under" as const, variance: -0.3 },
      { status: "over" as const, variance: 0.07 },
      { status: "critical_over" as const, variance: 0.4 },
    ].sort(worse);
    expect(xs.map((x) => x.status)).toEqual(["critical_over", "critical_under", "over", "on_track"]);
  });
});
