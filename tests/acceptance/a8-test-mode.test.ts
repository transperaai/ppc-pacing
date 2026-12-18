// Ticket #3 · F-29 · maintenance kit A8: test mode runs the real app with nothing real happening.
// "With test mode on, no outbound call reaches HubSpot, Windsor or Slack (asserted by the HTTP layer)."
// "Seed loads the same data every time."
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHANNEL_LABELS } from "@/lib/clients";
import { fakeWindsorResponse, type WindsorRow } from "@/lib/test-mode/fake-windsor";
import { SEED } from "@/lib/test-mode/seed";
import { runTestLoad } from "@/server/runs/test-load";
import { saveSetting } from "@/server/settings/handlers";
import { hubspot } from "@/server/connectors";
import { TestModeNoFake } from "@/server/outbound/http";
import { replayCall, resetSeed, tryOutbound } from "@/server/test-mode/handlers";
import { seedCheck } from "@/server/test-mode/seed-check";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

const switchTestMode = (on: boolean) =>
  post("/api/settings", { key: "system.testMode", target: { scope: "global" }, value: on, reason: on ? "Testing" : "Done testing" });

/** Joe (Admin) with test mode off, as on a fresh install. */
async function world() {
  const deps = memoryDeps({ testMode: false });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  const editor = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
  deps.signInAs(joe);
  return { deps, joe, editor };
}

async function on() {
  const w = await world();
  expect((await saveSetting(switchTestMode(true), w.deps)).status).toBe(201);
  return w;
}

describe("scenario 1: switching on shows the seeded pilots", () => {
  it("loads the 8 seeded clients with their channels, budgets and AMs", async () => {
    const { deps } = await on();
    expect(await deps.testMode()).toBe(true);
    const clients = await deps.clients.list();
    expect(clients.map((c) => [c.name, c.sizeBand, c.accountManager, c.totalBudget])).toEqual([
      ["Aussie Buckets", "medium", "Shrishti", 10000],
      ["Bargain Car Rentals", "large", "Wendlley", 24000],
      ["easyaml.com", "small", "Shrishti", 4800],
      ["Leaselab", "medium", "Wendlley", 14000],
      ["MUJI", "medium", "Wendlley", 10000],
      ["Seeded Pinterest Co.", "small", "Sophie", 2000],
      ["Seeded Reddit Co.", "small", "Sophie", 1500],
      ["White & Co.", "medium", "Sophie", 15000],
    ]);
    const deals = await deps.deals.list();
    expect(deals.filter((d) => d.channel)).toHaveLength(22);
    expect(deals.filter((d) => !d.channel).map((d) => d.dealName)).toEqual(["Leaselab - Bing Ads & ChatGPT Ads"]);
  });
});

describe("the seed is the seed reference table in docs/planning/tickets.md", () => {
  const md = readFileSync(path.resolve(__dirname, "../../docs/planning/tickets.md"), "utf8");
  const table = md.slice(md.indexOf("## Seed reference"), md.indexOf("Worked figures"));
  const rows = table
    .split("\n")
    .filter((l) => l.startsWith("| ") && !l.startsWith("| Client") && !l.startsWith("| ---"))
    .map((l) => l.split("|").map((c) => c.trim()).filter(Boolean));
  const dollars = (s: string) => Number(s.replace(/[$,]/g, ""));

  it("has all 8 rows", () => expect(rows).toHaveLength(8));

  for (const [clientCell, am, dealsCell, total] of rows) {
    const [, name, band] = clientCell.match(/^(.*) \((\w+)\)$/)!;
    it(name, () => {
      const c = SEED.find((s) => s.name === name)!;
      expect(c, name).toBeTruthy();
      expect(c.sizeBand).toBe(band.toLowerCase());
      expect(c.accountManager).toBe(am);
      expect(c.totalBudget).toBe(dollars(total));
      const expected = dealsCell.split(" · ").map((d) => {
        const m = d.match(/^(.*) (\$[\d,]+)$/)!;
        return [m[1], dollars(m[2])];
      });
      const got = c.deals.filter((d) => d.channel).map((d) => [CHANNEL_LABELS[d.channel!], d.monthlyBudget]);
      expect(got).toEqual(expected);
    });
  }
});

