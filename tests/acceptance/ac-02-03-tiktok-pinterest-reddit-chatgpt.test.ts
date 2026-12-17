// Ticket #7 · F-14, F-20 · AC-02, AC-03, AC-09: TikTok, Pinterest, Reddit and ChatGPT ads in the Windsor daily load.
// AC-02: loaded figures match Windsor within 1% or $1 on each channel (Pinterest and Reddit on seeded data);
//        status and current budget match (Reddit's micros converted; lifetime budgets kept as lifetime).
// AC-03: every check from ticket #5 applies per channel, and one channel failing leaves the others loading.
// AC-09 (fallback case): ChatGPT ads with no budget set paces on HubSpot's budget and shows no suggestion.
import { noDataAlerts } from "../support/no-data-alerts";
import { describe, expect, it } from "vitest";
import { fakeWindsorResponse, TIKTOK_LIFETIME_SCENARIO, type ConnectorRow } from "@/lib/test-mode/fake-windsor";
import { SEED } from "@/lib/test-mode/seed";
import { CHANNEL_FIELDS, LEVEL_NAMES, PROFILED_CHANNELS, WINDSOR_CONNECTORS, type LoadLevel } from "@/lib/windsor";
import {
  budgetBasis,
  channelDailyBudget,
  checkResponse,
  hubspotPacingLine,
  matchesWithin,
  perDayEquivalent,
  suggestionsAvailable,
  toCommonRow,
  toMetricRows,
} from "@/lib/windsor-load";
import { loadSeed } from "@/server/test-mode/handlers";
import { LOADED_CHANNELS, runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

type NewChannel = "tiktok" | "pinterest" | "reddit" | "chatgpt";
const NEW_CHANNELS: NewChannel[] = ["tiktok", "pinterest", "reddit", "chatgpt"];

const client = (name: string) => SEED.find((c) => c.name === name)!;
const deal = (name: string, channel: string) => client(name).deals.find((d) => d.channel === channel)!;
const account = (name: string, channel: string) => deal(name, channel).windsor!.accountId;
const accountsOn = (channel: string) => SEED.flatMap((c) => c.deals.filter((d) => d.channel === channel).map((d) => d.windsor!.accountId));

async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  return { deps, joe };
}
type World = Awaited<ReturnType<typeof world>>["deps"];

const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const stored = (deps: World) => [...deps.records.metricRows.values()];
// Month to date (from 1 Dec): the first load also reads the earlier weeks at campaign level for KPI baselines (ticket #17).
const campaignSpend = (deps: World, accountId: string, date?: string) =>
  sum(stored(deps).filter((m) => m.accountId === accountId && m.level === "campaign" && (date ? m.date === date : m.date >= "2026-12-01")).map((m) => m.spend));
const windsorSays = (channel: NewChannel, accountId: string, from: string, to: string, level: LoadLevel = "campaign") =>
  fakeWindsorResponse(WINDSOR_CONNECTORS[channel], { dateFrom: from, dateTo: to, accounts: [accountId], fields: CHANNEL_FIELDS[channel][level] }).data as ConnectorRow[];

describe("All eight channels load", () => {
  it("the daily load reads every channel", () => {
    expect([...LOADED_CHANNELS].sort()).toEqual([...PROFILED_CHANNELS].sort());
    expect(LOADED_CHANNELS).toHaveLength(8);
  });
});

