// Ticket #5 · F-14 · AC-01, AC-02, AC-03: the Windsor daily load for Google Ads.
// AC-01: yesterday's figures for every linked account load, with the 2 prior days reloaded.
// AC-02: loaded figures match Windsor within 1% or $1; status and budget (converted to daily) match.
// AC-03: empty response, failed connection, out-of-date data and the over-quota placeholder each
//        stop that channel, raise one No data alert (AM tagged) and label old figures "out of date".
import { noDataAlerts } from "../support/no-data-alerts";
import { describe, expect, it } from "vitest";
import { fakeWindsorResponse, type WindsorRow } from "@/lib/test-mode/fake-windsor";
import { SEED } from "@/lib/test-mode/seed";
import { GOOGLE_ADS_FIELDS } from "@/lib/windsor";
import { feedLabel, isOverQuotaPlaceholder, loadWindow, matchesWithin } from "@/lib/windsor-load";
import { saveSetting } from "@/server/settings/handlers";
import { loadSeed, summaryText } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { linkUsdAccount, runLoadNow } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

const client = (name: string) => SEED.find((c) => c.name === name)!;
const googleAccount = (name: string) => client(name).deals.find((d) => d.channel === "google_ads")!.windsor!.accountId;
const AUSSIE = client("Aussie Buckets");
const BARGAIN = client("Bargain Car Rentals");
const EASYAML = client("easyaml.com");
const GOOGLE_CLIENTS = SEED.filter((c) => c.deals.some((d) => d.channel === "google_ads"));

/**
 * Joe (Admin) in test mode with the seed loaded. Today is 15 Dec 2026. These are the
 * Google Ads tests, so only the seeded Google accounts stay linked; ticket #6's tests
 * (ac-02-03-meta-microsoft-linkedin) cover the other channels and all four together.
 */
async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  for (let i = deps.records.linkRows.length - 1; i >= 0; i--) if (deps.records.linkRows[i].connector !== "google_ads") deps.records.linkRows.splice(i, 1);
  return { deps, joe };
}

const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const stored = (deps: Awaited<ReturnType<typeof world>>["deps"]) => [...deps.records.metricRows.values()];
// Month to date (from 1 Dec): the first load also reads the earlier weeks at campaign level for KPI baselines (ticket #17).
const campaignSpend = (deps: Awaited<ReturnType<typeof world>>["deps"], accountId: string, date?: string) =>
  sum(stored(deps).filter((m) => m.accountId === accountId && m.level === "campaign" && (date ? m.date === date : m.date >= "2026-12-01")).map((m) => m.spend));

/** What Windsor itself reports, straight from the saved response. */
const windsorSays = (accountId: string, from: string, to: string, level: "campaign" | "ad_group" | "ad" = "campaign") =>
  fakeWindsorResponse("google_ads", { dateFrom: from, dateTo: to, accounts: [accountId], fields: GOOGLE_ADS_FIELDS[level] }).data as WindsorRow[];

