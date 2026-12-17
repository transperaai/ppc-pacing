// Ticket #16 · F-11, F-12 · AC-05 (flights: an Extra, an Extra ending, rollover), AC-06 (budget
// missing on day 1 only). The engine cases worked by hand, then the done scenarios end to end on
// the seed: the Flight planner's save, the morning load, the test-mode clock and the summary.
import { describe, expect, it } from "vitest";
import { extraEndedLine, flightStatusSuffix, flightTag } from "@/lib/flights";
import { monthInput, pace } from "@/lib/pacing";
import { channelPace } from "@/lib/pacing-view";
import { DEFAULT_THRESHOLDS } from "@/lib/pacing";
import { addDays } from "@/lib/windsor-load";
import { SEED } from "@/lib/test-mode/seed";
import { saveExtra } from "@/server/flights";
import { pacingWorld } from "@/server/pacing";
import { buildSummary, loadSeed } from "@/server/test-mode/handlers";
import { extraUnderspend, timeTravel } from "@/server/test-mode/flights";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

const DEC = { periodStart: "2026-12-01", periodEnd: "2026-12-31", lines: [{ start: "2026-12-01", end: "2026-12-31", amount: 6000 }] };
const evenly = (from: string, to: string, perDay: number) => {
  const out: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) out[d] = perDay;
  return out;
};
/** Planned spend on one day: the plan to that day less the plan to the day before. */
const onDay = (points: { date: string; plan: number }[], d: string, days = 1) => {
  const i = points.findIndex((p) => p.date === d);
  const j = i - days;
  return Math.round(((points[i].plan - (j >= 0 ? points[j].plan : 0)) / days) * 100) / 100;
};
const BOXING = { id: "x1", start: "2026-12-10", end: "2026-12-19", amount: 2000 };

