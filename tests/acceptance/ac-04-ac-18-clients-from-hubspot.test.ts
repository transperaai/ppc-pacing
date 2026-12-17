// Ticket #4 · F-01, F-04, F-05 · AC-04 (part), AC-18: clients come from HubSpot.
// "A new seeded company + channel deals appears within 1 minute of the webhook."
// "Each PPC Status combination at both levels gives the right state."
// "A missed webhook is caught by the 15-minute check."
import { describe, expect, it } from "vitest";
import { clientView, lineState } from "@/lib/client-state";
import type { Client, PpcStatus } from "@/lib/clients";
import { withStage } from "@/lib/test-mode/fake-hubspot";
import { DEAL_PROPERTY_LIST, parseChannel, stageStatuses, TEST_PIPELINE_STAGES } from "@/lib/hubspot/fields";
import { SEED } from "@/lib/test-mode/seed";
import { saveSetting } from "@/server/settings/handlers";
import { checkNow, portalAction, setMute } from "@/server/hubspot/handlers";
import { runCheck } from "@/server/hubspot/sync";
import { affected, handleWebhook, signatureV3, verifySignature } from "@/server/hubspot/webhook";
import { buildSummary, tryOutbound } from "@/server/test-mode/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const TODAY = "2026-12-15";
const seed = (name: string) => SEED.find((c) => c.name === name)!;
const dealOf = (client: string, channel: string) => seed(client).deals.find((d) => d.channel === channel)!.hubspotDealId;

async function world() {
  const deps = memoryDeps({ testMode: false });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  const on = post("/api/settings", { key: "system.testMode", target: { scope: "global" }, value: true, reason: "Testing" });
  expect((await saveSetting(on, deps)).status).toBe(201);
  return { deps, joe };
}

async function portal(deps: Awaited<ReturnType<typeof world>>["deps"], body: Record<string, unknown>) {
  const res = await portalAction(post("/api/test-mode/hubspot", body.action === "reset_without" ? body : { webhook: "send", ...body }), deps);
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
  return res.json();
}

const byName = async (deps: Awaited<ReturnType<typeof world>>["deps"], name: string) => (await deps.clients.list()).find((c) => c.name === name)!;
const dealsOf = async (deps: Awaited<ReturnType<typeof world>>["deps"], c: Client) => (await deps.deals.list()).filter((d) => d.clientId === c.id);

describe("the seed and the fake HubSpot portal agree", () => {
  it("a 15-minute check straight after loading the seed changes nothing", async () => {
    const { deps } = await world();
    const run = await runCheck(deps);
    expect(run).toMatchObject({ result: "succeeded", recordCount: 23 });
    expect(deps.records.log.filter((e) => e.source === "hubspot")).toEqual([]);
  });

  it("an SEO-only company (no Performance Pipeline deal) is never a client", async () => {
    const { deps } = await world();
    await runCheck(deps);
    expect((await deps.clients.list()).map((c) => c.name)).not.toContain("Seeded SEO-only Co.");
  });
});

describe("scenario 1: a new client arrives from HubSpot on its own", () => {
  it("Aussie Buckets appears with three channels, $10,000/month, AM Shrishti and Waiting for data", async () => {
    const { deps } = await world();
    const aussie = seed("Aussie Buckets");
    await portal(deps, { action: "reset_without", clientIds: [aussie.id] });
    expect(await byName(deps, "Aussie Buckets")).toBeUndefined();

    const started = Date.now();
    const out = await portal(deps, { action: "add_seed_company", clientId: aussie.id });
    expect(out).toMatchObject({ webhook: "sent", run: { result: "succeeded" } });
    expect(Date.now() - started).toBeLessThan(60_000);

    const c = await byName(deps, "Aussie Buckets");
    expect(c.id).toBe(aussie.id); // the seed's fixed id comes back, so later scenarios give the same numbers
    expect(c).toMatchObject({ totalBudget: 10000, accountManager: "Shrishti", ppcStatus: "active", hubspotCompanyId: aussie.hubspotCompanyId });
    expect(c.channels.sort()).toEqual(["google_ads", "meta", "microsoft"]);
    const deals = await dealsOf(deps, c);
    expect(deals.map((d) => [d.channel, d.monthlyBudget]).sort()).toEqual([["google_ads", 6000], ["meta", 3000], ["microsoft", 1000]]);
    // Waiting for data until accounts are linked; each deal has a budget, so since ticket #8 its line says "Budget but nothing to pace" (F-03).
    expect(deals.every((d) => lineState(c, d, { today: TODAY }).waitingForData)).toBe(true);
    expect(deals.map((d) => lineState(c, d, { today: TODAY }).label)).toEqual(["Budget but nothing to pace", "Budget but nothing to pace", "Budget but nothing to pace"]);
    const log = deps.records.log.filter((e) => e.clientId === c.id);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ source: "hubspot", scopeLabel: "New client from HubSpot", after: "3 channel deals: Google Ads, Meta, Microsoft", reason: "From HubSpot (webhook)" });
  });

  it("a company set up with one deal missing its channel shows that deal as Needs setup", async () => {
    const { deps } = await world();
    await portal(deps, {
      action: "create_company",
      name: "Half Set Up Co.",
      totalBudget: 3000,
      ppcStatus: "active",
      deals: [
        { channel: "Google Ads", budget: 2000, ppcStatus: "active", accountManager: "Sophie" },
        { channel: "", budget: 1000, ppcStatus: "active", accountManager: "Sophie" },
      ],
    });
    const c = await byName(deps, "Half Set Up Co.");
    expect(clientView(c, await deps.deals.list(), TODAY)).toMatchObject({ active: true, needsSetup: 1 });
  });
});

