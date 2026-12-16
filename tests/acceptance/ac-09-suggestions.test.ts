// Ticket #19 · F-20 · AC-09: budget suggestions are right to the cent.
// 10 cases: under- and over-pacing, campaign-level budget (CBO / Advantage+), ad set / ad group
// budgets, a shared budget, a lifetime budget, a channel with no budget field (ChatGPT ads
// fallback), a paused budget, a lifetime budget with no end date, and the rounding setting.
// Then the three done scenarios end to end on the seeded data (seed, morning load, pacing).
import { describe, expect, it } from "vitest";
import { budgetHolders, suggest, verdict, type SuggestInput, type SuggestRow } from "@/lib/suggestions";
import { SEED } from "@/lib/test-mode/seed";
import { TIKTOK_LIFETIME_SCENARIO } from "@/lib/test-mode/fake-windsor";
import { saveSetting } from "@/server/settings/handlers";
import { pacingWorld } from "@/server/pacing";
import { channelSuggestions } from "@/server/suggestions";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

const base: SuggestRow = {
  accountId: "acc",
  level: "campaign",
  entityId: "c1",
  campaignId: "c1",
  campaignName: "Campaign 1",
  campaignStatus: "ENABLED",
  adGroupName: null,
  adGroupStatus: null,
  dailyBudget: null,
  lifetimeBudget: null,
  sharedBudgetId: null,
  budgetStart: null,
  budgetEnd: null,
};
const camp = (id: string, o: Partial<SuggestRow> = {}): SuggestRow => ({ ...base, entityId: id, campaignId: id, campaignName: id, ...o });
const set = (campaignId: string, id: string, o: Partial<SuggestRow> = {}): SuggestRow => ({ ...base, level: "ad_group", entityId: id, campaignId, campaignName: campaignId, adGroupName: id, adGroupStatus: "ACTIVE", ...o });
const run = (rows: SuggestRow[], needed: number | null, o: Partial<SuggestInput> = {}) =>
  suggest({ rows, needed, through: "2026-12-14", roundTo: 5, spentSince: () => 0, ...o });
const byName = (s: ReturnType<typeof suggest>) => (s.available ? Object.fromEntries(Object.values(s.byKey).map((x) => [x.holder.name, x.suggested])) : {});