describe("AC-01 · scenario 1: yesterday's Google spend is there and matches Windsor", () => {
  it("loads yesterday plus the 2 days before for every linked Google account (filling the month on the first run)", async () => {
    const { deps } = await world();
    const { run, results } = await runDailyLoad(deps, { userId: null });
    expect(run.result).toBe("succeeded");
    expect(run.recordCount).toBeGreaterThan(0);
    expect(results.map((r) => [r.clientName, r.state])).toEqual(GOOGLE_CLIENTS.map((c) => [c.name, "ok"]));

    // First run: nothing loaded yet this month, so 1–14 Dec. Aussie Buckets' Google spend to 14 Dec is the seeded $2,650.
    expect(campaignSpend(deps, googleAccount("Aussie Buckets"))).toBe(2650);
    const yesterday = sum(windsorSays(googleAccount("Aussie Buckets"), "2026-12-14", "2026-12-14").map((r) => r.spend));
    expect(campaignSpend(deps, googleAccount("Aussie Buckets"), "2026-12-14")).toBe(yesterday);

    // Later runs reload just yesterday and the 2 days before.
    expect(loadWindow("2026-12-15", ["2026-12-14"])).toEqual({ from: "2026-12-12", to: "2026-12-14", yesterday: "2026-12-14" });
    await runDailyLoad(deps, { userId: null });
    const windsorCalls = (await deps.outboundLog.list({ service: "windsor" })).slice(0, 3);
    for (const c of windsorCalls) {
      const u = new URL(c.url);
      expect(u.searchParams.get("date_from")).toBe("2026-12-12");
      expect(u.searchParams.get("date_to")).toBe("2026-12-14");
    }
  });

  it("makes one call per level to the google_ads connector, never the `all` endpoint, filtered to the linked accounts", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    // Ticket #8 also reads Windsor's account list (ds-accounts, one call per connector); these are the figure calls.
    const calls = (await deps.outboundLog.list({ service: "windsor" })).filter((c) => !c.url.includes("/ds-accounts"));
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      const u = new URL(c.url);
      expect(u.pathname).toBe("/google_ads");
      expect(u.searchParams.get("select_accounts")!.split(",").sort()).toEqual(GOOGLE_CLIENTS.map((c) => googleAccount(c.name)).sort());
      expect(c.fake).toBe(true);
    }
    expect(deps.network).toEqual([]);
  });

  it("keeps campaigns, ad groups and ads, with Performance Max at campaign level only", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const aussie = stored(deps).filter((m) => m.clientId === AUSSIE.id && m.date === "2026-12-14");
    const campaigns = aussie.filter((m) => m.level === "campaign").map((m) => m.campaignName).sort();
    expect(campaigns).toEqual(["PMax - Shopping", "Search - Brand", "Search - Buckets Generic"]);
    const groups = aussie.filter((m) => m.level === "ad_group");
    expect(new Set(groups.map((g) => g.campaignName))).toEqual(new Set(["Search - Brand", "Search - Buckets Generic"]));
    expect(aussie.filter((m) => m.level === "ad").length).toBe(groups.length * 2);
    // Ad groups add up to their campaign.
    const brand = aussie.find((m) => m.level === "campaign" && m.campaignName === "Search - Brand")!;
    expect(sum(groups.filter((g) => g.campaignId === brand.campaignId).map((g) => g.spend))).toBe(brand.spend);
  });
});

describe("AC-02: loaded figures match Windsor within 1% or $1; status and daily budget match", () => {
  it("20 sampled account-days and 20 sampled campaigns match", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const accounts = GOOGLE_CLIENTS.map((c) => googleAccount(c.name));
    const days = ["2026-12-01", "2026-12-05", "2026-12-09", "2026-12-14"];
    let accountDays = 0;
    for (const a of accounts) {
      for (const d of days) {
        if (accountDays === 20) break;
        const windsor = sum(windsorSays(a, d, d).map((r) => r.spend));
        expect(matchesWithin(campaignSpend(deps, a, d), windsor)).toBe(true);
        accountDays++;
      }
    }
    expect(accountDays).toBe(20);

    const campaigns = stored(deps).filter((m) => m.level === "campaign" && m.date === "2026-12-14").slice(0, 20);
    expect(campaigns.length).toBeGreaterThanOrEqual(15);
    for (const c of campaigns) {
      const w = windsorSays(c.accountId, "2026-12-01", "2026-12-14").find((r) => r.date === c.date && r.campaign_id === c.campaignId)!;
      expect(matchesWithin(c.spend, w.spend)).toBe(true);
      expect(c.campaignStatus).toBe(w.campaign_status);
      // Windsor's budget_amount is for the whole requested range (14 days on the first run): stored per day.
      expect(c.dailyBudget).toBe(Math.round((w.budget_amount / 14) * 100) / 100);
    }
  });
});

describe("AC-02 · scenario 4: re-running is safe", () => {
  it("running the load again leaves every figure the same, not doubled", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const before = stored(deps).map(({ loadedAt: _, ...m }) => m);
    const total = campaignSpend(deps, googleAccount("Bargain Car Rentals"));
    await runDailyLoad(deps, { userId: null });
    await runDailyLoad(deps, { userId: null });
    expect(campaignSpend(deps, googleAccount("Bargain Car Rentals"))).toBe(total);
    expect(total).toBe(6000);
    expect(stored(deps).map(({ loadedAt: _, ...m }) => m)).toEqual(before);
  });
});