describe("scenario 2: a deal that isn't set up properly is flagged, not paced", () => {
  it("Leaselab's Other deal is Needs setup and not paced; its other channels are paced", async () => {
    const { deps } = await world();
    await runCheck(deps);
    const c = await byName(deps, "Leaselab");
    const states = (await dealsOf(deps, c)).map((d) => [d.dealName, lineState(c, d, { today: TODAY })] as const);
    const other = states.find(([n]) => n === "Leaselab - Bing Ads & ChatGPT Ads")![1];
    expect(other).toMatchObject({ needsSetup: true, paced: false, alerted: false, label: "Needs setup" });
    expect(states.filter(([n]) => n !== "Leaselab - Bing Ads & ChatGPT Ads").every(([, s]) => s.paced && s.alerted)).toBe(true);
    expect(states).toHaveLength(5);
  });

  it("reads Performance Channel the way HubSpot spells it", () => {
    expect(["Google Ads", "Meta", "Facebook Ads", "Microsoft Ads", "Bing Ads", "LinkedIn Ads", "TikTok Ads", "Pinterest Ads", "Reddit Ads", "ChatGPT Ads"].map(parseChannel)).toEqual([
      "google_ads", "meta", "meta", "microsoft", "microsoft", "linkedin", "tiktok", "pinterest", "reddit", "chatgpt",
    ]);
    expect(["Other", "", null, "Bing Ads & ChatGPT Ads"].map(parseChannel)).toEqual([null, null, null, null]);
  });

  it("the deal stage is the status: Closed won active, Paused paused, lost / cancelled / complete ended, sales stages not a client yet", () => {
    const st = stageStatuses(TEST_PIPELINE_STAGES);
    expect(TEST_PIPELINE_STAGES.map((s) => [s.label, st[s.id]])).toEqual([
      ["Discovery call scheduled", null],
      ["Qualified to buy", null],
      ["Proposal Meeting Scheduled", null],
      ["Proposal Delivered", null],
      ["Contract sent", null],
      ["Closed won", "active"],
      ["Closed lost", "ended"],
      ["Cancelled", "ended"],
      ["Paused", "paused"],
      ["Project Complete", "ended"],
    ]);
    // Aperitif's real stage ids and metadata (Performance Pipeline 62725408), as HubSpot returns them.
    expect(stageStatuses([
      { id: "122889351", label: "Closed won", metadata: { isClosed: "true", probability: "1.0" } },
      { id: "122889352", label: "Closed lost", metadata: { isClosed: "true", probability: "0.0" } },
      { id: "2547683776", label: "Paused", metadata: { isClosed: "false", probability: "0.5" } },
      { id: "122889350", label: "Contract sent", metadata: { isClosed: "false", probability: "0.9" } },
    ])).toEqual({ "122889351": "active", "122889352": "ended", "2547683776": "paused", "122889350": null });
  });

  it("a test portal saved before the stage change keeps its statuses", () => {
    expect(withStage({ ppc_status: "Paused" }).dealstage).toBe("paused");
    expect(withStage({ ppc_status: "Ended" }).dealstage).toBe("cancelled");
    expect(withStage({ ppc_status: "Active" }).dealstage).toBe("closedwon");
    expect(withStage({ ppc_status: null }).dealstage).toBe("closedwon");
    expect(withStage({ dealstage: "closedlost", ppc_status: "Active" }).dealstage).toBe("closedlost");
  });

  it("never reads Amount (the agency retainer) as a budget", () => {
    expect(DEAL_PROPERTY_LIST).not.toContain("amount");
    expect(DEAL_PROPERTY_LIST).toContain("client_channel_budget");
    expect(DEAL_PROPERTY_LIST).toContain("dealstage");
  });
});