describe("AC-02 · scenario 1: TikTok, Pinterest and Reddit load", () => {
  it("MUJI's TikTok, Seeded Pinterest Co. and Seeded Reddit Co. each show yesterday's spend matching Windsor", async () => {
    const { deps } = await world();
    const { run, results } = await runDailyLoad(deps, { userId: null });
    expect(run.result).toBe("succeeded");
    for (const [name, channel] of [
      ["MUJI", "tiktok"],
      ["Seeded Pinterest Co.", "pinterest"],
      ["Seeded Reddit Co.", "reddit"],
    ] as const) {
      expect(results.find((r) => r.clientId === client(name).id && r.channel === channel)?.state).toBe("ok");
      const a = account(name, channel);
      const windsor = sum(windsorSays(channel, a, "2026-12-14", "2026-12-14").map((r) => Number(r.spend)));
      expect(windsor).toBeGreaterThan(0);
      expect(matchesWithin(campaignSpend(deps, a, "2026-12-14"), windsor)).toBe(true);
      expect(campaignSpend(deps, a)).toBe(deal(name, channel).windsor!.spendToDate);
    }
  });

  it("makes one call per level to tiktok, pinterest, reddit and openai_ads, never the `all` endpoint", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const calls = await deps.outboundLog.list({ service: "windsor" });
    expect(calls.map((c) => new URL(c.url).pathname)).not.toContain("/all");
    for (const channel of NEW_CHANNELS) {
      const own = calls.filter((c) => new URL(c.url).pathname === `/${WINDSOR_CONNECTORS[channel]}`);
      expect(own).toHaveLength(3);
      for (const c of own) expect(new URL(c.url).searchParams.get("select_accounts")!.split(",").sort()).toEqual(accountsOn(channel).sort());
    }
    expect(deps.network).toEqual([]);
  });

  for (const channel of NEW_CHANNELS) {
    it(`AC-02 samples on ${channel}: 20 account-days and campaigns and ad groups match, with status and budget`, async () => {
      const { deps } = await world();
      await runDailyLoad(deps, { userId: null });
      const accounts = accountsOn(channel);
      const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
      for (let i = 0; i < 20; i++) {
        const a = accounts[i % accounts.length];
        const d = days[(i * 3) % days.length];
        expect(matchesWithin(campaignSpend(deps, a, d), sum(windsorSays(channel, a, d, d).map((r) => Number(r.spend))))).toBe(true);
      }
      const sampled = stored(deps)
        .filter((m) => m.channel === channel && m.level !== "ad" && m.date === "2026-12-14")
        .slice(0, 20);
      expect(sampled.length).toBeGreaterThanOrEqual(accounts.length);
      for (const m of sampled) {
        const raw = windsorSays(channel, m.accountId, "2026-12-01", "2026-12-14", m.level);
        const w = raw.map((r) => toCommonRow(channel, r, m.level, 14)).find((r) => r.date === m.date && (m.level === "campaign" ? r.campaign_id === m.campaignId : r.ad_group_id === m.adGroupId))!;
        expect(matchesWithin(m.spend, w.spend)).toBe(true);
        expect(m.level === "campaign" ? m.campaignStatus : m.adGroupStatus).toBe(m.level === "campaign" ? w.campaign_status : w.ad_group_status);
        expect([m.dailyBudget, m.lifetimeBudget]).toEqual([w.daily_budget, w.lifetime_budget]);
      }
    });
  }

  it("Pinterest's ads are promoted Pins (pin promotions)", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const ads = stored(deps).filter((m) => m.channel === "pinterest" && m.level === "ad" && m.date === "2026-12-14");
    expect(ads.length).toBeGreaterThan(0);
    expect(ads.every((a) => a.adName?.startsWith("Promoted Pin"))).toBe(true);
    expect(LEVEL_NAMES.pinterest.ad).toBe("Promoted Pin");
    const raw = { date: "2026-12-14", account_id: "1", currency: "AUD", campaign_id: "c", campaign_name: "C", ad_group_id: "g", pin_promotion_id: "p1", pin_promotion_name: "Pin", spend: 3 };
    expect(toCommonRow("pinterest", raw, "ad", 1)).toMatchObject({ ad_id: "p1", ad_name: "Pin" });
  });

  it("Pinterest: daily or lifetime by the ad group's budget type; a CBO campaign's budget is its spend cap", () => {
    const base = { date: "2026-12-14", account_id: "1", currency: "AUD", campaign_id: "c", campaign_name: "C", ad_group_id: "g", spend: 1 };
    expect(toCommonRow("pinterest", { ...base, ad_group_budget: 40, ad_group_budget_type: "DAILY" }, "ad_group", 1)).toMatchObject({ daily_budget: 40, lifetime_budget: null });
    expect(toCommonRow("pinterest", { ...base, ad_group_budget: 900, ad_group_budget_type: "LIFETIME" }, "ad_group", 1)).toMatchObject({ daily_budget: null, lifetime_budget: 900 });
    expect(toCommonRow("pinterest", { ...base, ad_group_budget: 40, ad_group_budget_type: "CBO_ADGROUP" }, "ad_group", 1)).toMatchObject({ daily_budget: null, lifetime_budget: null });
    expect(toCommonRow("pinterest", { ...base, campaign_daily_spend_cap: 65 }, "campaign", 1)).toMatchObject({ daily_budget: 65 });
  });

  it("Reddit: a CBO campaign budget in micros converts to dollars to the cent; ad group budgets are already dollars", async () => {
    const base = { date: "2026-12-14", account_id: "t2_x", account_currency: "AUD", campaign_id: "c", campaign_name: "C", spend: 1 };
    const cbo = { ...base, campaign_is_campaign_budget_optimization: true, campaign_goal_type: "DAILY_SPEND", campaign_goal_value: 52_500_000 };
    expect(toCommonRow("reddit", cbo, "campaign", 1)).toMatchObject({ daily_budget: 52.5, lifetime_budget: null });
    expect(toCommonRow("reddit", { ...cbo, campaign_goal_type: "LIFETIME_SPEND", campaign_goal_value: 1_200_000_000 }, "campaign", 1)).toMatchObject({ daily_budget: null, lifetime_budget: 1200 });
    expect(toCommonRow("reddit", { ...base, ad_group_id: "g", ad_group_budget: 30, ad_group_goal_type: "DAILY_SPEND" }, "ad_group", 1)).toMatchObject({ daily_budget: 30 });
    // Without CBO the campaign carries no budget.
    expect(toCommonRow("reddit", { ...cbo, campaign_is_campaign_budget_optimization: false }, "campaign", 1)).toMatchObject({ daily_budget: null });
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const r = stored(deps).find((m) => m.channel === "reddit" && m.level === "campaign" && m.date === "2026-12-14")!;
    const raw = windsorSays("reddit", r.accountId, "2026-12-14", "2026-12-14")[0];
    expect(r.dailyBudget).toBe(Number(raw.campaign_goal_value) / 1_000_000);
  });

  it("TikTok Smart+ campaigns are kept at campaign level only", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const bcr = stored(deps).filter((m) => m.accountId === account("Bargain Car Rentals", "tiktok") && m.date === "2026-12-14");
    const smart = bcr.find((m) => m.level === "campaign" && m.campaignName === "Summer Awareness")!;
    expect(smart.campaignType).toBe("UPGRADED_SMART_PLUS");
    expect(bcr.filter((m) => m.level !== "campaign" && m.campaignId === smart.campaignId)).toEqual([]);
    // The other campaign keeps its ad groups, and the Smart+ spend still counts in the account total.
    expect(bcr.some((m) => m.level === "ad_group" && m.campaignName === "Spark Ads - UGC")).toBe(true);
    expect(campaignSpend(deps, account("Bargain Car Rentals", "tiktok"))).toBe(deal("Bargain Car Rentals", "tiktok").windsor!.spendToDate);
  });

  it("TikTok: campaign (CBO) or ad group budgets, daily, dynamic daily, lifetime or unlimited", () => {
    const base = { date: "2026-12-14", account_id: "1", currency: "AUD", campaign_id: "c", campaign: "C", ad_group_id: "g", spend: 1 };
    expect(toCommonRow("tiktok", { ...base, campaign_budget: 80, campaign_budget_mode: "BUDGET_MODE_DAY" }, "campaign", 1)).toMatchObject({ daily_budget: 80, lifetime_budget: null });
    expect(toCommonRow("tiktok", { ...base, campaign_budget: 80, campaign_budget_mode: "BUDGET_MODE_DYNAMIC_DAILY_BUDGET" }, "campaign", 1)).toMatchObject({ daily_budget: 80 });
    expect(toCommonRow("tiktok", { ...base, campaign_budget: 1500, campaign_budget_mode: "BUDGET_MODE_TOTAL" }, "campaign", 1)).toMatchObject({ daily_budget: null, lifetime_budget: 1500 });
    expect(toCommonRow("tiktok", { ...base, campaign_budget: 0, campaign_budget_mode: "BUDGET_MODE_INFINITE" }, "campaign", 1)).toMatchObject({ daily_budget: null, lifetime_budget: null });
    expect(toCommonRow("tiktok", { ...base, budget: 25, ad_group_budget_mode: "BUDGET_MODE_DAY" }, "ad_group", 1)).toMatchObject({ daily_budget: 25 });
  });
});

