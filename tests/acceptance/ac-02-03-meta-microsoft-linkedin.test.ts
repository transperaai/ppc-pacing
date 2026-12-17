// Ticket #6 · F-14 · AC-02, AC-03: Meta, Microsoft and LinkedIn in the Windsor daily load.
// AC-02: loaded figures match Windsor within 1% or $1 on each channel; status and current
//        budget match (Meta's cents converted to dollars, Microsoft's daily cap as is).
// AC-03: every check from ticket #5 applies per channel, and one channel failing leaves
//        the others loading.
import { noDataAlerts } from "../support/no-data-alerts";
import { describe, expect, it } from "vitest";
import { fakeWindsorResponse, META_CENTS_SCENARIO, type ConnectorRow } from "@/lib/test-mode/fake-windsor";
import { SEED } from "@/lib/test-mode/seed";
import { CHANNEL_FIELDS, LEVEL_NAMES, WINDSOR_CONNECTORS, type LoadLevel } from "@/lib/windsor";
import { channelDailyBudget, checkResponse, feedLabel, matchesWithin, toCommonRow } from "@/lib/windsor-load";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad, variantFor } from "@/server/windsor/daily-load";
import { runLoadNow } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

type NewChannel = "meta" | "microsoft" | "linkedin";
const NEW_CHANNELS: NewChannel[] = ["meta", "microsoft", "linkedin"];

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

const client = (name: string) => SEED.find((c) => c.name === name)!;
const account = (name: string, channel: string) => client(name).deals.find((d) => d.channel === channel)!.windsor!.accountId;
const EASYAML = client("easyaml.com");
const AUSSIE = client("Aussie Buckets");
const accountsOn = (channel: string) => SEED.flatMap((c) => c.deals.filter((d) => d.channel === channel).map((d) => d.windsor!.accountId));

/** Joe (Admin) in test mode with the seed loaded: every seeded account linked. Today is 15 Dec 2026. */
async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  return { deps, joe };
}

const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const stored = (deps: Awaited<ReturnType<typeof world>>["deps"]) => [...deps.records.metricRows.values()];
// Month to date (from 1 Dec): the first load also reads the earlier weeks at campaign level for KPI baselines (ticket #17).
const campaignSpend = (deps: Awaited<ReturnType<typeof world>>["deps"], accountId: string, date?: string) =>
  sum(stored(deps).filter((m) => m.accountId === accountId && m.level === "campaign" && (date ? m.date === date : m.date >= "2026-12-01")).map((m) => m.spend));

/** What Windsor itself reports, straight from the saved response, in the connector's own field names. */
const windsorSays = (channel: NewChannel, accountId: string, from: string, to: string, level: LoadLevel = "campaign") =>
  fakeWindsorResponse(WINDSOR_CONNECTORS[channel], { dateFrom: from, dateTo: to, accounts: [accountId], fields: CHANNEL_FIELDS[channel][level] }).data as ConnectorRow[];

