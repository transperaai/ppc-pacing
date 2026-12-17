// Ticket #15 · F-08, F-09 · AC-17, AC-19: the client total and channel budgets stay in step,
// and the nightly reconcile catches drift between the app and HubSpot without changing
// anything. End to end on the seed: the fake HubSpot portal, the HubSpot sync, Edit budget,
// the reconcile and the pacing engine.
import { describe, expect, it } from "vitest";
import { BUDGET_MISMATCH, RECONCILE_DRIFT, budgetMismatch, findDrift } from "@/lib/budget-check";
import { SEED } from "@/lib/test-mode/seed";
import { editWorld, retryBudgetEdit, saveBudgetEdit } from "@/server/budget/edit";
import { FORCED_RECONCILE_JOB, reconcileNow, runReconcile, scheduledReconcile, WRITE_CHECK_JOB } from "@/server/budget/reconcile";
import { checkNow, portalAction } from "@/server/hubspot/handlers";
import { pacingWorld } from "@/server/pacing";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;

async function world(o: { writeBack: boolean } = { writeBack: true }) {
  const deps = memoryDeps({ testMode: true });
  const wendlley = deps.seed({ email: "wendlley@aperitif.agency", role: "editor" });
  await deps.users.update(wendlley.id, { name: "Wendlley" });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  await deps.settingsStore.save({ key: "hubspot.writeBackOff", target: { scope: "global" }, value: !o.writeBack, actor: { id: joe.id, name: "Joe" }, reason: "test", subject: "HubSpot write-back off", scopeLabel: "Everyone", clientId: null });
  return { deps, joe, wendlley };
}
type W = Awaited<ReturnType<typeof world>>["deps"];

const portal = (deps: W, body: Record<string, unknown>) => portalAction(post("/api/test-mode/hubspot", { webhook: "send", ...body }), deps);
const open = async (deps: W, type: string, clientId?: string) => (await deps.alerts.list({ status: "open", clientId })).filter((a) => a.type === type);
const client = async (deps: W, name: string) => (await deps.clients.list()).find((c) => c.name === name)!;