describe("scenario 2: nothing leaves the building", () => {
  it("a budget save, a Slack summary and a Windsor load all get fake answers; the network is never touched", async () => {
    const { deps } = await on();
    expect((await tryOutbound(post("/api/test-mode/try", { action: "budget_save" }), deps)).status).toBe(201);
    expect((await tryOutbound(post("/api/test-mode/try", { action: "slack_summary" }), deps)).status).toBe(201);
    expect((await tryOutbound(post("/api/test-mode/try", { action: "windsor_load" }), deps)).status).toBe(201);

    expect(deps.network).toEqual([]);
    const calls = await deps.outboundLog.list();
    expect(new Set(calls.map((c) => c.service))).toEqual(new Set(["hubspot", "router", "windsor"]));
    expect(calls.every((c) => c.fake && c.testMode)).toBe(true);

    // Ticket #4: the summary is a main message plus one thread per AM; Aussie Buckets is in Shrishti's (ticket #12's wording).
    const slackTexts = calls.filter((c) => c.service === "router").map((c) => (c.requestBody as { text: string }).text);
    expect(slackTexts.find((t) => t.startsWith("👋 @Shrishti"))).toContain("Aussie Buckets");
    const save = calls.find((c) => c.service === "hubspot")!;
    expect(save.purpose).toBe("Budget save: Aussie Buckets - Google Ads to $6,000");
    expect((await deps.runs.list())[0]).toMatchObject({ result: "succeeded", recordCount: 22, isTest: true });
  });

  it("a call with no saved fake is refused by the HTTP layer, not sent", async () => {
    const { deps } = await on();
    await expect(
      deps.outbound.call({ service: "hubspot", method: "POST", url: "https://api.hubapi.com/crm/v3/objects/deals", purpose: "Create a deal" }),
    ).rejects.toBeInstanceOf(TestModeNoFake);
    expect(deps.network).toEqual([]);
    expect((await deps.outboundLog.list())[0]).toMatchObject({ fake: true, status: null });
  });

  it("with test mode off the same call goes to the real service (so the switch is what stops it)", async () => {
    const { deps } = await world();
    await hubspot.getOwner(deps.outbound, "1");
    expect(deps.network).toHaveLength(1);
    expect(deps.network[0].url).toBe("https://api.hubapi.com/crm/v3/owners/1");
    expect((await deps.outboundLog.list())[0]).toMatchObject({ fake: false, testMode: false });
  });

  it("the try buttons, the practice load and replay refuse to run while test mode is off", async () => {
    const { deps } = await world();
    expect((await tryOutbound(post("/x", { action: "slack_summary" }), deps)).status).toBe(409);
    expect((await runTestLoad(post("/x", { response: "normal" }), deps)).status).toBe(409);
    expect((await resetSeed(post("/x"), deps)).status).toBe(409);
    expect((await replayCall(post("/x"), deps, { id: "1" })).status).toBe(409);
    expect(deps.network).toEqual([]);
  });

  it("only an Admin can use them", async () => {
    const { deps, editor } = await on();
    deps.signInAs(editor);
    expect((await tryOutbound(post("/x", { action: "slack_summary" }), deps)).status).toBe(403);
    expect((await resetSeed(post("/x"), deps)).status).toBe(403);
    expect((await saveSetting(switchTestMode(false), deps)).status).toBe(403);
  });

  it("live credentials never reach the log", async () => {
    const { deps } = await world();
    await deps.outbound.call({ service: "windsor", method: "GET", url: "https://connectors.windsor.ai/google_ads?date_from=2026-12-14", purpose: "x" });
    expect(deps.network[0].url).toContain("api_key=test-windsor-key");
    expect(JSON.stringify(await deps.outboundLog.list())).not.toContain("test-windsor-key");
  });
});