describe("scenario 3: pause, end and bring back", () => {
  it("TikTok Paused still shows with no alerts; MUJI Ended moves to Not active; Closed won again returns it with history", async () => {
    const { deps } = await world();
    const muji = seed("MUJI");
    await portal(deps, { action: "update_deal", dealId: dealOf("MUJI", "tiktok"), ppcStatus: "paused" });
    let c = await byName(deps, "MUJI");
    let tiktok = (await dealsOf(deps, c)).find((d) => d.channel === "tiktok")!;
    expect(lineState(c, tiktok, { today: TODAY })).toMatchObject({ status: "paused", paced: false, alerted: false, label: "Paused" });
    expect(clientView(c, await deps.deals.list(), TODAY)).toMatchObject({ status: "active", active: true });
    expect(clientView(c, await deps.deals.list(), TODAY).liveLines.map((d) => d.channel)).toContain("tiktok");

    // Ending a client in HubSpot = moving each of its deals out of Closed won (here, Cancelled).
    await portal(deps, { action: "update_company", companyId: muji.hubspotCompanyId, ppcStatus: "ended" });
    c = await byName(deps, "MUJI");
    expect(clientView(c, await deps.deals.list(), TODAY)).toMatchObject({ status: "not_active", active: false });
    expect(await dealsOf(deps, c)).toHaveLength(3); // nothing deleted

    await portal(deps, { action: "update_company", companyId: muji.hubspotCompanyId, ppcStatus: "active" });
    c = await byName(deps, "MUJI");
    expect(clientView(c, await deps.deals.list(), TODAY)).toMatchObject({ status: "active", active: true });
    // Every deal went back to Closed won, so TikTok is active again too.
    tiktok = (await dealsOf(deps, c)).find((d) => d.channel === "tiktok")!;
    expect(lineState(c, tiktok, { today: TODAY }).status).toBe("active");
    const history = await deps.changeLog.list({ clientIds: [c.id] });
    const rows = history.map((e) => [e.subject, e.scopeLabel, e.before, e.after]);
    expect(rows).toHaveLength(9);
    expect(rows).toEqual(
      expect.arrayContaining([
        ["MUJI", "Status", "Ended", "Active"],
        ["MUJI", "Status", "Active", "Ended"],
        ["MUJI · TikTok", "Deal stage", "Active", "Paused"],
        ["MUJI · TikTok", "Deal stage", "Paused", "Ended"],
        ["MUJI · TikTok", "Deal stage", "Ended", "Active"],
        ["MUJI · Meta", "Deal stage", "Active", "Ended"],
        ["MUJI · Google Ads", "Deal stage", "Ended", "Active"],
      ]),
    );
  });

  it("AC-18: every PPC Status combination at both levels", () => {
    const S: PpcStatus[] = ["active", "paused", "ended"];
    const want: Record<string, [PpcStatus, boolean, boolean]> = {
      "active/active": ["active", true, true],
      "active/paused": ["paused", false, false],
      "active/ended": ["ended", false, false],
      "paused/active": ["paused", false, false],
      "paused/paused": ["paused", false, false],
      "paused/ended": ["ended", false, false],
      "ended/active": ["ended", false, false],
      "ended/paused": ["ended", false, false],
      "ended/ended": ["ended", false, false],
    };
    for (const cs of S)
      for (const ds of S) {
        const s = lineState({ ppcStatus: cs, removedInHubspotAt: null, muteUntil: null }, { channel: "meta", ppcStatus: ds, removedInHubspotAt: null }, { today: TODAY });
        expect([s.status, s.paced, s.alerted], `${cs}/${ds}`).toEqual(want[`${cs}/${ds}`]);
      }
  });

  it("a lost, cancelled or not-yet-won deal of a company the app doesn't have is ignored; a known deal that is lost becomes Ended", async () => {
    const { deps } = await world();
    for (const st of ["ended", "paused"] as const) {
      // create_company with Ended deals (Cancelled stage): an old client, never brought in.
      await portal(deps, { action: "create_company", name: `Old client ${st}`, totalBudget: 1000, ppcStatus: st, deals: [{ channel: "Google Ads", budget: 1000, ppcStatus: "active", accountManager: "Sophie" }] });
    }
    const names = (await deps.clients.list()).map((c) => c.name);
    expect(names).not.toContain("Old client ended");
    expect(names).toContain("Old client paused"); // Paused stage: a client, kept quiet

    await portal(deps, { action: "update_deal", dealId: dealOf("White & Co.", "meta"), ppcStatus: "ended" });
    const c = await byName(deps, "White & Co.");
    const meta = (await dealsOf(deps, c)).find((d) => d.channel === "meta")!;
    expect(meta).toMatchObject({ ppcStatus: "ended", removedInHubspotAt: null, monthlyBudget: 6000 });
  });

  it("when every channel of a client is Ended, the client moves to Not active", async () => {
    const { deps } = await world();
    for (const ch of ["google_ads", "meta"]) await portal(deps, { action: "update_deal", dealId: dealOf("White & Co.", ch), ppcStatus: "ended" });
    const c = await byName(deps, "White & Co.");
    expect(clientView(c, await deps.deals.list(), TODAY).status).toBe("not_active");
  });
});