describe("AC-09 · scenario 2: ChatGPT paces even without a budget field", () => {
  it("easyaml.com's ChatGPT loads with no budget set, so it paces on HubSpot's $500 and suggestions are off", async () => {
    const { deps } = await world();
    const { results } = await runDailyLoad(deps, { userId: null });
    expect(results.find((r) => r.clientId === client("easyaml.com").id && r.channel === "chatgpt")?.state).toBe("ok");
    const rows = stored(deps).filter((m) => m.dealId === deal("easyaml.com", "chatgpt").id && m.date === "2026-12-14");
    expect(rows.length).toBeGreaterThan(0);
    expect(channelDailyBudget(rows)).toEqual({ daily: 0, lifetimeCount: 0 });
    expect(budgetBasis(rows)).toBe("hubspot_only");
    expect(suggestionsAvailable(rows)).toBe(false);
    const spent = campaignSpend(deps, account("easyaml.com", "chatgpt"));
    expect(spent).toBe(118.4);
    // $500 × 14/31 = $225.81 expected by 14 Dec.
    expect(hubspotPacingLine(500, spent, "2026-12-14")).toMatchObject({ budget: 500, spent: 118.4, expected: 225.81, daysElapsed: 14, daysInMonth: 31 });
  });

  it("a ChatGPT campaign with a spend limit set (Leaselab) counts it as the budget", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const rows = stored(deps).filter((m) => m.dealId === deal("Leaselab", "chatgpt").id && m.date === "2026-12-14");
    expect(rows.find((r) => r.level === "campaign")!.dailyBudget).toBeGreaterThan(0);
    expect(budgetBasis(rows)).toBe("platform");
  });

  it("Windsor sends no currency for ChatGPT ads, so it isn't required and doesn't stop the load", () => {
    const row = { date: "2026-12-14", account_id: "oa_1", campaign_id: "c", campaign: "C", spend: 2 };
    expect(checkResponse(200, { data: [row] }, "campaign", "chatgpt")).toMatchObject({ ok: true });
    expect(toCommonRow("chatgpt", { ...row, campaign_budget_daily: "", campaign_budget_lifetime: "" }, "campaign", 1)).toMatchObject({ currency: null, daily_budget: null, lifetime_budget: null });
  });
});

