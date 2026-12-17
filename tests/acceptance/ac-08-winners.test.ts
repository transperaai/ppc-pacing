// Ticket #18 · F-19 · AC-08: winners follow the peer rules. Only qualifying winners are flagged:
// campaigns vs the client's channel average excluding brand, ad sets vs their campaign, ads vs
// their ad set; brand never flagged; Performance Max only at campaign level; a thin peer group
// gives no winner. Then the three done scenarios on the seeded data (seed, morning load, scan).
import { describe, expect, it } from "vitest";
import { DEFAULT_WINNER_RULES, addUpEntities, scanChannel, scanWindow, type EntityTotals, type WinnerRules } from "@/lib/winners";
import { SEED } from "@/lib/test-mode/seed";
import { saveSetting } from "@/server/settings/handlers";
import { buildSummary, loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { winnerLine, winnersScan } from "@/server/winners";
import { memoryDeps } from "../support/memory-deps";

const base: EntityTotals = {
  accountId: "acc",
  level: "campaign",
  entityId: "c",
  campaignId: "c",
  campaignName: "c",
  campaignType: "SEARCH",
  campaignStatus: "ENABLED",
  adGroupId: null,
  adGroupName: null,
  adGroupStatus: null,
  adName: null,
  spend: 0,
  conversions: 0,
  value: 0,
  impressions: 1000,
  clicks: 100,
};
/** A campaign with its spend and conversions (CPA = spend ÷ conversions). */
const camp = (name: string, spend: number, conversions: number, o: Partial<EntityTotals> = {}): EntityTotals => ({ ...base, entityId: name, campaignId: name, campaignName: name, spend, conversions, ...o });
const set = (campaign: string, name: string, spend: number, conversions: number, o: Partial<EntityTotals> = {}): EntityTotals => ({
  ...base,
  level: "ad_group",
  entityId: `${campaign}/${name}`,
  campaignId: campaign,
  campaignName: campaign,
  adGroupId: `${campaign}/${name}`,
  adGroupName: name,
  adGroupStatus: "ENABLED",
  spend,
  conversions,
  ...o,
});
const ad = (campaign: string, adSet: string, name: string, spend: number, conversions: number): EntityTotals => ({
  ...set(campaign, adSet, spend, conversions),
  level: "ad",
  entityId: `${campaign}/${adSet}/${name}`,
  adName: name,
});
const names = (xs: { name: string }[]) => xs.map((x) => x.name);
const rules = (o: Partial<WinnerRules> = {}): WinnerRules => ({ ...DEFAULT_WINNER_RULES, ...o });

describe("AC-08 · the peer rules", () => {
  it("1 · a campaign more than 30% better than the channel's non-brand average, with 10 conversions, wins", () => {
    // Pooled: $3,000 over 40 conv = $75. A: $1,000 / 20 = $50, 33% better. B: $2,000 / 20 = $100.
    const s = scanChannel([camp("A", 1000, 20), camp("B", 2000, 20)], "cpa", rules());
    expect(names(s.winners)).toEqual(["A"]);
    expect(s.winners[0].peerValue).toBe(75);
    expect(s.winners[0].uplift).toBeCloseTo(1 / 3, 6);
    expect(s.winners[0].peer).toEqual({ kind: "channel", count: 2 });
  });

  it("2 · exactly 30% better isn't more than 30%: no winner", () => {
    // Pooled $100 (A $70 × 10 + B $130 × 10 = $2,000 / 20). A is exactly 30% better.
    const s = scanChannel([camp("A", 700, 10), camp("B", 1300, 10)], "cpa", rules());
    expect(s.winners).toEqual([]);
    expect(s.near).toEqual([]);
  });

  it("3 · brand is never flagged, is left out of the average, and its ad sets aren't compared", () => {
    const rows = [
      camp("Search - Brand", 400, 40), // $10 CPA: far better than anything
      camp("Generic", 1000, 20),
      camp("Other", 1000, 10),
      set("Search - Brand", "Core", 300, 30),
      set("Search - Brand", "Long tail", 100, 1),
    ];
    const s = scanChannel(rows, "cpa", rules());
    expect(s.brand).toEqual(["Search - Brand"]);
    // Average without brand: $2,000 / 30 = $66.67; Generic $50 is 25% better: not a winner either.
    expect(names([...s.winners, ...s.near])).toEqual([]);
    // With brand in the list of keywords removed, the brand campaign would win.
    expect(names(scanChannel(rows, "cpa", rules({ brandKeywords: ["Branded"] })).winners)).toContain("Search - Brand");
  });

  it("4 · brand keywords match any case, anywhere in the name, from an editable list", () => {
    const rows = [camp("BRAND - AU", 300, 30), camp("Acme Trademark", 300, 30), camp("Generic", 3000, 30), camp("Other", 3000, 30)];
    expect(scanChannel(rows, "cpa", rules({ brandKeywords: ["brand", "Trademark"] })).brand).toEqual(["BRAND - AU", "Acme Trademark"]);
  });

  it("5 · an ad set 50% better with 3 conversions and under $500 isn't a winner: it's an almost winner", () => {
    const rows = [camp("C", 2000, 40), camp("D", 2000, 40), set("C", "Thin", 150, 3), set("C", "Peer", 1850, 18.5)];
    const s = scanChannel(rows, "cpa", rules());
    expect(s.winners).toEqual([]);
    expect(names(s.near)).toEqual(["Thin"]);
    expect(s.near[0].peer).toEqual({ kind: "siblings", count: 1, parent: "C" });
    expect(s.near[0].path).toEqual(["C"]);
  });

  it("6 · $500 spend is enough volume on its own (10 conversions or $500)", () => {
    const rows = [camp("C", 2000, 40), set("C", "Big", 600, 9), set("C", "Peer", 2000, 15)];
    // Big: $66.67; peer: $133.33. 50% better, 9 conversions but $600 spend.
    expect(names(scanChannel(rows, "cpa", rules()).winners)).toEqual(["Big"]);
  });

  it("7 · a thin peer group gives no winner, never a false one", () => {
    // The other ad set has 2 conversions and $300: too little to compare with.
    const rows = [camp("C", 2000, 40), set("C", "Good", 1000, 40), set("C", "Thin peer", 300, 2)];
    const s = scanChannel(rows, "cpa", rules());
    expect([...s.winners, ...s.near]).toEqual([]);
  });

  it("8 · ads are compared with the other ads in their ad set, needing 5 conversions or $250", () => {
    const rows = [
      camp("C", 1000, 20),
      set("C", "S", 1000, 20),
      ad("C", "S", "Video", 200, 6), // $33.33
      ad("C", "S", "Static", 400, 6), // $66.67, the only peer: 6 conv
      set("C", "T", 1000, 20),
      ad("C", "T", "Carousel", 100, 4), // $25 vs $75: 4 conv, $100: almost
      ad("C", "T", "Story", 600, 8),
    ];
    const s = scanChannel(rows, "cpa", rules());
    expect(names(s.winners)).toEqual(["Video"]);
    expect(s.winners[0].path).toEqual(["C", "S"]);
    expect(s.winners[0].min).toEqual({ conversions: 5, spend: 250 });
    expect(names(s.near)).toEqual(["Carousel"]);
  });

  it("9 · Performance Max can win as a campaign, but its parts are never compared", () => {
    const rows = [
      camp("PMax - Shopping", 1000, 40, { campaignType: "PERFORMANCE_MAX" }),
      camp("Search", 3000, 40),
      set("PMax - Shopping", "Asset group A", 500, 30, { campaignType: "PERFORMANCE_MAX" }),
      set("PMax - Shopping", "Asset group B", 500, 5, { campaignType: "PERFORMANCE_MAX" }),
    ];
    const s = scanChannel(rows, "cpa", rules());
    expect(names(s.winners)).toEqual(["PMax - Shopping"]);
    expect(s.winners.every((w) => w.level === "campaign")).toBe(true);
    expect(s.near).toEqual([]);
  });

  it("10 · ROAS: higher is better", () => {
    const rows = [camp("A", 1000, 20, { value: 4000 }), camp("B", 1000, 20, { value: 1000 })];
    const s = scanChannel(rows, "roas", rules());
    // A 4.0× vs pooled 2.5×: +60%.
    expect(names(s.winners)).toEqual(["A"]);
    expect(s.winners[0].uplift).toBeCloseTo(0.6, 6);
  });

  it("11 · paused campaigns and ad sets are left out; no main KPI (or a total) means no scan", () => {
    const rows = [camp("A", 1000, 20), camp("B", 2000, 20), camp("Paused", 100, 50, { campaignStatus: "PAUSED" })];
    expect(names(scanChannel(rows, "cpa", rules()).winners)).toEqual(["A"]);
    expect(scanChannel(rows, null, rules()).winners).toEqual([]);
    expect(scanChannel(rows, "conv", rules()).winners).toEqual([]);
  });

  it("12 · the scan's week: Monday back 14 days, the same all week", () => {
    expect(scanWindow("2026-12-14")).toEqual({ scanDate: "2026-12-14", from: "2026-11-30", to: "2026-12-13" });
    expect(scanWindow("2026-12-15")).toEqual({ scanDate: "2026-12-14", from: "2026-11-30", to: "2026-12-13" });
    expect(scanWindow("2026-12-20").scanDate).toBe("2026-12-14");
    expect(scanWindow("2026-12-21").scanDate).toBe("2026-12-21");
  });

  it("13 · daily rows add up per entity, names from the newest day; a missing conversion value stays missing", () => {
    const row = { dealId: "d", clientId: "c", channel: "linkedin", accountId: "a", level: "campaign" as const, entityId: "1", campaignId: "1", campaignType: null, campaignStatus: "ACTIVE", adGroupId: null, adGroupName: null, adGroupStatus: null, adName: null, impressions: 10, clicks: 1 };
    const out = addUpEntities([
      { ...row, date: "2026-12-01", campaignName: "Old", spend: 10.1, conversions: 1, conversionValue: null },
      { ...row, date: "2026-12-02", campaignName: "New", spend: 20.2, conversions: 2.5, conversionValue: null },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ campaignName: "New", spend: 30.3, conversions: 3.5, value: null, impressions: 20, clicks: 2 });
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
const idOf = (name: string) => SEED.find((c) => c.name === name)!.id;

describe("AC-08 · the done scenarios on the seeded data", () => {
  it("scenario 1: Bargain Car Rentals' Airport Locations is 40% better on CPA with 25 conversions: on Winners, badge-ready, and in Wendlley's Monday thread", async () => {
    const { deps } = await world();
    const scan = await winnersScan(deps);
    expect(scan).toMatchObject({ scanDate: "2026-12-14", from: "2026-11-30", to: "2026-12-13" });
    const w = scan.winners.find((x) => x.clientId === idOf("Bargain Car Rentals") && x.name === "Search - Airport Locations")!;
    expect(w).toBeDefined();
    expect(w).toMatchObject({ level: "campaign", kpi: "cpa", channel: "google_ads", am: "Wendlley", peer: { kind: "channel", count: 2 } });
    expect(Math.round(w.uplift * 100)).toBe(40);
    expect(Math.round(w.conversions)).toBe(25);
    expect(winnerLine(w)).toMatch(/^• Bargain Car Rentals · Google Ads · Campaign "Search - Airport Locations": CPA \$85\.\d\d, \+40% vs \$142\.\d\d, Google Ads average \(2 non-brand campaigns\) · 25 conv$/);

    // Monday's summary: Wendlley's thread ends with the winners; Tuesday's has none.
    const monday = await buildSummary(deps, "2026-12-14");
    const thread = monday.threads.find((t) => t.am === "Wendlley")!.text;
    expect(thread).toContain("★ Winners this week (14 Dec scan, 30 Nov to 13 Dec)");
    expect(thread).toContain('Campaign "Search - Airport Locations": CPA');
    const tuesday = await buildSummary(deps, "2026-12-15");
    expect(tuesday.threads.find((t) => t.am === "Wendlley")!.text).not.toContain("Winners");
    // Shrishti's thread lists only Shrishti's clients' winners.
    const shrishti = monday.threads.find((t) => t.am === "Shrishti")!.text;
    expect(shrishti).not.toContain("Bargain Car Rentals ·");
  });

  it("scenario 2: brand 60% better and an ad group 50% better on 3 conversions are never flagged; the thin one is an almost winner", async () => {
    const { deps } = await world();
    const scan = await winnersScan(deps);
    const all = [...scan.winners, ...scan.near];
    expect(all.some((w) => /brand/i.test(w.name) || w.path.some((p) => /brand/i.test(p)))).toBe(false);
    const muji = idOf("MUJI");
    expect(scan.winners.some((w) => w.clientId === muji && w.name === "Homeware - Core terms")).toBe(false);
    const near = scan.near.find((w) => w.clientId === muji && w.name === "Homeware - Core terms")!;
    expect(near).toMatchObject({ level: "ad_group", kpi: "roas", path: ["Shopping - Homeware"], peer: { kind: "siblings", count: 1, parent: "Shopping - Homeware" } });
    expect(Math.round(near.uplift * 100)).toBe(50);
    expect(near.conversions).toBe(3);
    expect(near.spend).toBeLessThan(500);
  });

  it("scenario 3: White & Co.'s Performance Max wins as a campaign; none of its parts are compared", async () => {
    const { deps } = await world();
    const scan = await winnersScan(deps);
    const white = idOf("White & Co.");
    const pmax = scan.winners.find((w) => w.clientId === white && w.name === "PMax - Fine Jewellery")!;
    expect(pmax).toMatchObject({ level: "campaign", kpi: "roas" });
    expect(pmax.uplift).toBeGreaterThan(0.3);
    expect([...scan.winners, ...scan.near].filter((w) => w.path[0] === "PMax - Fine Jewellery")).toEqual([]);
  });

  it("every flagged winner meets the rules (AC-08: only qualifying winners)", async () => {
    const { deps } = await world();
    const scan = await winnersScan(deps);
    expect(scan.winners.length).toBeGreaterThan(3);
    for (const w of scan.winners) {
      expect(w.uplift).toBeGreaterThan(0.3);
      expect(w.conversions >= w.min.conversions || w.spend >= w.min.spend).toBe(true);
      expect(w.path.some((p) => /brand/i.test(p)) || /brand/i.test(w.name)).toBe(false);
    }
    for (const w of scan.near) expect(w.conversions < w.min.conversions && w.spend < w.min.spend).toBe(true);
    // Channels with no main KPI (e.g. Bargain Car Rentals' TikTok, easyaml.com) aren't scanned.
    expect(scan.notScanned.some((n) => n.clientName === "Bargain Car Rentals" && n.channel === "tiktok" && n.why === "no_main_kpi")).toBe(true);
  });

  it("the rules are settings: uplift per client channel, brand words per client", async () => {
    const { deps } = await world();
    const bcr = idOf("Bargain Car Rentals");
    const save = async (key: string, target: object, value: unknown) => {
      const res = await saveSetting(new Request("http://test/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, target, value, reason: "Test" }) }), deps);
      expect(res.status, JSON.stringify(await res.clone().json())).toBeLessThan(300);
    };
    await save("winners.uplift", { scope: "client_channel", clientId: bcr, channel: "google_ads" }, 45);
    let scan = await winnersScan(deps);
    expect(scan.winners.some((w) => w.clientId === bcr && w.name === "Search - Airport Locations")).toBe(false);
    await save("winners.uplift", { scope: "client_channel", clientId: bcr, channel: "google_ads" }, 30);
    // "Airport" as a brand word leaves that campaign out for this client only.
    await save("winners.brandKeywords", { scope: "client", clientId: bcr }, ["Brand", "Airport"]);
    scan = await winnersScan(deps);
    expect(scan.winners.some((w) => w.clientId === bcr && w.path.concat(w.name).some((n) => n.includes("Airport")))).toBe(false);
  });
});