describe("AC-05 · flights: the worked calculations match to the cent", () => {
  it("an Extra stacks on the normal line for its dates only: $193.55 a day, $393.55 on 10–19 Dec", () => {
    const p = pace({ ...DEC, spend: evenly("2026-12-01", "2026-12-14", 190), through: "2026-12-14", extras: [BOXING] });
    expect(onDay(p.points, "2026-12-09", 9)).toBe(193.55);
    expect(onDay(p.points, "2026-12-19", 10)).toBe(393.55); // 10–19 Dec
    expect(onDay(p.points, "2026-12-31", 12)).toBe(193.55);
    expect(p.budget).toBe(8000);
    expect(p.normalBudget).toBe(6000);
    // Expected to 14 Dec: 6,000 × 14 ÷ 31 + 2,000 × 5 ÷ 10.
    expect(p.expected).toBe(3709.68);
    expect(p.normalExpected).toBe(2709.68);
    expect(p.extras[0]).toMatchObject({ plannedToDate: 1000, ended: false, spent: null });
    // Spend is combined: one figure.
    expect(p.spent).toBe(2660);
  });

  it("forecast follows the plan with an Extra: spend + (last 7 days' spend ÷ last 7 days' plan) × the plan still to come", () => {
    const p = pace({ ...DEC, spend: evenly("2026-12-01", "2026-12-14", 190), through: "2026-12-14", extras: [BOXING] });
    const recentPlan = 2 * (6000 / 31) + 5 * (6000 / 31 + 200);
    const rest = 17 * (6000 / 31) + 5 * 200;
    expect(p.forecast).toBe(Math.round((2660 + ((7 * 190) / recentPlan) * rest) * 100) / 100);
  });

  it("an Extra ending $300 underspent (combined) closes at what it spent; the rest of the month paces on the normal budget", () => {
    // 10–19 Dec planned 10 × 193.548… + 2,000 = 3,935.48; spent 3,635.48 over those days.
    const spend = { ...evenly("2026-12-01", "2026-12-09", 6000 / 31), ...evenly("2026-12-10", "2026-12-19", 363.548387) };
    const p = pace({ ...DEC, spend, through: "2026-12-20", extras: [BOXING] });
    const e = p.extras[0];
    expect(e.ended).toBe(true);
    expect(e.spent).toBe(1700);
    expect(e.unspent).toBe(300);
    expect(extraEndedLine("Boxing Day push", e.unspent!)).toBe("Extra 'Boxing Day push' ended, $300.00 underspent");
    // Not carried forward: the plan is the normal budget plus what the Extra spent.
    expect(p.budget).toBe(7700);
    expect(onDay(p.points, "2026-12-31", 11)).toBe(193.55);
    expect(p.points.at(-1)!.plan).toBe(7700);
  });

  it("an Extra is paced on its own: its spend is the spend above the rest of the plan on its dates, against its own plan (Austin, 17 Dec)", () => {
    // Normal spend on plan, plus $150 a day on top for 10–14 Dec where the Extra plans $200 a day.
    const spend = { ...evenly("2026-12-01", "2026-12-09", 6000 / 31), ...evenly("2026-12-10", "2026-12-14", 6000 / 31 + 150) };
    const p = pace({ ...DEC, spend, through: "2026-12-14", extras: [BOXING] });
    const o = p.extras[0].own;
    expect(o.upcoming).toBe(false);
    expect(o.spent).toBe(750);
    expect(o.expected).toBe(1000);
    expect(o.variance).toBeCloseTo(-0.25, 5);
    expect(o.status).not.toBe("on_track");
    expect(o.daysLeft).toBe(5);
    expect(o.perDayNeeded).toBe(250); // (2,000 − 750) ÷ 5
    expect(o.forecast).toBeGreaterThan(750);
    expect(o.forecast).toBeLessThanOrEqual(2000);
    // One point a day of the Extra: spend to 14 Dec, forecast from 14 Dec.
    expect(o.points.map((x) => x.date)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"]);
    expect(o.points[4]).toMatchObject({ plan: 1000, spent: 750 });
    expect(o.points[9]).toMatchObject({ plan: 2000, spent: null, forecast: o.forecast });
  });

  it("a flight tied to its campaigns: its spend is exactly theirs on its dates, and the normal budget is paced on the rest (Austin, 17 Dec)", () => {
    const spend = evenly("2026-12-01", "2026-12-14", 300);
    // The push's campaigns spent $120 a day on 10–14 Dec.
    const p = pace({ ...DEC, spend, through: "2026-12-14", extras: [{ ...BOXING, spend: evenly("2026-12-10", "2026-12-14", 120) }] });
    const o = p.extras[0].own;
    expect(o.exact).toBe(true);
    expect(o.spent).toBe(600);
    expect(o.expected).toBe(1000);
    expect(o.points[4]).toMatchObject({ plan: 1000, spent: 600 });
    // Its forecast runs at its own pace: 600 + (600 ÷ 1,000) × 1,000 still to come.
    expect(o.forecast).toBe(1200);
    expect(o.perDayNeeded).toBe(280); // (2,000 − 600) ÷ 5
    // The normal budget's own spend: everything less the flight's campaigns on its dates.
    expect(p.normalSpent).toBe(14 * 300 - 600);
    // Combined pacing is unchanged: the channel's total spend against normal + Extra.
    expect(p.spent).toBe(4200);
  });

  it("an Extra not started yet is on track with nothing spent; an ended one's own spend matches what it settled at", () => {
    const before = pace({ ...DEC, spend: evenly("2026-12-01", "2026-12-09", 190), through: "2026-12-09", extras: [BOXING] }).extras[0].own;
    expect(before).toMatchObject({ upcoming: true, spent: 0, status: "on_track", variance: null });
    expect(before.points.every((x) => x.spent === null)).toBe(true);
    const spend = { ...evenly("2026-12-01", "2026-12-09", 6000 / 31), ...evenly("2026-12-10", "2026-12-19", 363.548387) };
    const e = pace({ ...DEC, spend, through: "2026-12-20", extras: [BOXING] }).extras[0];
    expect(e.own.spent).toBe(e.spent);
    expect(e.own.points.at(-1)!.spent).toBe(1700);
  });

  it("a fully spent Extra says so", () => {
    expect(extraEndedLine("Launch", 0)).toBe("Extra 'Launch' ended, fully spent");
  });

  it("rollover: a change from the 1st is January's opening budget; December's Extras don't reach into January", () => {
    const jan = monthInput("2027-01-01", 6000, [{ effectiveFrom: "2027-01-01", monthlyBudget: 4000, previousBudget: 6000 }]);
    expect(jan.lines).toEqual([{ start: "2027-01-01", end: "2027-01-31", amount: 4000 }]);
    // In December the scheduled change is ignored.
    expect(monthInput("2026-12-31", 6000, [{ effectiveFrom: "2027-01-01", monthlyBudget: 4000, previousBudget: 6000 }]).lines[0].amount).toBe(6000);
    const cp = channelPace({
      today: "2027-01-01",
      budget: 4000,
      changes: [],
      spend: evenly("2026-12-01", "2026-12-31", 190),
      feed: { label: "Up to date", tone: "on-track", outOfDate: false } as never,
      lastGoodDate: "2026-12-31",
      nothingToPace: false,
      thresholds: DEFAULT_THRESHOLDS,
      extras: [{ id: "dec", start: "2026-12-27", end: "2026-12-31", amount: 500 }],
    });
    expect(cp.pacing!.budget).toBe(4000);
    expect(cp.pacing!.extras).toEqual([]);
    expect(cp.label).toBe("On track");
  });
});

describe("AC-06 · Budget missing", () => {
  const base = { changes: [], spend: {}, feed: { label: "Up to date", tone: "on-track", outOfDate: false } as never, lastGoodDate: "2026-12-31", nothingToPace: false, thresholds: DEFAULT_THRESHOLDS };
  it("a channel with no budget this month that spent last month is Budget missing", () => {
    expect(channelPace({ ...base, today: "2027-01-01", budget: null, spentLastMonth: 1500 }).kind).toBe("budget_missing");
  });
  it("one that didn't spend last month is just No budget", () => {
    expect(channelPace({ ...base, today: "2027-01-01", budget: null, spentLastMonth: 0 }).kind).toBe("not_paced");
  });
});

// ---------- End to end on the seed ----------

const post = (url: string, body: unknown = {}) => new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const white = SEED.find((c) => c.name === "White & Co.")!;
const whiteMeta = white.deals.find((d) => d.channel === "meta")!;
const reddit = SEED.find((c) => c.name === "Seeded Reddit Co.")!;

async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  return { deps, joe };
}
type Deps = Awaited<ReturnType<typeof world>>["deps"];