describe("AC-02 · scenario 1: Meta, Microsoft and LinkedIn load like Google", () => {
  it("easyaml.com's four channels all load, and each channel's yesterday matches Windsor within 1% or $1", async () => {
    const { deps } = await world();
    const { run, results } = await runDailyLoad(deps, { userId: null });
    expect(run.result).toBe("succeeded");
    const easy = results.filter((r) => r.clientId === EASYAML.id);
    // Ticket #7 added easyaml.com's ChatGPT ads to the load, so all five channels load.
    expect(easy.map((r) => [r.channel, r.state]).sort()).toEqual([
      ["chatgpt", "ok"],
      ["google_ads", "ok"],
      ["linkedin", "ok"],
      ["meta", "ok"],
      ["microsoft", "ok"],
    ]);
    for (const channel of NEW_CHANNELS) {
      const a = account("easyaml.com", channel);
      const windsor = sum(windsorSays(channel, a, "2026-12-14", "2026-12-14").map((r) => Number(r.spend)));
      expect(windsor).toBeGreaterThan(0);
      expect(matchesWithin(campaignSpend(deps, a, "2026-12-14"), windsor)).toBe(true);
      // The whole month to 14 Dec is the seeded total, to the cent.
      expect(campaignSpend(deps, a)).toBe(client("easyaml.com").deals.find((d) => d.channel === channel)!.windsor!.spendToDate);
    }
  });

  it("makes one call per level to each connector (facebook, bing, linkedin), never the `all` endpoint", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const calls = await deps.outboundLog.list({ service: "windsor" });
    const paths = calls.map((c) => new URL(c.url).pathname);
    expect(paths).not.toContain("/all");
    for (const channel of NEW_CHANNELS) {
      const own = calls.filter((c) => new URL(c.url).pathname === `/${WINDSOR_CONNECTORS[channel]}`);
      expect(own).toHaveLength(3);
      for (const c of own) expect(new URL(c.url).searchParams.get("select_accounts")!.split(",").sort()).toEqual(accountsOn(channel).sort());
    }
    expect(deps.network).toEqual([]);
  });

  for (const channel of NEW_CHANNELS) {
    it(`AC-02 samples on ${channel}: 20 account-days and up to 20 campaigns and ${LEVEL_NAMES[channel].ad_group.toLowerCase()}s match, with status and budget`, async () => {
      const { deps } = await world();
      await runDailyLoad(deps, { userId: null });
      const accounts = accountsOn(channel);
      const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
      let accountDays = 0;
      for (let i = 0; accountDays < 20; i++) {
        const a = accounts[i % accounts.length];
        const d = days[(i * 3) % days.length];
        const windsor = sum(windsorSays(channel, a, d, d).map((r) => Number(r.spend)));
        expect(matchesWithin(campaignSpend(deps, a, d), windsor)).toBe(true);
        accountDays++;
      }

      const sampled = stored(deps)
        .filter((m) => m.channel === channel && m.level !== "ad" && m.date === "2026-12-14")
        .slice(0, 20);
      expect(sampled.length).toBeGreaterThanOrEqual(Math.min(20, accounts.length * 2));
      for (const m of sampled) {
        const raw = windsorSays(channel, m.accountId, "2026-12-01", "2026-12-14", m.level);
        const common = raw.map((r) => toCommonRow(channel, r, m.level, 14));
        const w = common.find((r) => r.date === m.date && (m.level === "campaign" ? r.campaign_id === m.campaignId : r.ad_group_id === m.adGroupId))!;
        expect(matchesWithin(m.spend, w.spend)).toBe(true);
        expect(m.level === "campaign" ? m.campaignStatus : m.adGroupStatus).toBe(m.level === "campaign" ? w.campaign_status : w.ad_group_status);
        expect([m.dailyBudget, m.lifetimeBudget]).toEqual([w.daily_budget, w.lifetime_budget]);
      }
    });
  }
});