describe("AC-03 · scenario 2: missing data is never silent", () => {
  it("Windsor sends nothing for Bargain Car Rentals' Google account: Google stops for that client only, one alert tags Wendlley", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const before = campaignSpend(deps, googleAccount("Bargain Car Rentals"));

    const { run, results } = await runDailyLoad(deps, { userId: null, fakeVariant: `missing:${googleAccount("Bargain Car Rentals")}` });
    expect(run.result).toBe("failed");
    expect(run.message).toContain("No data for Bargain Car Rentals Google Ads");
    expect(results.filter((r) => r.state === "no_data").map((r) => r.clientName)).toEqual(["Bargain Car Rentals"]);
    expect(results.filter((r) => r.state === "ok")).toHaveLength(GOOGLE_CLIENTS.length - 1);

    // Old figures stay, labelled out of date.
    expect(campaignSpend(deps, googleAccount("Bargain Car Rentals"))).toBe(before);
    const feed = (await deps.feeds.list()).find((f) => f.clientId === BARGAIN.id)!;
    expect(feedLabel(feed, deps.now())).toMatchObject({ label: "Out of date", outOfDate: true });
    expect(feed.lastGoodDate).toBe("2026-12-14");

    // One No data alert, tagging the AM, posted to Slack once.
    const alerts = await noDataAlerts(deps, { status: "open" });
    expect(alerts.map((a) => [a.type, a.clientId, a.channel, a.accountManager])).toEqual([["no_data", BARGAIN.id, "google_ads", "Wendlley"]]);
    expect(alerts[0].ref).toMatch(/^ND-\d+$/);
    // Sent through the alert router (ticket #11), which posts it to Slack in the four lines.
    const slack = await deps.outboundLog.list({ service: "router" });
    expect(slack).toHaveLength(1);
    const text = (slack[0].responseBody as { text: string }).text;
    expect(text).toContain(alerts[0].ref);
    expect(text).toContain("@Wendlley");
    expect(text).toContain("out of date");
    // The Slack summary marks it too (ticket #12: as the board says it, in Wendlley's thread).
    expect(await summaryText(deps)).toMatch(/• No data: <[^|]+\|Bargain Car Rentals Google Ads>/);

    // A second failed load doesn't open a duplicate or post again.
    await runDailyLoad(deps, { userId: null, fakeVariant: `missing:${googleAccount("Bargain Car Rentals")}` });
    expect(await noDataAlerts(deps, { status: "open" })).toHaveLength(1);
    expect(await deps.outboundLog.list({ service: "router" })).toHaveLength(1);

    // When the data is back, the alert closes and the label goes.
    await runDailyLoad(deps, { userId: null });
    expect(await noDataAlerts(deps, { status: "open" })).toEqual([]);
    expect((await noDataAlerts(deps, { status: "closed" }))[0].closedReason).toContain("loaded again");
    expect(feedLabel((await deps.feeds.list()).find((f) => f.clientId === BARGAIN.id), deps.now()).outOfDate).toBe(false);
  });

  for (const [variant, words] of [
    ["empty", "no rows"],
    ["connection_failed", "HTTP 503"],
    ["stale", "more than 30 hours old"],
    ["over_quota", "placeholder row of zeros"],
  ] as const) {
    it(`${variant}: every Google client stops with one No data alert and old figures are kept, labelled out of date`, async () => {
      const { deps } = await world();
      await runDailyLoad(deps, { userId: null });
      const before = stored(deps).map(({ loadedAt: _, ...m }) => m);
      const { run, results } = await runDailyLoad(deps, { userId: null, fakeVariant: variant });
      expect(run.result).toBe("failed");
      expect(results.every((r) => r.state === "no_data" && r.reason!.includes(words))).toBe(true);
      expect(stored(deps).map(({ loadedAt: _, ...m }) => m)).toEqual(before); // never $0, never partial
      const alerts = await noDataAlerts(deps, { status: "open" });
      expect(alerts).toHaveLength(GOOGLE_CLIENTS.length);
      expect(new Set(alerts.map((a) => a.clientId)).size).toBe(GOOGLE_CLIENTS.length);
      for (const f of await deps.feeds.list()) expect(feedLabel(f, deps.now()).label).toBe("Out of date");
    });
  }

  it("figures older than 30 hours are out of date even if no load ran to say so", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const feed = (await deps.feeds.list())[0];
    expect(feedLabel(feed, deps.now()).outOfDate).toBe(false);
    deps.records.clock.now = new Date(deps.now().getTime() + 31 * 3_600_000);
    expect(feedLabel(feed, deps.now())).toMatchObject({ label: "Out of date", outOfDate: true });
  });

  it("a first load with no data shows nothing as $0: there are no old figures, and the alert says so", async () => {
    const { deps } = await world();
    const { results } = await runDailyLoad(deps, { userId: null, fakeVariant: "empty" });
    expect(results.every((r) => r.state === "no_data")).toBe(true);
    expect(stored(deps)).toEqual([]);
    expect((await noDataAlerts(deps))[0].detail).toContain("no earlier Google Ads figures");
  });

  it("retries with growing waits when Windsor asks to slow down, then stops", async () => {
    const { deps } = await world();
    const waits: number[] = [];
    deps.sleep = async (ms) => void waits.push(ms);
    const { results } = await runDailyLoad(deps, { userId: null, fakeVariant: "rate_limited" });
    expect(waits.slice(0, 3)).toEqual([2_000, 8_000, 30_000]);
    expect(results.every((r) => r.state === "no_data")).toBe(true);
  });
});