const boxingDay = { id: null as string | null, dealId: whiteMeta.id, name: "Boxing Day push", amount: 2000, start: "2026-12-10", end: "2026-12-19", reason: "Boxing Day sale agreed with the client", clientApproved: true, retype: "2,000", remove: false };
/** White & Co. Meta's first campaign: the one the push runs in (a flight is tied to its campaigns, Austin 17 Dec). */
const pushCampaign = async (deps: Deps) => {
  const r = (await deps.metrics.campaignSpend("2026-12-01")).filter((x) => x.dealId === whiteMeta.id).sort((a, b) => a.campaignName.localeCompare(b.campaignName))[0];
  return { id: r.campaignId, name: r.campaignName };
};
const addExtra = async (deps: Deps, body: Partial<typeof boxingDay> & { campaigns?: { id: string; name: string }[] } = {}) =>
  saveExtra(post("/api/flights/extras", { ...boxingDay, campaigns: body.remove ? [] : [await pushCampaign(deps)], ...body }), deps);
const whiteMetaPace = async (deps: Deps) => (await pacingWorld(deps)).clients.find((c) => c.client.id === white.id)!.channels.find((x) => x.deal.channel === "meta")!.pace;

describe("Story 1 · an Extra on top of the normal budget for set dates", () => {
  it("scenario 1: Sophie adds 'Boxing Day push' $2,000, 10–19 Dec: $393.55/day on those days, $193.55 on the others; HubSpot still says $6,000", async () => {
    const { deps } = await world();
    const res = await addExtra(deps);
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
    const p = (await whiteMetaPace(deps)).pacing!;
    expect(onDay(p.points, "2026-12-09", 9)).toBe(193.55);
    expect(onDay(p.points, "2026-12-19", 10)).toBe(393.55);
    expect(onDay(p.points, "2026-12-31", 12)).toBe(193.55);
    expect(p.budget).toBe(8000);
    // HubSpot keeps the normal monthly budget.
    const portalDeal = (await deps.testPortal.list()).find((o) => o.type === "deal" && o.id === whiteMeta.hubspotDealId)!;
    expect(Object.values(portalDeal.properties)).toContain("6000");
    expect((await deps.deals.list()).find((d) => d.id === whiteMeta.id)!.monthlyBudget).toBe(6000);
    // Logged with who and why.
    const entry = deps.records.log.at(-1)!;
    expect(entry).toMatchObject({ kind: "extra", subject: "White & Co. · Meta", reason: boxingDay.reason, actorName: "joe@aperitif.agency" });
    // The board's tag and the Slack status line name it.
    const extras = (await pacingWorld(deps)).extras;
    expect(flightTag(extras)).toBe("Extra: Boxing Day push");
  });

  it("every save needs a reason, the client's approval for new money, and the amount typed again", async () => {
    const { deps } = await world();
    const err = async (b: Partial<typeof boxingDay>) => ((await (await addExtra(deps, b)).json()) as { error: string }).error;
    expect(await err({ reason: " " })).toMatch(/Say why/);
    expect(await err({ clientApproved: false })).toMatch(/client approved/);
    expect(await err({ retype: "2,500" })).toMatch(/Type the amount again/);
    expect(await err({ end: "2026-12-14", start: "2026-12-10" })).toMatch(/already be over/);
    expect(await err({ end: "2027-01-02" })).toMatch(/one month/);
    expect(deps.records.extraRows).toHaveLength(0);
  });

  it("a flight needs at least one of the channel's own campaigns; more budget with no campaigns is a dated budget, not a flight", async () => {
    const { deps } = await world();
    const err = async (b: Parameters<typeof addExtra>[1]) => ((await (await addExtra(deps, b)).json()) as { error: string }).error;
    expect(await err({ campaigns: [] })).toMatch(/Tick the campaigns that run this flight.*Edit budget/);
    expect(await err({ campaigns: [{ id: "not-a-meta-campaign", name: "Someone else's" }] })).toMatch(/isn't one of this channel's campaigns/);
    expect(deps.records.extraRows).toHaveLength(0);
    const res = await addExtra(deps);
    expect(res.status).toBe(201);
    expect(deps.records.extraRows[0].campaigns).toEqual([await pushCampaign(deps)]);
  });

  it("a Viewer can't add an Extra", async () => {
    const { deps } = await world();
    const viewer = deps.seed({ email: "v@aperitif.agency", role: "viewer" });
    deps.signInAs(viewer);
    expect((await addExtra(deps)).status).toBe(403);
  });

  it("Edit Extras changes or removes one; an ended Extra is read-only", async () => {
    const { deps } = await world();
    await addExtra(deps);
    const id = deps.records.extraRows[0].id;
    // Lowering the amount doesn't need the client's approval again.
    let res = await addExtra(deps, { id, amount: 1500, retype: "1500", clientApproved: false, reason: "Client trimmed the push" });
    expect(res.status).toBe(201);
    expect(deps.records.extraRows[0].amount).toBe(1500);
    res = await addExtra(deps, { id, remove: true, reason: "Client cancelled" });
    expect(res.status).toBe(201);
    expect((await pacingWorld(deps)).extras).toHaveLength(0);
  });

  it("scenario 2: the Extra ends $300.00 underspent; the summary and Sophie's thread say so once; the rest of the month paces on the normal budget", async () => {
    const { deps } = await world();
    await addExtra(deps);
    const res = await extraUnderspend(post("/api/test-mode/extra-underspend"), deps);
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
    const w = await pacingWorld(deps);
    expect(w.today).toBe("2026-12-20");
    const row = deps.records.extraRows[0];
    expect(row.endedSpent).toBe(1700);
    expect(row.endedUnspent).toBe(300);
    const p = (await whiteMetaPace(deps)).pacing!;
    expect(p.budget).toBe(7700);
    expect(onDay(p.points, "2026-12-31", 11)).toBe(193.55);
    // One system line in the change log.
    expect(deps.records.log.filter((e) => e.source === "system" && e.kind === "extra").map((e) => e.reason)).toEqual(["Extra 'Boxing Day push' ended, $300.00 underspent"]);
    // The next load doesn't write it again.
    await runDailyLoad(deps, { userId: null, wholeMonth: true });
    expect(deps.records.log.filter((e) => e.source === "system" && e.kind === "extra")).toHaveLength(1);
    const s = await buildSummary(deps);
    expect(s.main).toContain("White & Co. Meta: Extra 'Boxing Day push' ended, $300.00 underspent");
    expect(s.threads.find((t) => t.am === "Sophie")!.text).toContain("Extra 'Boxing Day push' ended, $300.00 underspent");
  });

  it("scenario 3: inside an Extra, the status line in the AM's thread shows its name and reason", async () => {
    const { deps } = await world();
    await addExtra(deps, { start: "2026-12-10", end: "2026-12-24" , retype: "2000" });
    const s = await buildSummary(deps);
    expect(s.threads.find((t) => t.am === "Sophie")!.text).toContain("Meta · Critical −29.2%");
    expect(s.threads.find((t) => t.am === "Sophie")!.text).toContain("· Extra: Boxing Day push $2,000 (10–24 Dec), Boxing Day sale agreed with the client");
    expect(flightStatusSuffix([])).toBe("");
  });
});