describe("AC-02 · scenario 2: LinkedIn speaks LinkedIn", () => {
  it("Windsor's campaign group is the Campaign and Windsor's campaign is the Ad set", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const li = stored(deps).filter((m) => m.channel === "linkedin" && m.clientId === EASYAML.id && m.date === "2026-12-14");
    const campaigns = li.filter((m) => m.level === "campaign");
    expect(campaigns.map((c) => c.campaignName)).toEqual(["AML Compliance"]);
    const adSets = li.filter((m) => m.level === "ad_group");
    expect(adSets.map((a) => a.adGroupName).sort()).toEqual(["Compliance Officers - Lead Gen", "Retargeting - Site Visitors"]);
    expect(adSets.every((a) => a.campaignId === campaigns[0].campaignId)).toBe(true);
    // Ad sets add up to their Campaign; ads (creatives) add up to their ad set.
    expect(sum(adSets.map((a) => a.spend))).toBe(campaigns[0].spend);
    for (const a of adSets) expect(sum(li.filter((m) => m.level === "ad" && m.adGroupId === a.adGroupId).map((m) => m.spend))).toBe(a.spend);
    expect(LEVEL_NAMES.linkedin).toEqual({ campaign: "Campaign", ad_group: "Ad set", ad: "Ad" });
    // Frequency is read; LinkedIn has no conversion value in Windsor, so it's empty rather than $0.
    expect(adSets.every((a) => a.frequency !== null && a.frequency > 0)).toBe(true);
    expect(campaigns[0].conversionValue).toBeNull();
  });

  it("a raw LinkedIn row maps its API names to LinkedIn's own", () => {
    const row = {
      date: "2026-12-14",
      account_id: "1",
      currency: "AUD",
      campaign_group_id: "g1",
      campaign_group_name: "AML Compliance",
      campaign_group_status: "ACTIVE",
      campaign_group_total_budget: 3000,
      campaign_id: "c1",
      campaign: "Compliance Officers - Lead Gen",
      campaign_status: "PAUSED",
      campaign_daily_budget_amount: "45.5",
      creative_id: "cr1",
      creative_name: "Document ad - Guide",
      spend: 12.34,
      average_frequency: 1.42,
    };
    expect(toCommonRow("linkedin", row, "ad", 1)).toMatchObject({
      campaign_id: "g1",
      campaign: "AML Compliance",
      ad_group_id: "c1",
      ad_group_name: "Compliance Officers - Lead Gen",
      ad_group_status: "PAUSED",
      ad_id: "cr1",
      ad_name: "Document ad - Guide",
      daily_budget: 45.5,
      frequency: 1.42,
    });
    expect(toCommonRow("linkedin", row, "campaign", 1)).toMatchObject({ ad_group_id: null, lifetime_budget: 3000, daily_budget: null });
  });
});

describe("AC-02 · scenario 3: Meta budgets in cents are right to the cent", () => {
  it("easyaml.com's ad set budget of 15000 (cents) is stored as $150.00 a day", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const adSet = stored(deps).find((m) => m.channel === "meta" && m.level === "ad_group" && m.adGroupName === META_CENTS_SCENARIO.adSet && m.date === "2026-12-14")!;
    expect(adSet.campaignName).toBe(META_CENTS_SCENARIO.campaign);
    expect(adSet.dailyBudget).toBe(150);
    // The campaign has no budget of its own (budgets on each ad set).
    const campaign = stored(deps).find((m) => m.channel === "meta" && m.level === "campaign" && m.campaignId === adSet.campaignId && m.date === "2026-12-14")!;
    expect([campaign.dailyBudget, campaign.lifetimeBudget]).toEqual([null, null]);
  });

  it("converts cents exactly, at campaign (Advantage) or ad set level, daily or lifetime", () => {
    const base = { date: "2026-12-14", account_id: "act_1", account_currency: "AUD", campaign_id: "1", campaign: "C", spend: 1 };
    expect(toCommonRow("meta", { ...base, campaign_daily_budget: 1999 }, "campaign", 3).daily_budget).toBe(19.99);
    expect(toCommonRow("meta", { ...base, campaign_daily_budget: "15001" }, "campaign", 3).daily_budget).toBe(150.01);
    expect(toCommonRow("meta", { ...base, adset_id: "2", adset_daily_budget: 15000, campaign_daily_budget: 0 }, "ad_group", 3).daily_budget).toBe(150);
    expect(toCommonRow("meta", { ...base, adset_id: "2", adset_lifetime_budget: 465000 }, "ad_group", 3)).toMatchObject({ daily_budget: null, lifetime_budget: 4650 });
    // Windsor documents the campaign lifetime budget in dollars, not cents.
    expect(toCommonRow("meta", { ...base, campaign_lifetime_budget: 3100 }, "campaign", 3).lifetime_budget).toBe(3100);
    // 0 means "no budget at this level", not a $0 budget.
    expect(toCommonRow("meta", { ...base, campaign_daily_budget: 0 }, "campaign", 3).daily_budget).toBeNull();
    // Frequency is read; conversions are purchases plus leads.
    expect(toCommonRow("meta", { ...base, frequency: 1.83, actions_omni_purchase: 2, actions_lead: 3, action_values_omni_purchase: 99.5 }, "campaign", 1)).toMatchObject({
      frequency: 1.83,
      conversions: 5,
      conversion_value: 99.5,
    });
  });

  it("Advantage campaign budgets sit on the campaign, and lifetime ad set budgets stay lifetime", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const onDay = stored(deps).filter((m) => m.channel === "meta" && m.date === "2026-12-14");
    const advantage = onDay.find((m) => m.level === "campaign" && m.campaignName === "Prospecting - Advantage+")!;
    expect(advantage.dailyBudget).toBeGreaterThan(0);
    expect(onDay.filter((m) => m.level === "ad_group" && m.campaignId === advantage.campaignId).every((a) => a.dailyBudget === null)).toBe(true);
    const lifetime = onDay.filter((m) => m.level === "ad_group" && m.campaignName === "Summer Road Trips - Prospecting");
    expect(lifetime.length).toBe(2);
    expect(lifetime.every((a) => a.dailyBudget === null && a.lifetimeBudget! > 0)).toBe(true);
  });
});