describe("scenario 4: removed in HubSpot", () => {
  it("White & Co. Meta is deleted: it moves to Not active with its history, and the next summary lists it once", async () => {
    const { deps } = await world();
    await portal(deps, { action: "delete_deal", dealId: dealOf("White & Co.", "meta") });
    const c = await byName(deps, "White & Co.");
    const meta = (await dealsOf(deps, c)).find((d) => d.channel === "meta")!;
    expect(meta).toMatchObject({ removedReason: "deleted", monthlyBudget: 6000 });
    expect(lineState(c, meta, { today: TODAY })).toMatchObject({ status: "ended", removed: true, paced: false, label: "Removed in HubSpot" });
    const view = clientView(c, await deps.deals.list(), TODAY);
    expect(view.active).toBe(true);
    expect(view.endedLines.map((d) => d.id)).toEqual([meta.id]);

    expect((await buildSummary(deps)).main).toContain("Removed in HubSpot: White & Co. Meta");
    expect((await tryOutbound(post("/api/test-mode/try", { action: "slack_summary" }), deps)).status).toBe(201);
    expect((await buildSummary(deps)).main).not.toContain("Removed in HubSpot");
  });

  it("a deal moved out of the Performance Pipeline is removed too, and comes back with its history if moved back", async () => {
    const { deps } = await world();
    const id = dealOf("Bargain Car Rentals", "tiktok");
    await portal(deps, { action: "update_deal", dealId: id, pipeline: "seo" });
    let c = await byName(deps, "Bargain Car Rentals");
    expect((await dealsOf(deps, c)).find((d) => d.hubspotDealId === id)).toMatchObject({ removedReason: "left_pipeline" });
    await portal(deps, { action: "update_deal", dealId: id, pipeline: "performance" });
    c = await byName(deps, "Bargain Car Rentals");
    const back = (await dealsOf(deps, c)).find((d) => d.hubspotDealId === id)!;
    expect(back.removedInHubspotAt).toBeNull();
    expect((await deps.changeLog.list({ clientIds: [c.id] })).map((e) => e.scopeLabel)).toEqual(["Back in HubSpot", "Removed in HubSpot"]);
  });

  it("a deleted company is treated as Ended with every deal kept", async () => {
    const { deps } = await world();
    await portal(deps, { action: "delete_company", companyId: seed("easyaml.com").hubspotCompanyId });
    const c = await byName(deps, "easyaml.com");
    expect(c).toMatchObject({ removedReason: "company_deleted" });
    expect(clientView(c, await deps.deals.list(), TODAY).status).toBe("not_active");
    expect(await dealsOf(deps, c)).toHaveLength(5);
    expect((await buildSummary(deps)).main).toContain("Removed in HubSpot: easyaml.com");
  });

  it("a merged company follows the surviving company, keeping both histories", async () => {
    const { deps } = await world();
    const pin = seed("Seeded Pinterest Co.");
    const red = seed("Seeded Reddit Co.");
    await portal(deps, { action: "update_company", companyId: red.hubspotCompanyId, totalBudget: 1600 });
    await portal(deps, { action: "merge_companies", survivorId: pin.hubspotCompanyId, absorbedId: red.hubspotCompanyId });
    const survivor = await byName(deps, "Seeded Pinterest Co.");
    const absorbed = await byName(deps, "Seeded Reddit Co.");
    expect(absorbed).toMatchObject({ removedReason: "merged", mergedInto: survivor.id });
    expect((await dealsOf(deps, survivor)).map((d) => d.channel).sort()).toEqual(["pinterest", "reddit"]);
    expect((await deps.changeLog.list({ clientIds: [absorbed.id] })).map((e) => e.scopeLabel)).toContain("Client Total Budget");
  });
});