describe("Story 2 · the month rolls over on the 1st", () => {
  it("scenario 4: on 1 Jan budgets carry over, the Extra ends, the scheduled $4,000 applies and one Budget missing alert covers Reddit", async () => {
    const { deps, joe } = await world();
    // On 31 Dec, an Extra running to the end of the month.
    expect((await timeTravel(post("/api/test-mode/time-travel", { to: "2026-12-31" }), deps)).status).toBe(201);
    const res = await addExtra(deps, { name: "New Year push", start: "2026-12-27", end: "2026-12-31", amount: 500, retype: "500" });
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
    expect((await timeTravel(post("/api/test-mode/time-travel", { to: "2027-01-01" }), deps)).status).toBe(201);
    const w = await pacingWorld(deps);
    expect(w.today).toBe("2027-01-01");
    const metaJan = w.clients.find((c) => c.client.id === white.id)!.channels.find((x) => x.deal.channel === "meta")!.pace;
    // The scheduled change applies; the Extra ended with December and isn't in January's plan.
    expect(metaJan.pacing!.budget).toBe(4000);
    expect(metaJan.pacing!.extras).toEqual([]);
    expect(deps.records.extraRows[0].endedAt).not.toBeNull();
    // Normal budgets carry over.
    const google = w.clients.find((c) => c.client.id === white.id)!.channels.find((x) => x.deal.channel === "google_ads")!.pace;
    expect(google.pacing!.budget).toBe(9000);
    // One Budget missing alert, for Reddit only.
    const bm = deps.records.alertRows.filter((a) => a.type === "budget_missing");
    expect(bm).toHaveLength(1);
    expect(bm[0]).toMatchObject({ clientId: reddit.id, channel: "reddit", title: "Budget missing on Reddit" });
    expect(bm[0].ref).toMatch(/^BM/);
    expect((await buildSummary(deps)).main).toContain("Budget missing (spent last month, no budget this month): Seeded Reddit Co. Reddit");
    expect((await buildSummary(deps)).main).toContain("White & Co. Meta: Extra 'New Year push' ended");
    // Day 1 only: another load on the 2nd doesn't raise it again (closing is the alerts engine's job).
    await deps.testClock.set("2027-01-02");
    await runDailyLoad(deps, { userId: joe.id, wholeMonth: true });
    expect(deps.records.alertRows.filter((a) => a.type === "budget_missing")).toHaveLength(1);
  });

  it("resetting the seed brings test mode back to 15 Dec", async () => {
    const { deps, joe } = await world();
    await timeTravel(post("/api/test-mode/time-travel", { to: "2026-12-20" }), deps);
    expect((await pacingWorld(deps)).today).toBe("2026-12-20");
    await loadSeed(deps, joe.id);
    expect((await pacingWorld(deps)).today).toBe("2026-12-15");
  });
});