describe("AC-03 · scenario 3: Windsor's over-quota trick is caught", () => {
  it("the HTTP 200 placeholder row of zeros is no data, never $0 spend", async () => {
    expect(isOverQuotaPlaceholder(fakeWindsorResponse("google_ads", { dateFrom: "2026-12-14", dateTo: "2026-12-14", accounts: null }, "over_quota"))).toBe(true);
    expect(isOverQuotaPlaceholder({ data: [{ account_id: "", spend: 0, impressions: 0, clicks: 0 }] })).toBe(true);
    // A real $0 day (an account row with zeros) is not mistaken for it.
    expect(isOverQuotaPlaceholder({ data: [{ account_id: "412-873-1190", spend: 0, impressions: 0, clicks: 0 }] })).toBe(false);

    const { deps } = await world();
    await runDailyLoad(deps, { userId: null, fakeVariant: "over_quota" });
    expect(stored(deps).some((m) => m.spend === 0 && m.accountId === "")).toBe(false);
    expect(stored(deps)).toEqual([]);
    expect((await noDataAlerts(deps, { status: "open" })).every((a) => a.detail.includes("over its plan's data limit"))).toBe(true);
  });
});

describe("AC-04 part · scenario 5: wrong currency is flagged", () => {
  it("a USD Google account on an AUD client: Needs setup: currency, nothing converted or loaded for it", async () => {
    const { deps } = await world();
    expect((await linkUsdAccount(post("/api/test-mode/link-usd-account"), deps)).status).toBe(201);
    const { results } = await runDailyLoad(deps, { userId: null });
    const easy = results.find((r) => r.clientId === EASYAML.id)!;
    expect(easy.state).toBe("needs_setup_currency");
    expect(easy.reason).toContain("reports in USD");
    expect(feedLabel((await deps.feeds.list()).find((f) => f.clientId === EASYAML.id), deps.now()).label).toBe("Needs setup: currency");
    expect(stored(deps).filter((m) => m.accountId === "905-114-6620")).toEqual([]);
    expect(stored(deps).every((m) => m.currency === "AUD")).toBe(true);
    // Its AUD account still loads; no No data alert for a setup problem.
    expect(campaignSpend(deps, googleAccount("easyaml.com"))).toBe(921.75);
    expect(await noDataAlerts(deps)).toEqual([]);
  });
});

describe("protections", () => {
  it("the load refuses to run while Windsor write actions are switched on", async () => {
    const { deps } = await world();
    const res = await saveSetting(
      post("/api/settings", { key: "system.windsorWriteActions", target: { scope: "global" }, value: true, reason: "Testing the guard" }),
      deps,
    );
    expect(res.status).toBe(201);
    const before = (await deps.outboundLog.list({ service: "windsor", limit: 1000 })).length; // the seed read Windsor's account list
    const { run } = await runDailyLoad(deps, { userId: null });
    expect(run.result).toBe("failed");
    expect(run.message).toContain("Windsor write actions are switched on");
    expect(await deps.outboundLog.list({ service: "windsor", limit: 1000 })).toHaveLength(before); // not even the account list
  });

  it("choosing Windsor's answer only works in test mode, and only Admins can run the load by hand", async () => {
    const deps = memoryDeps({ testMode: false });
    const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
    const ed = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    deps.signInAs(ed);
    expect((await runLoadNow(post("/api/runs/windsor-load", {}), deps)).status).toBe(403);
    deps.signInAs(joe);
    expect((await runLoadNow(post("/api/runs/windsor-load", { response: "empty" }), deps)).status).toBe(409);
  });
});