describe("scenario 5: a new AM takes over", () => {
  it("Aussie Buckets moves from Shrishti's thread to Sophie's and shows Sophie", async () => {
    const { deps } = await world();
    const before = await buildSummary(deps);
    expect(before.threads.find((t) => t.am === "Shrishti")!.text).toContain("Aussie Buckets");
    await portal(deps, { action: "set_account_manager", companyId: seed("Aussie Buckets").hubspotCompanyId, accountManager: "Sophie" });
    expect(await byName(deps, "Aussie Buckets")).toMatchObject({ accountManager: "Sophie" });
    const after = await buildSummary(deps);
    expect(after.threads.find((t) => t.am === "Sophie")!.text).toContain("Aussie Buckets");
    expect(after.threads.find((t) => t.am === "Shrishti")!.text).not.toContain("Aussie Buckets");
  });

  it("with the setting on, the AM is the company owner (an owner id read from HubSpot)", async () => {
    const { deps } = await world();
    const aussie = seed("Aussie Buckets");
    const objs = await deps.testPortal.list();
    const co = objs.find((o) => o.type === "company" && o.id === aussie.hubspotCompanyId)!;
    await deps.testPortal.save([
      { ...co, properties: { ...co.properties, hubspot_owner_id: "77" } },
      { type: "owner", id: "77", properties: { firstName: "Joe", lastName: "Romeo", email: "joe@aperitif.agency" }, companyId: null, deletedAt: null, mergedInto: null },
    ]);
    const on = post("/api/settings", { key: "hubspot.amFromCompanyOwner", target: { scope: "global" }, value: true, reason: "AM is the company owner" });
    expect((await saveSetting(on, deps)).status).toBe(201);
    await runCheck(deps);
    expect(await byName(deps, "Aussie Buckets")).toMatchObject({ accountManager: "Joe Romeo" });
  });
});

describe("scenario 6: a missed webhook is still caught", () => {
  it("a dropped webhook changes nothing until the 15-minute check, which logs it From HubSpot", async () => {
    const { deps } = await world();
    const out = await portal(deps, { action: "update_deal", dealId: dealOf("easyaml.com", "linkedin"), budget: 1500, webhook: "drop" });
    expect(out).toEqual({ webhook: "dropped" });
    let c = await byName(deps, "easyaml.com");
    expect((await dealsOf(deps, c)).find((d) => d.channel === "linkedin")!.monthlyBudget).toBe(1200);

    expect((await checkNow(post("/api/hubspot/check"), deps)).status).toBe(201);
    c = await byName(deps, "easyaml.com");
    expect((await dealsOf(deps, c)).find((d) => d.channel === "linkedin")!.monthlyBudget).toBe(1500);
    // Ticket #14: the monthly budget follows the channel (logged too), so find the LinkedIn line.
    const e = (await deps.changeLog.list({ clientIds: [c.id] })).find((x) => x.subject === "easyaml.com · LinkedIn");
    expect(e).toMatchObject({ source: "hubspot", subject: "easyaml.com · LinkedIn", scopeLabel: "Client Channel Budget", before: 1200, after: 1500, reason: "From HubSpot (15-minute check)" });
  });

  it("the check reads only fake HubSpot in test mode", async () => {
    const { deps } = await world();
    await runCheck(deps);
    expect(deps.network).toEqual([]);
  });
});