describe("AC-09 · 10 suggestion cases match to the cent", () => {
  const three = [camp("Brand", { dailyBudget: 200 }), camp("Airport", { dailyBudget: 150 }), camp("One way", { dailyBudget: 100 })];

  it("1 · underpacing: $529.41/day needed over $450/day of budgets is shared in proportion, to the nearest $5", () => {
    const s = run(three, 529.41);
    expect(s.available).toBe(true);
    if (!s.available) return;
    expect(s.currentTotal).toBe(450);
    expect(s.needed).toBe(529.41);
    expect(s.gap).toBe(79.41);
    // 200 × 529.41 ÷ 450 = 235.29 → 235; 150 → 176.47 → 175; 100 → 117.65 → 120.
    expect(byName(s)).toEqual({ Brand: 235, Airport: 175, "One way": 120 });
    expect(verdict(s)).toEqual({ kind: "too_low", by: 79.41 });
  });

  it("2 · overpacing: $300/day needed lowers each budget in proportion", () => {
    const s = run(three, 300);
    // 200 × 300 ÷ 450 = 133.33 → 135; 150 → 100; 100 → 66.67 → 65.
    expect(byName(s)).toEqual({ Brand: 135, Airport: 100, "One way": 65 });
    if (s.available) expect(verdict(s)).toEqual({ kind: "too_high", by: 150 });
  });

  it("3 · campaign-level budget (CBO / Advantage+): suggested on the campaign, not its ad sets", () => {
    const rows = [camp("Advantage+", { dailyBudget: 120 }), set("Advantage+", "Broad"), set("Advantage+", "Lookalike")];
    const s = run(rows, 96);
    expect(budgetHolders(rows).map((h) => [h.name, h.level])).toEqual([["Advantage+", "campaign"]]);
    expect(byName(s)).toEqual({ "Advantage+": 95 });
  });

  it("4 · ad set / ad group budgets: each ad set holds its own and gets its own suggestion", () => {
    const rows = [camp("Prospecting"), set("Prospecting", "Broad", { dailyBudget: 60 }), set("Prospecting", "Lookalike", { dailyBudget: 40 })];
    const s = run(rows, 130);
    expect(budgetHolders(rows).map((h) => h.level)).toEqual(["ad_group", "ad_group"]);
    // 60 × 130 ÷ 100 = 78 → 80; 40 × 1.3 = 52 → 50.
    expect(byName(s)).toEqual({ Broad: 80, Lookalike: 50 });
  });

  it("5 · a shared budget is one pool, counted once", () => {
    const rows = [camp("Brand", { dailyBudget: 40, sharedBudgetId: "pool" }), camp("Generic", { dailyBudget: 40, sharedBudgetId: "pool" }), camp("Own", { dailyBudget: 60 })];
    const s = run(rows, 75);
    expect(s.available && s.currentTotal).toBe(100);
    // Pool 40 × 75 ÷ 100 = 30; Own 60 × 0.75 = 45.
    expect(byName(s)).toEqual({ Brand: 30, Own: 45 });
    expect(budgetHolders(rows).find((h) => h.kind === "shared")?.name).toBe("Brand");
  });

  it("6 · a lifetime budget counts as what's left ÷ days left in its flight, and the rest is shared", () => {
    const rows = [
      camp("Christmas Gifting", { lifetimeBudget: 1500, budgetStart: "2026-12-01", budgetEnd: "2026-12-30" }),
      camp("Spark"),
      set("Spark", "Broad", { dailyBudget: 50 }),
      set("Spark", "Gifting", { dailyBudget: 30 }),
    ];
    // $700 spent on it to 14 Dec: $800 left over 15–30 Dec (16 days) = $50/day.
    const s = run(rows, 110.5, { spentSince: (h) => (h.name === "Christmas Gifting" ? 700 : 0) });
    expect(s.available).toBe(true);
    if (!s.available) return;
    const life = Object.values(s.byKey).find((x) => x.holder.kind === "lifetime")!;
    expect(life.lifetime).toEqual({ remaining: 800, daysLeft: 16 });
    expect(life.perDayNow).toBe(50);
    expect(s.lifetimeTotal).toBe(50);
    expect(s.currentTotal).toBe(130); // 50 + 30 + 50 lifetime: the prototype left lifetime out.
    // $60.50 left for the daily budgets: 50 × 60.5 ÷ 80 = 37.81 → 40; 30 → 22.69 → 25.
    expect(byName(s)).toEqual({ "Christmas Gifting": 50, Broad: 40, Gifting: 25 });
  });

  it("7 · no budget field (ChatGPT ads with no spend limit): no suggestion at all", () => {
    const s = run([camp("AML Questions - Test"), set("AML Questions - Test", "Compliance questions")], 22.92);
    expect(s).toMatchObject({ available: false, why: "no_budget_field" });
  });

  it("8 · a paused budget isn't counted or suggested", () => {
    const s = run([...three.slice(0, 2), camp("One way", { dailyBudget: 100, campaignStatus: "PAUSED" })], 437.5);
    expect(s.available && s.currentTotal).toBe(350);
    // 200 × 437.5 ÷ 350 = 250; 150 → 187.5 → 190 (half rounds up).
    expect(byName(s)).toEqual({ Brand: 250, Airport: 190 });
  });

  it("9 · a running lifetime budget with no end date holds suggestions back rather than guess", () => {
    const s = run([camp("Summer"), set("Summer", "Broad", { lifetimeBudget: 1240 }), camp("Retargeting", { dailyBudget: 50 })], 150);
    expect(s).toMatchObject({ available: false, why: "lifetime_no_end" });
    if (!s.available) expect(s.unknownFlights.map((h) => h.name)).toEqual(["Broad"]);
  });

  it("10 · the rounding setting, and two linked accounts with the same ids kept apart", () => {
    const rows = [camp("Brand", { dailyBudget: 200 }), camp("Brand", { accountId: "nz", dailyBudget: 100 })];
    const amounts = (roundTo: number) => {
      const s = run(rows, 529.41, { roundTo });
      return s.available ? Object.values(s.byKey).map((x) => x.suggested) : [];
    };
    expect(amounts(10)).toEqual([350, 180]); // 352.94 → 350; 176.47 → 180
    expect(amounts(1)).toEqual([353, 176]);
  });
});