describe("Microsoft: daily budgets, shared budgets as one pool, impression share lost to budget", () => {
  it("Aussie Buckets' two campaigns on one shared $40 budget count once", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const rows = stored(deps).filter((m) => m.channel === "microsoft" && m.clientId === AUSSIE.id && m.date === "2026-12-14");
    const campaigns = rows.filter((m) => m.level === "campaign");
    expect(campaigns).toHaveLength(2);
    expect(new Set(campaigns.map((c) => c.sharedBudgetId)).size).toBe(1);
    expect(campaigns.every((c) => c.dailyBudget === 40)).toBe(true);
    expect(channelDailyBudget(rows)).toEqual({ daily: 40, lifetimeCount: 0 });
    // Lost to budget arrives as a percentage and is stored as a share, like Google's.
    for (const c of campaigns) expect(c.budgetLostImpressionShare).toBeGreaterThanOrEqual(0);
    for (const c of campaigns) expect(c.budgetLostImpressionShare).toBeLessThanOrEqual(0.3);
    expect(toCommonRow("microsoft", { date: "d", account_id: "1", campaign_id: "1", impression_lost_to_budget_percent: 12.5 }, "campaign", 1).budget_lost_impression_share).toBe(0.125);
  });

  it("budget_amount is already a daily cap, so it isn't divided by the days loaded", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const leaselab = stored(deps).find((m) => m.channel === "microsoft" && m.accountId === account("Leaselab", "microsoft") && m.level === "campaign" && m.date === "2026-12-14")!;
    const w = windsorSays("microsoft", leaselab.accountId, "2026-12-01", "2026-12-14").find((r) => r.date === "2026-12-14")!;
    expect(leaselab.dailyBudget).toBe(Number(w.budget_amount));
    expect(leaselab.sharedBudgetId).toBeNull();
  });
});