describe("mute alerts until a date (app only)", () => {
  it("an Editor mutes a client; alerts stay quiet up to and including that date; it is logged with the reason", async () => {
    const { deps } = await world();
    const editor = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    const viewer = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
    const c = await byName(deps, "MUJI");
    deps.signInAs(viewer);
    expect((await setMute(post("/api/clients/mute", { clientId: c.id, until: "2026-12-18", reason: "Site down" }), deps)).status).toBe(403);
    deps.signInAs(editor);
    expect((await setMute(post("/api/clients/mute", { clientId: c.id, until: "2026-12-18", reason: "" }), deps)).status).toBe(400);
    expect((await setMute(post("/api/clients/mute", { clientId: c.id, until: "2026-12-18", reason: "Site down" }), deps)).status).toBe(201);
    const muted = await byName(deps, "MUJI");
    const meta = (await dealsOf(deps, muted)).find((d) => d.channel === "meta")!;
    expect(lineState(muted, meta, { today: "2026-12-18" })).toMatchObject({ paced: true, alerted: false });
    expect(lineState(muted, meta, { today: "2026-12-19" })).toMatchObject({ paced: true, alerted: true });
    expect((await deps.changeLog.list({ clientIds: [c.id] }))[0]).toMatchObject({ source: "app", scopeLabel: "Mute alerts until", after: "2026-12-18", reason: "Site down" });
  });

  it("a HubSpot sync never clears the mute", async () => {
    const { deps } = await world();
    const c = await byName(deps, "MUJI");
    await setMute(post("/api/clients/mute", { clientId: c.id, until: "2026-12-18", reason: "Site down" }), deps);
    await portal(deps, { action: "update_company", companyId: seed("MUJI").hubspotCompanyId, totalBudget: 11000 });
    expect(await byName(deps, "MUJI")).toMatchObject({ muteUntil: "2026-12-18", totalBudget: 11000 });
  });
});

describe("the webhook endpoint", () => {
  const secret = "test-client-secret";
  const sign = (body: string, ts: string, url = "https://app.example/api/hubspot/webhook") => signatureV3(secret, "POST", url, body, ts);

  it("accepts HubSpot's v3 signature and refuses a wrong, missing or old one", () => {
    const body = JSON.stringify([{ subscriptionType: "deal.propertyChange", objectId: 1 }]);
    const now = Date.parse("2026-12-15T00:00:00Z");
    const ts = String(now);
    const base = { secret, method: "POST", uri: "https://app.example/api/hubspot/webhook", body, timestamp: ts, now };
    expect(verifySignature({ ...base, signature: sign(body, ts) })).toBe(true);
    expect(verifySignature({ ...base, signature: sign(body + " ", ts) })).toBe(false);
    expect(verifySignature({ ...base, signature: null })).toBe(false);
    expect(verifySignature({ ...base, signature: sign(body, ts), now: now + 6 * 60_000 })).toBe(false);
  });

  it("refuses unsigned requests", async () => {
    process.env.HUBSPOT_CLIENT_SECRET = secret;
    const { deps } = await world();
    const res = await handleWebhook(new Request("https://app.example/api/hubspot/webhook", { method: "POST", body: "[]" }), deps);
    expect(res.status).toBe(401);
    delete process.env.HUBSPOT_CLIENT_SECRET;
  });

  it("works out the companies and deals a batch of events touches", () => {
    expect(
      affected([
        { subscriptionType: "company.creation", objectId: 11 },
        { subscriptionType: "deal.propertyChange", objectId: 21 },
        { subscriptionType: "deal.deletion", objectId: 22 },
        { subscriptionType: "company.merge", primaryObjectId: 12, mergedObjectIds: [13] },
        { subscriptionType: "deal.associationChange", fromObjectId: 23, toObjectId: 14, associationType: "DEAL_TO_COMPANY" },
        { subscriptionType: "object.creation", objectTypeId: "0-3", objectId: 24 },
      ]),
    ).toEqual({ companyIds: ["11", "12", "13", "14"], dealIds: ["21", "22", "23", "24"] });
  });

  it("while test mode is on, a real webhook is acknowledged but changes nothing", async () => {
    process.env.HUBSPOT_CLIENT_SECRET = secret;
    const { deps } = await world();
    const body = JSON.stringify([{ subscriptionType: "company.deletion", objectId: Number(seed("MUJI").hubspotCompanyId) }]);
    const ts = String(Date.now());
    const url = "https://app.example/api/hubspot/webhook";
    const res = await handleWebhook(
      new Request(url, { method: "POST", body, headers: { "x-hubspot-request-timestamp": ts, "x-hubspot-signature-v3": sign(body, ts, url) } }),
      deps,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ applied: false });
    expect((await byName(deps, "MUJI")).removedInHubspotAt).toBeNull();
    delete process.env.HUBSPOT_CLIENT_SECRET;
  });
});