describe("scenario 3: the seed is the same every time", () => {
  it("reset after a reckless change gives back exactly the same clients, ids, budgets and edge cases", async () => {
    const { deps } = await on();
    const first = { clients: await deps.clients.list(), deals: await deps.deals.list() };
    const before = seedCheck(first.clients, first.deals, await deps.settingsStore.list());
    expect(before.matches).toBe(true);

    // Reckless: a client exception on Aussie Buckets.
    const aussie = first.clients.find((c) => c.name === "Aussie Buckets")!;
    await saveSetting(
      post("/api/settings", { key: "pacing.criticalOverspend", target: { scope: "client", clientId: aussie.id }, value: 99, reason: "Breaking it" }),
      deps,
    );
    expect(seedCheck(await deps.clients.list(), await deps.deals.list(), await deps.settingsStore.list()).matches).toBe(false);

    expect((await resetSeed(post("/api/test-mode/seed"), deps)).status).toBe(201);
    const again = { clients: await deps.clients.list(), deals: await deps.deals.list() };
    expect(again).toEqual(first);
    const after = seedCheck(again.clients, again.deals, await deps.settingsStore.list());
    expect(after).toEqual(before);
  });

  it("the fake Windsor data is identical on every request and hits the figures later scenarios quote", () => {
    const q = { dateFrom: "2026-12-01", dateTo: "2026-12-14", accounts: null };
    const a = fakeWindsorResponse("google_ads", q);
    expect(fakeWindsorResponse("google_ads", q)).toEqual(a);
    const rows = (connector: string, account: string) =>
      (fakeWindsorResponse(connector, q).data as WindsorRow[]).filter((r) => r.account_id === account);
    const sum = (rs: WindsorRow[]) => Math.round(rs.reduce((s, r) => s + r.spend * 100, 0)) / 100;
    const onDay = (rs: WindsorRow[], d: string) => sum(rs.filter((r) => r.date === d));

    expect(sum(rows("google_ads", "412-873-1190"))).toBe(2650); // Aussie Buckets Google spend to 14 Dec
    expect(sum(rows("google_ads", "581-204-3367"))).toBe(6000); // Bargain Car Rentals Google
    expect(onDay(rows("tiktok", "7301855302167"), "2026-12-14")).toBe(80); // MUJI TikTok yesterday
    const white = rows("facebook", "act_6047382910");
    expect(onDay(white, "2026-12-14")).toBe(0); // White & Co. Meta $0 yesterday…
    for (const d of ["2026-12-11", "2026-12-12", "2026-12-13"]) expect(onDay(white, d)).toBeGreaterThan(0); // …after spending the 3 days before
    expect(new Set(rows("google_ads", "905-114-6620").map((r) => r.currency))).toEqual(new Set(["USD"])); // currency edge case
    expect(fakeWindsorResponse("google_ads", q, "empty").data).toEqual([]);
  });
});

describe("scenario 4: switching off hides the test world", () => {
  it("seeded clients and deals disappear and only real data shows", async () => {
    const { deps } = await on();
    deps.records.addClient({ name: "A real client", sizeBand: "small", channels: ["google_ads"], isTest: false });
    expect((await saveSetting(switchTestMode(false), deps)).status).toBe(201);
    expect(await deps.testMode()).toBe(false);
    expect((await deps.clients.list()).map((c) => c.name)).toEqual(["A real client"]);
    expect(await deps.deals.list()).toEqual([]);
    expect(await deps.clients.get(SEED[0].id)).toBeNull();
  });

  it("switching back on keeps the test world as it was (no reset)", async () => {
    const { deps } = await on();
    await saveSetting(switchTestMode(false), deps);
    await saveSetting(switchTestMode(true), deps);
    expect((await deps.runs.list()).filter((r) => r.job === "Load test seed")).toHaveLength(1);
    expect(await deps.clients.list()).toHaveLength(8);
  });
});

describe("replay (A8, used by /diagnose)", () => {
  it("re-runs a logged Windsor call in test mode with exactly the response it got then", async () => {
    const { deps } = await on();
    await runTestLoad(post("/api/runs/test-load", { response: "normal" }), deps);
    const original = (await deps.outboundLog.list({ service: "windsor" })).at(-1)!;
    const res = await replayCall(post("/x"), deps, { id: String(original.id) });
    expect(res.status).toBe(201);
    const replay = (await deps.outboundLog.list())[0];
    expect(replay).toMatchObject({ replayOf: original.id, fake: true, responseBody: original.responseBody });
    expect((await deps.runs.list())[0].job).toContain(`replay of call #${original.id}`);
    expect(deps.network).toEqual([]);
  });

  it("re-sends a logged Slack message (sent through the alert router) to the test log", async () => {
    const { deps } = await on();
    await tryOutbound(post("/x", { action: "slack_summary" }), deps);
    const original = (await deps.outboundLog.list())[0];
    await replayCall(post("/x"), deps, { id: String(original.id) });
    expect((await deps.outboundLog.list())[0]).toMatchObject({ service: "router", replayOf: original.id, requestBody: original.requestBody });
  });
});