describe("AC-02 · scenario 3: a lifetime-budget TikTok campaign is read correctly", () => {
  it("MUJI's Christmas Gifting shows its $1,500 lifetime budget and $50.00 a day over 30 days", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const c = stored(deps).find((m) => m.accountId === TIKTOK_LIFETIME_SCENARIO.accountId && m.level === "campaign" && m.campaignName === "Christmas Gifting" && m.date === "2026-12-14")!;
    expect(c.lifetimeBudget).toBe(1500);
    expect(c.dailyBudget).toBeNull();
    expect([c.budgetStart, c.budgetEnd]).toEqual(["2026-12-01", "2026-12-30"]);
    expect(perDayEquivalent(c.lifetimeBudget, c.budgetStart, c.budgetEnd)).toBe(50);
    // Its ad groups report "unlimited" under the campaign budget, so the lifetime budget is counted once.
    const day = stored(deps).filter((m) => m.accountId === TIKTOK_LIFETIME_SCENARIO.accountId && m.date === "2026-12-14");
    expect(channelDailyBudget(day).lifetimeCount).toBe(1);
  });

  it("a per-day equivalent needs a known flight", () => {
    expect(perDayEquivalent(1500, null, "2026-12-30")).toBeNull();
    expect(perDayEquivalent(null, "2026-12-01", "2026-12-30")).toBeNull();
    expect(perDayEquivalent(1000, "2026-12-01", "2026-12-03")).toBe(333.33);
  });
});

describe("AC-03: every check from ticket #5 applies per channel", () => {
  for (const [variant, words] of [
    ["empty", "no rows"],
    ["connection_failed", "HTTP 503"],
    ["stale", "more than 30 hours old"],
    ["over_quota", "placeholder row of zeros"],
  ] as const) {
    for (const channel of NEW_CHANNELS) {
      it(`${variant} on ${channel} alone stops ${channel} only, keeping old figures out of date`, async () => {
        const { deps } = await world();
        await runDailyLoad(deps, { userId: null });
        const before = stored(deps).map(({ loadedAt: _, ...m }) => m);
        const { results } = await runDailyLoad(deps, { userId: null, fakeVariant: `only:${WINDSOR_CONNECTORS[channel]}:${variant}` });
        const own = results.filter((r) => r.channel === channel);
        expect(own.length).toBe(SEED.filter((c) => c.deals.some((d) => d.channel === channel)).length);
        expect(own.every((r) => r.state === "no_data" && r.reason!.includes(words))).toBe(true);
        expect(results.filter((r) => r.channel !== channel).every((r) => r.state === "ok")).toBe(true);
        expect(stored(deps).map(({ loadedAt: _, ...m }) => m).filter((m) => m.channel === channel)).toEqual(before.filter((m) => m.channel === channel));
        const alerts = await noDataAlerts(deps, { status: "open" });
        expect(alerts.every((a) => a.channel === channel)).toBe(true);
        expect(alerts).toHaveLength(own.length);
      });
    }
  }

  it("rows missing a channel's own required field fail the fields check", () => {
    const tiktok = { data: [{ date: "2026-12-14", account_id: "1", campaign_id: "1", campaign: "C", spend: 1 }] };
    expect(checkResponse(200, tiktok, "campaign", "tiktok")).toMatchObject({ ok: false, kind: "fields", reason: expect.stringContaining("currency") });
    const reddit = { data: [{ date: "2026-12-14", account_id: "t2", account_currency: "AUD", campaign_id: "1", spend: 1 }] };
    expect(checkResponse(200, reddit, "campaign", "reddit")).toMatchObject({ ok: false, kind: "fields", reason: expect.stringContaining("campaign_name") });
  });

  it("stored rows are keyed so a re-run overwrites, not doubles", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const first = NEW_CHANNELS.map((ch) => campaignSpend(deps, accountsOn(ch)[0]));
    await runDailyLoad(deps, { userId: null });
    expect(NEW_CHANNELS.map((ch) => campaignSpend(deps, accountsOn(ch)[0]))).toEqual(first);
    expect(toMetricRows([], { level: "campaign", dealId: "d", clientId: "c", channel: "tiktok", accountId: "a" })).toEqual([]);
  });
});