async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  return { deps, joe };
}

async function forChannel(deps: Awaited<ReturnType<typeof world>>["deps"], name: string, ch: string) {
  const w = await pacingWorld(deps);
  const c = w.clients.find((x) => x.client.name === name)!;
  const dp = c.channels.find((x) => x.deal.channel === ch)!;
  const rows = (await deps.metrics.forClient(c.client.id, "2026-12-01")).filter((r) => r.dealId === dp.deal.id);
  return channelSuggestions(deps, { client: c.client, deal: dp.deal, pace: dp.pace, rows });
}

describe("AC-09 · the done scenarios on the seeded data", () => {
  it("scenario 1: Bargain Car Rentals Google: $450/day vs $529.41/day needed; $235, $175 and $120", async () => {
    const { deps } = await world();
    const { suggestions: s } = await forChannel(deps, "Bargain Car Rentals", "google_ads");
    expect(s.available).toBe(true);
    if (!s.available) return;
    expect(s.currentTotal).toBe(450);
    expect(s.needed).toBe(529.41); // ($15,000 − $6,000) ÷ 17 days
    expect(byName(s)).toEqual({ "Search - Brand": 235, "Search - Airport Locations": 175, "Search - One Way Hire": 120 });
  });

  it("scenario 2: MUJI TikTok's lifetime budget is in the active total as remaining ÷ days left", async () => {
    const { deps } = await world();
    const { suggestions: s } = await forChannel(deps, "MUJI", "tiktok");
    expect(s.available).toBe(true);
    if (!s.available) return;
    const life = Object.values(s.byKey).find((x) => x.holder.name === TIKTOK_LIFETIME_SCENARIO.campaign)!;
    expect(life.holder.kind).toBe("lifetime");
    expect(life.lifetime?.daysLeft).toBe(16); // 15 to 30 Dec
    const rows = (await deps.metrics.forClient(SEED.find((c) => c.name === "MUJI")!.id, "2026-12-01")).filter(
      (r) => r.level === "campaign" && r.campaignName === TIKTOK_LIFETIME_SCENARIO.campaign,
    );
    const spent = Math.round(rows.reduce((t, r) => t + r.spend * 100, 0)) / 100;
    expect(life.lifetime?.remaining).toBe(Math.round((1500 - spent) * 100) / 100);
    expect(life.perDayNow).toBe(Math.round(((1500 - spent) / 16) * 100) / 100);
    expect(s.currentTotal).toBe(Math.round((s.dailyTotal + s.lifetimeTotal) * 100) / 100);
    expect(s.lifetimeTotal).toBeGreaterThan(0);
  });

  it("scenario 3: easyaml.com ChatGPT has no spend limit: suggestions not available", async () => {
    const { deps } = await world();
    const { suggestions: s } = await forChannel(deps, "easyaml.com", "chatgpt");
    expect(s).toMatchObject({ available: false, why: "no_budget_field" });
  });

  it("the rounding setting is read per client channel", async () => {
    const { deps, joe } = await world();
    const c = SEED.find((x) => x.name === "Bargain Car Rentals")!;
    const req = new Request("http://test/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: "suggestions.roundTo", target: { scope: "client_channel", clientId: c.id, channel: "google_ads" }, value: 10, reason: "Test" }),
    });
    const res = await saveSetting(req, deps);
    expect(res.status, JSON.stringify(await res.clone().json())).toBeLessThan(300);
    void joe;
    const { suggestions: s, roundTo } = await forChannel(deps, "Bargain Car Rentals", "google_ads");
    expect(roundTo).toBe(10);
    expect(byName(s)).toEqual({ "Search - Brand": 240, "Search - Airport Locations": 180, "Search - One Way Hire": 120 });
  });
});