describe("Story 1 · the client total and the channels must add up (F-08, AC-17)", () => {
  it("scenario 1: a HubSpot total of $10,500 over $10,000 of channels raises one Budget mismatch tagging Shrishti; pacing stays on the channels", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    expect(await open(deps, BUDGET_MISMATCH)).toHaveLength(0); // the seed adds up everywhere
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10500 });
    const alerts = await open(deps, BUDGET_MISMATCH, ab.id);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ accountManager: "Shrishti", channel: null, title: "Client total and channels don't add up" });
    expect(alerts[0].detail).toMatch(/Client Total Budget is \$10,500; the channel budgets add up to \$10,000 \(\$500 less than the total\)\. Pacing uses the channel budgets\./);
    // The client page's figures.
    const c = await client(deps, "Aussie Buckets");
    expect(budgetMismatch(c, await deps.deals.list())).toEqual({ total: 10500, channels: 10000, gap: 500 });
    // Pacing stays on the channel budgets.
    const p = (await pacingWorld(deps)).clients.find((x) => x.client.id === ab.id)!;
    expect(p.channels.map((x) => x.pace.pacing?.budget).sort()).toEqual([1000, 3000, 6000]);
    // Still one alert after the 15-minute check and the nightly reconcile.
    await checkNow(post("/api/hubspot/check"), deps);
    await runReconcile(deps);
    expect(await open(deps, BUDGET_MISMATCH, ab.id)).toHaveLength(1);
    expect(await open(deps, BUDGET_MISMATCH)).toHaveLength(1);
  });

  it("channels over the total (from HubSpot) also alert, saying the channels are more", async () => {
    const { deps } = await world();
    const mu = seed("MUJI");
    const meta = mu.deals.find((d) => d.channel === "meta")!;
    await portal(deps, { action: "update_deal", dealId: meta.hubspotDealId, budget: 5600 });
    const [a] = await open(deps, BUDGET_MISMATCH, mu.id);
    expect(a.accountManager).toBe("Wendlley");
    expect(a.detail).toMatch(/Client Total Budget is \$10,000; the channel budgets add up to \$10,600 \(\$600 more than the total\)/);
  });

  it("a paused channel isn't counted, so pausing one out of the sum alerts; an ended client never does", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    const ms = ab.deals.find((d) => d.channel === "microsoft")!;
    await portal(deps, { action: "update_deal", dealId: ms.hubspotDealId, ppcStatus: "paused" });
    expect((await open(deps, BUDGET_MISMATCH, ab.id))[0].detail).toMatch(/add up to \$9,000/);
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, ppcStatus: "ended" });
    expect(await open(deps, BUDGET_MISMATCH, ab.id)).toHaveLength(0);
  });

  it("scenario 2: the total going back to $10,000 closes the alert", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10500 });
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10000 });
    expect(await open(deps, BUDGET_MISMATCH, ab.id)).toHaveLength(0);
    const all = (await deps.alerts.list({ clientId: ab.id })).filter((a) => a.type === BUDGET_MISMATCH);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ status: "closed", closedReason: "Client total and channel budgets match" });
  });

  it("scenario 2: a channel going up by $500 in HubSpot closes it too", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    const google = ab.deals.find((d) => d.channel === "google_ads")!;
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10500 });
    await portal(deps, { action: "update_deal", dealId: google.hubspotDealId, budget: 6500 });
    expect(await open(deps, BUDGET_MISMATCH, ab.id)).toHaveLength(0);
  });

  it("fixed from the app: Edit budget → Whole client giving Google the $500 closes it", async () => {
    const { deps, wendlley } = await world();
    const ab = seed("Aussie Buckets");
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10500 });
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const c = await client(deps, "Aussie Buckets");
    const w = await editWorld(deps, c);
    const channels = w.deals.map((d) => ({ dealId: d.id, amount: d.channel === "google_ads" ? 6500 : d.monthlyBudget }));
    const res = await saveBudgetEdit(
      post("/api/budget/edit", { clientId: c.id, mode: "client", total: 10500, channels, reason: "Give Google the unallocated $500", retype: "10500", clientApproved: false, base: { total: 10500, deals: w.deals.map((d) => ({ dealId: d.id, budget: d.monthlyBudget })) } }),
      deps,
    );
    expect(await res.json()).toMatchObject({ status: "written" });
    expect(await open(deps, BUDGET_MISMATCH, ab.id)).toHaveLength(0);
  });

  it("figures moving while still apart: the alert shows the new figures (still one open)", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10500 });
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 11000 });
    const now = await open(deps, BUDGET_MISMATCH, ab.id);
    expect(now).toHaveLength(1);
    expect(now[0].detail).toMatch(/\$11,000/);
  });
});