describe("AC-03 · scenario 4: a failure on one channel leaves the others running", () => {
  it("Windsor sends nothing for easyaml.com's Meta account: Meta raises No data, LinkedIn, Microsoft and Google still load", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const before = campaignSpend(deps, account("easyaml.com", "meta"));
    const { run, results } = await runDailyLoad(deps, { userId: null, fakeVariant: `only:facebook:missing:${account("easyaml.com", "meta")}` });
    expect(run.result).toBe("failed");
    expect(run.message).toContain("No data for easyaml.com Meta");
    const easy = Object.fromEntries(results.filter((r) => r.clientId === EASYAML.id).map((r) => [r.channel, r.state]));
    expect(easy).toEqual({ google_ads: "ok", meta: "no_data", microsoft: "ok", linkedin: "ok", chatgpt: "ok" });
    // Only that one client channel stopped; the other Meta clients loaded.
    expect(results.filter((r) => r.state === "no_data").map((r) => `${r.clientName} ${r.channel}`)).toEqual(["easyaml.com meta"]);
    const alerts = await noDataAlerts(deps, { status: "open" });
    expect(alerts.map((a) => [a.clientId, a.channel, a.accountManager])).toEqual([[EASYAML.id, "meta", "Shrishti"]]);
    expect(campaignSpend(deps, account("easyaml.com", "meta"))).toBe(before); // kept, labelled out of date
    const feeds = await deps.feeds.list();
    expect(feedLabel(feeds.find((f) => f.clientId === EASYAML.id && f.channel === "meta"), deps.now()).label).toBe("Out of date");
    for (const ch of ["google_ads", "microsoft", "linkedin"]) expect(feedLabel(feeds.find((f) => f.clientId === EASYAML.id && f.channel === ch), deps.now()).label).toBe("Up to date");
  });

  it("Meta can't be reached at all: every Meta client stops, every other channel loads", async () => {
    const { deps } = await world();
    const { results } = await runDailyLoad(deps, { userId: null, fakeVariant: "only:facebook:connection_failed" });
    expect(results.filter((r) => r.channel === "meta").every((r) => r.state === "no_data" && r.reason!.includes("HTTP 503"))).toBe(true);
    expect(results.filter((r) => r.channel !== "meta").every((r) => r.state === "ok")).toBe(true);
    expect(results.filter((r) => r.channel !== "meta").length).toBeGreaterThan(0);
  });

  it("the System health buttons offer both, in test mode only", async () => {
    const { deps } = await world();
    const res = await runLoadNow(post("/api/runs/windsor-load", { response: `only:facebook:missing:${account("easyaml.com", "meta")}` }), deps);
    expect(res.status).toBe(201);
    expect(variantFor("only:facebook:empty", "bing")).toBe("normal");
    expect(variantFor("only:facebook:empty", "facebook")).toBe("empty");
    expect(variantFor("empty", "linkedin")).toBe("empty");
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

  it("rows missing a channel's own required field (Meta's account_currency, LinkedIn's campaign_group_id) fail the fields check", () => {
    const meta = { data: [{ date: "2026-12-14", account_id: "act_1", campaign_id: "1", campaign: "C", spend: 1 }] };
    expect(checkResponse(200, meta, "campaign", "meta")).toMatchObject({ ok: false, kind: "fields", reason: expect.stringContaining("account_currency") });
    const li = { data: [{ date: "2026-12-14", account_id: "1", currency: "AUD", campaign_group_name: "AML Compliance", spend: 1 }] };
    expect(checkResponse(200, li, "campaign", "linkedin")).toMatchObject({ ok: false, kind: "fields", reason: expect.stringContaining("campaign_group_id") });
    const bing = { data: [{ date: "2026-12-14", account_id: "B1", currency_code: "AUD", campaign_id: "1", campaign: "C", spend: 1 }] };
    expect(checkResponse(200, bing, "campaign", "microsoft")).toMatchObject({ ok: true });
  });
});

describe("Real Windsor rows (live test, 17 Dec 2026)", () => {
  it("Performance Max rows at ad group and ad level, with no ad group or ad id, don't fail the check", () => {
    const base = { date: "2026-12-16", account_id: "1", account_currency_code: "AUD", campaign_id: "9", campaign: "PMax", spend: 1 };
    const pmax = { ...base, campaign_type: "PERFORMANCE_MAX", ad_group_id: null, ad_id: null };
    const search = { ...base, campaign_id: "8", campaign: "Search", campaign_type: "SEARCH", ad_group_id: "7", ad_id: "6" };
    expect(checkResponse(200, { data: [pmax, search] }, "ad_group", "google_ads")).toMatchObject({ ok: true });
    expect(checkResponse(200, { data: [pmax, search] }, "ad", "google_ads")).toMatchObject({ ok: true });
    expect(checkResponse(200, { data: [{ ...search, ad_group_id: null }] }, "ad_group", "google_ads")).toMatchObject({ ok: false, kind: "fields" });
  });
});