describe("Story 2 · the nightly reconcile finds drift and never fixes it (F-09, AC-19)", () => {
  it("scenario 3: the app has MUJI Meta $5,000, HubSpot $5,200: one out-of-sync alert names MUJI, Meta, Client Channel Budget and both values; nothing changes", async () => {
    const { deps, joe } = await world();
    const mu = seed("MUJI");
    const meta = mu.deals.find((d) => d.channel === "meta")!;
    deps.signInAs(joe);
    expect((await portal(deps, { action: "make_drift", objectType: "deal", id: meta.hubspotDealId, budget: 5200 })).status).toBe(201);
    // The 15-minute check doesn't pull the drift in: the app keeps its value.
    await checkNow(post("/api/hubspot/check"), deps);
    expect((await deps.deals.list()).find((d) => d.id === meta.id)!.monthlyBudget).toBe(5000);
    expect(await open(deps, RECONCILE_DRIFT)).toHaveLength(0); // only a reconcile reports drift

    const before = { clients: await deps.clients.list(), deals: await deps.deals.list(), portal: await deps.testPortal.list() };
    const patches = deps.records.calls.filter((c) => c.method === "PATCH").length;
    const res = await reconcileNow(post("/api/hubspot/reconcile"), deps);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ job: FORCED_RECONCILE_JOB, result: "succeeded" });

    const alerts = await open(deps, RECONCILE_DRIFT);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ clientId: mu.id, channel: "meta", accountManager: "Wendlley", title: "Out of sync with HubSpot: MUJI, Meta" });
    expect(alerts[0].detail).toMatch(/^Client Channel Budget: the app has \$5,000, HubSpot has \$5,200\. Found by the HubSpot reconcile; neither value was changed\./);
    // Reconcile changes nothing, on either side.
    expect(await deps.clients.list()).toEqual(before.clients);
    expect(await deps.deals.list()).toEqual(before.deals);
    expect(await deps.testPortal.list()).toEqual(before.portal);
    expect(deps.records.calls.filter((c) => c.method === "PATCH").length).toBe(patches);
    // Run again: still one alert, not a second.
    await runReconcile(deps);
    expect(await open(deps, RECONCILE_DRIFT)).toHaveLength(1);
  });

  it("drift on the client total and on a deal stage is found too; once they match again, the next run closes the alert", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    await portal(deps, { action: "make_drift", objectType: "company", id: ab.hubspotCompanyId, budget: 9000 });
    await runReconcile(deps);
    const [a] = await open(deps, RECONCILE_DRIFT, ab.id);
    expect(a).toMatchObject({ channel: null, title: "Out of sync with HubSpot: Aussie Buckets", accountManager: "Shrishti" });
    expect(a.detail).toMatch(/^Client Total Budget: the app has \$10,000, HubSpot has \$9,000\./);
    // Someone puts HubSpot back: the next night closes it.
    await portal(deps, { action: "update_company", companyId: ab.hubspotCompanyId, totalBudget: 10000, webhook: "drop" });
    await runReconcile(deps);
    expect(await open(deps, RECONCILE_DRIFT)).toHaveLength(0);
  });

  it("findDrift: a stage that differs, a deal gone from the pipeline, and held or mid-write values are left out", () => {
    const c = { id: "c1", name: "Co", sizeBand: null, channels: [], isTest: true, accountManager: "Sophie", totalBudget: 1000, currency: "AUD", hubspotCompanyId: "H1", ppcStatus: "active" as const, muteUntil: null, removedInHubspotAt: null, removedReason: null, mergedInto: null };
    const d = (id: string, hs: string, ch: "meta" | "google_ads", budget: number) => ({ id, clientId: "c1", hubspotDealId: hs, dealName: id, channel: ch, monthlyBudget: budget, ppcStatus: "active" as const, isTest: true });
    const snapshot = {
      scope: "all" as const,
      companies: [{ id: "H1", properties: { client_total_budget: "1000" } }],
      missingCompanyIds: [],
      deals: [{ id: "D1", companyId: "H1", properties: { dealstage: "paused", client_channel_budget: "700" } }],
      goneDealIds: [],
    };
    const base = { snapshot, clients: [c], deals: [d("d1", "D1", "meta", 600), d("d2", "D2", "google_ads", 400)], stages: { won: "active" as const, paused: "paused" as const }, heldDealIds: new Set<string>(), heldTotalClientIds: new Set<string>(), writing: new Set<string>() };
    expect(findDrift(base).map((x) => [x.channelLabel, x.field, x.app, x.hubspot])).toEqual([
      ["Meta", "Deal stage", "Active", "Paused"],
      ["Meta", "Client Channel Budget", "$600", "$700"],
      ["Google Ads", "Deal stage", "Active", "Not in the Performance Pipeline"],
    ]);
    expect(findDrift({ ...base, heldDealIds: new Set(["d1"]) }).map((x) => x.field)).toEqual(["Deal stage", "Deal stage"]);
    expect(findDrift({ ...base, writing: new Set(["deal:D1"]) }).map((x) => x.field)).toEqual(["Deal stage", "Deal stage"]);
  });

  it("a save made with write-back off shows up the next morning: the app has the new value, HubSpot the old", async () => {
    const { deps, wendlley } = await world({ writeBack: false });
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const c = await client(deps, "MUJI");
    const w = await editWorld(deps, c);
    const tiktok = w.ctx.deals.find((x) => x.label.startsWith("TikTok"))!;
    const res = await saveBudgetEdit(
      post("/api/budget/edit", { clientId: c.id, mode: "channel", dealId: tiktok.id, lines: [{ ...tiktok.lines[0], amount: 2700 }], reason: "x", retype: "2700", clientApproved: false, base: { total: c.totalBudget, deals: w.deals.map((d) => ({ dealId: d.id, budget: d.monthlyBudget })) } }),
      deps,
    );
    expect(res.status).toBe(201);
    await runReconcile(deps);
    const found = (await open(deps, RECONCILE_DRIFT, c.id)).map((a) => a.detail);
    expect(found).toEqual(expect.arrayContaining([expect.stringMatching(/^Client Total Budget: the app has \$10,200, HubSpot has \$10,000/), expect.stringMatching(/^Client Channel Budget: the app has \$2,700, HubSpot has \$2,500/)]));
  });

  it("scenario 4: HubSpot rejects Wendlley's save: one out-of-sync alert with the reason, pacing keeps $6,000; the half that HubSpot took shows next morning; Retry settles both", async () => {
    const { deps, joe, wendlley } = await world();
    const bcr = seed("Bargain Car Rentals");
    const meta = bcr.deals.find((d) => d.channel === "meta")!;
    deps.signInAs(joe);
    await portalAction(post("/api/test-mode/hubspot", { action: "reject_writes", objectType: "deal", id: meta.hubspotDealId, reject: true }), deps);
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const c = await client(deps, "Bargain Car Rentals");
    const w = await editWorld(deps, c);
    const d = w.ctx.deals.find((x) => x.id === meta.id)!;
    const res = await saveBudgetEdit(
      post("/api/budget/edit", { clientId: c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: 6500 }], reason: "x", retype: "6500", clientApproved: false, base: { total: c.totalBudget, deals: w.deals.map((x) => ({ dealId: x.id, budget: x.monthlyBudget })) } }),
      deps,
    );
    expect(await res.json()).toMatchObject({ status: "failed" });
    const fails = await open(deps, "out_of_sync", bcr.id);
    expect(fails).toHaveLength(1);
    expect((await deps.deals.list()).find((x) => x.id === meta.id)!.monthlyBudget).toBe(6000);
    // HubSpot took the company total but refused the deal: the check straight after the write names that half (PR 48).
    expect((await open(deps, RECONCILE_DRIFT, bcr.id)).map((a) => a.detail)).toEqual([expect.stringMatching(/^Client Total Budget: the app has \$24,000, HubSpot has \$24,500\./)]);
    expect((await deps.runs.list(5))[0]).toMatchObject({ job: WRITE_CHECK_JOB, result: "succeeded" });
    deps.signInAs(joe);
    await runReconcile(deps);
    expect(await open(deps, "out_of_sync", bcr.id)).toHaveLength(1);
    expect(await open(deps, RECONCILE_DRIFT, bcr.id)).toHaveLength(1); // the nightly run finds the same, still one alert
    // HubSpot takes writes again; Retry writes both, and both alerts close.
    await portalAction(post("/api/test-mode/hubspot", { action: "reject_writes", objectType: "deal", id: meta.hubspotDealId, reject: false }), deps);
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const failed = (await deps.budgetEdits.list({ statuses: ["failed"] }))[0];
    expect((await retryBudgetEdit(post("/api/budget/retry", { editId: failed.id }), deps)).status).toBe(201);
    expect(await open(deps, "out_of_sync", bcr.id)).toHaveLength(0);
    expect(await open(deps, RECONCILE_DRIFT, bcr.id)).toHaveLength(0);
  });

  it("a save that HubSpot takes is checked straight after: other drift on the client stays open, only what matches again closes", async () => {
    const { deps, wendlley } = await world();
    const mu = seed("MUJI");
    const meta = mu.deals.find((d) => d.channel === "meta")!;
    const google = mu.deals.find((d) => d.channel === "google_ads")!;
    await portal(deps, { action: "make_drift", objectType: "deal", id: meta.hubspotDealId, budget: 5200 });
    await portal(deps, { action: "make_drift", objectType: "deal", id: google.hubspotDealId, budget: (google.monthlyBudget ?? 0) + 100 });
    await runReconcile(deps);
    expect(await open(deps, RECONCILE_DRIFT, mu.id)).toHaveLength(2);
    // Wendlley sets Meta to HubSpot's $5,200 in the app; HubSpot's Google drift is untouched.
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const c = await client(deps, "MUJI");
    const w = await editWorld(deps, c);
    const d = w.ctx.deals.find((x) => x.id === meta.id)!;
    const res = await saveBudgetEdit(
      post("/api/budget/edit", { clientId: c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: 5200 }], reason: "match HubSpot", retype: "5200", clientApproved: false, base: { total: c.totalBudget, deals: w.deals.map((x) => ({ dealId: x.id, budget: x.monthlyBudget })) } }),
      deps,
    );
    const body = await res.json();
    expect(body.status).toBe("written");
    expect(body.message).toMatch(/the check after the save found the app and HubSpot still differ/);
    const left = await open(deps, RECONCILE_DRIFT, mu.id);
    expect(left.map((a) => a.channel)).toEqual(["google_ads"]);
    expect((await deps.alerts.list({ status: "closed", clientId: mu.id })).filter((a) => a.type === RECONCILE_DRIFT && a.channel === "meta")).toHaveLength(1);
    expect((await deps.runs.list(5))[0]).toMatchObject({ job: WRITE_CHECK_JOB, result: "succeeded" });
  });

  it("if the check after a write can't reach HubSpot, the save still stands and its run is marked failed", async () => {
    const { deps, wendlley } = await world();
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    const c = await client(deps, "MUJI");
    const w = await editWorld(deps, c);
    const d = w.ctx.deals[0];
    // The write and its read-back go through; the whole-portal read after it fails.
    const real = deps.outbound.call.bind(deps.outbound);
    deps.outbound.call = (async (req, opts) => {
      if (/\/search/.test(req.url)) throw new Error("HubSpot is down");
      return real(req, opts);
    }) as typeof deps.outbound.call;
    const res = await saveBudgetEdit(
      post("/api/budget/edit", { clientId: c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: (d.budget ?? 0) + 100 }], reason: "x", retype: String((d.budget ?? 0) + 100), clientApproved: false, base: { total: c.totalBudget, deals: w.deals.map((x) => ({ dealId: x.id, budget: x.monthlyBudget })) } }),
      deps,
    );
    const body = await res.json();
    expect(body.status).toBe("written");
    expect(body.message).toMatch(/The check against HubSpot after the save couldn't run/);
    expect((await deps.runs.list(5))[0]).toMatchObject({ job: WRITE_CHECK_JOB, result: "failed" });
  });

  it("Force reconcile is for admins; editors and viewers can't run it", async () => {
    const { deps, wendlley } = await world();
    deps.signInAs((await deps.users.findById(wendlley.id))!);
    expect((await reconcileNow(post("/api/hubspot/reconcile"), deps)).status).toBe(403);
  });

  it("the 02:00 schedule needs the cron secret", async () => {
    const { deps } = await world();
    expect((await scheduledReconcile(new Request("http://test/api/cron/hubspot-reconcile"), deps)).status).toBe(401);
  });
});
