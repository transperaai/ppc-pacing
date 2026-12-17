// Ticket #13 · F-06, F-09, F-10 · AC-15: a budget change in the app reaches HubSpot safely.
// The done scenarios and the 10 seeded edits, end to end on the seed: the Edit budget
// save endpoint, the fake HubSpot portal (which keeps the app's writes), the HubSpot
// sync and the pacing engine.
import { describe, expect, it } from "vitest";
import { DEAL_PROPS, COMPANY_PROPS } from "@/lib/hubspot/fields";
import { isBigChange, linesForEdit, splitLine, type EditLine } from "@/lib/budget-edit";
import { SEED } from "@/lib/test-mode/seed";
import { applyDueEdits, editWorld, retryBudgetEdit, saveBudgetEdit } from "@/server/budget/edit";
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
  const shrishti = deps.seed({ email: "shrishti@aperitif.agency", role: "editor" });
  await deps.users.update(shrishti.id, { name: "Shrishti" });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  await deps.settingsStore.save({ key: "hubspot.writeBackOff", target: { scope: "global" }, value: !o.writeBack, actor: { id: joe.id, name: "Joe" }, reason: "test", subject: "HubSpot write-back off", scopeLabel: "Everyone", clientId: null });
  deps.signInAs((await deps.users.findById(shrishti.id))!);
  return { deps, joe, shrishti };
}
type W = Awaited<ReturnType<typeof world>>["deps"];

/** What the form opens with: the client total and every channel's budget, as the app has them now. */
async function form(deps: W, client: string) {
  const c = (await deps.clients.list()).find((x) => x.name === client)!;
  const w = await editWorld(deps, c);
  return { c, w, base: { total: c.totalBudget ?? null, deals: w.deals.map((d) => ({ dealId: d.id, budget: d.monthlyBudget })) }, deal: (ch: string) => w.deals.find((d) => d.channel === ch)! };
}

const oneLine = (amount: number): EditLine[] => [{ start: "2026-12-01", end: "2026-12-31", amount, plannedBefore: 0 }];

async function channelSave(deps: W, client: string, ch: string, amount: number, extra: Partial<{ reason: string; retype: string; clientApproved: boolean; lines: EditLine[] }> = {}) {
  const f = await form(deps, client);
  const d = f.w.ctx.deals.find((x) => x.id === f.deal(ch).id)!;
  const lines = extra.lines ?? [{ ...d.lines[0], amount }];
  return saveBudgetEdit(
    post("/api/budget/edit", { clientId: f.c.id, mode: "channel", dealId: d.id, lines, reason: extra.reason ?? "Client increased December spend", retype: extra.retype ?? String(amount), clientApproved: extra.clientApproved ?? false, base: f.base }),
    deps,
  );
}

const portalValue = async (deps: W, type: "deal" | "company", id: string) => (await deps.testPortal.list()).find((o) => o.type === type && o.id === id)!.properties[type === "deal" ? DEAL_PROPS.budget : COMPANY_PROPS.totalBudget];

describe("Story 1 · change a budget in the app and HubSpot says the same", () => {
  it("scenario 1: Save needs a reason and the retyped amount", async () => {
    const { deps } = await world();
    let res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600, { reason: "  " });
    expect(res.status).toBe(400);
    expect((await res.json()).errors.reason).toBe("Add a reason.");
    res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600, { retype: "" });
    expect((await res.json()).errors.retype).toBe("Type $6,600 to confirm.");
    res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600, { retype: "6,060" });
    expect(res.status).toBe(400);
    expect(deps.records.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600, { retype: "6,600" });
    expect(res.status).toBe(201);
  });

  it("scenario 2: a big change (Medium: 75% and $3,000) also needs the client approved tick; $6,600 doesn't", async () => {
    const { deps } = await world();
    expect(isBigChange("medium", 6000, 10500)).toBe(true);
    expect(isBigChange("medium", 6000, 6600)).toBe(false);
    expect(isBigChange("medium", 6000, 8999)).toBe(false); // 50%, $2,999: neither
    expect(isBigChange("large", 15000, 23000)).toBe(true);
    expect(isBigChange("small", 2000, 2999)).toBe(false); // $999 is under $1,000
    let res = await channelSave(deps, "Aussie Buckets", "google_ads", 10500);
    expect((await res.json()).errors.approved).toBe("Tick to confirm the client approved it.");
    res = await channelSave(deps, "Aussie Buckets", "google_ads", 10500, { clientApproved: true });
    expect(res.status).toBe(201);
  });

  it("scenario 3: write-back on: HubSpot gets $6,600 on the deal and $10,600 on the company, both read back, logged with the result", async () => {
    const { deps } = await world();
    const ab = seed("Aussie Buckets");
    const google = ab.deals.find((d) => d.channel === "google_ads")!;
    const res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ status: "written" });
    expect(await portalValue(deps, "deal", google.hubspotDealId)).toBe("6600.00");
    expect(await portalValue(deps, "company", ab.hubspotCompanyId)).toBe("10600.00");
    // Only Client Channel Budget and Client Total Budget are written; each is read back after.
    const writes = deps.records.calls.filter((c) => c.method === "PATCH");
    expect(writes.map((c) => Object.keys((c.requestBody as { properties: object }).properties))).toEqual([["client_total_budget"], ["client_channel_budget"]]);
    const after = deps.records.calls.slice(deps.records.calls.indexOf(writes.at(-1)!));
    expect(after.filter((c) => c.url.includes("batch/read")).length).toBeGreaterThanOrEqual(2);
    // The app takes the new budget; the change log has who, old, new, why and the HubSpot result.
    const deal = (await deps.deals.list()).find((d) => d.id === google.id)!;
    expect(deal.monthlyBudget).toBe(6600);
    expect((await deps.clients.get(ab.id))!.totalBudget).toBe(10600);
    const rows = (await deps.changeLog.list()).filter((e) => e.kind === "budget");
    expect(rows.map((r) => [r.scopeLabel, r.before, r.after, r.actorName, r.reason, r.hubspotResult])).toEqual(
      expect.arrayContaining([
        ["Client Channel Budget", 6000, 6600, "Shrishti", "Client increased December spend", "HubSpot: written"],
        ["Client Total Budget", 10000, 10600, "Shrishti", "Client increased December spend", "HubSpot: written"],
      ]),
    );
    // Mid-month: spend so far kept, the rest spread over the days left.
    const p = (await pacingWorld(deps)).clients.find((c) => c.client.id === ab.id)!.channels.find((c) => c.deal.id === google.id)!.pace.pacing!;
    expect(p.budget).toBe(6600);
    expect(p.daysLeft).toBe(17);
  });

  it("no echo loop: the check after the app's own write brings in no HubSpot change", async () => {
    const { deps, joe } = await world();
    await channelSave(deps, "Aussie Buckets", "google_ads", 6600);
    deps.signInAs(joe);
    expect((await checkNow(post("/api/hubspot/check"), deps)).status).toBe(201);
    expect((await deps.changeLog.list({ source: "hubspot" })).length).toBe(0);
  });
});

describe("Story 2 · two edits can't collide", () => {
  it("scenario 4: HubSpot changed while the form was open (webhook missed): blocked with the new value, nothing written", async () => {
    const { deps, joe } = await world();
    const google = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    const f = await form(deps, "Aussie Buckets");
    deps.signInAs(joe);
    await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: google.hubspotDealId, budget: 6200, webhook: "drop" }), deps);
    deps.signInAs((await deps.users.findByEmail("shrishti@aperitif.agency"))!);
    const d = f.w.ctx.deals.find((x) => x.id === google.id)!;
    const res = await saveBudgetEdit(post("/api/budget/edit", { clientId: f.c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: 6600 }], reason: "x", retype: "6600", clientApproved: false, base: f.base }), deps);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/^The Google Ads budget changed to \$6,200 in HubSpot while you were editing/);
    expect(deps.records.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    expect((await deps.changeLog.list()).filter((e) => e.kind === "budget")).toHaveLength(0);
  });

  it("scenario 4: HubSpot changed while the form was open and the webhook already brought it in: still says HubSpot", async () => {
    const { deps, joe } = await world();
    const google = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    const f = await form(deps, "Aussie Buckets");
    deps.signInAs(joe);
    await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: google.hubspotDealId, budget: 6800, webhook: "send" }), deps);
    deps.signInAs((await deps.users.findByEmail("shrishti@aperitif.agency"))!);
    const d = f.w.ctx.deals.find((x) => x.id === google.id)!;
    const res = await saveBudgetEdit(post("/api/budget/edit", { clientId: f.c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: 7000 }], reason: "x", retype: "7000", clientApproved: false, base: f.base }), deps);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/^The Google Ads budget changed to \$6,800 in HubSpot while you were editing/);
  });

  it("scenario 4: another person saved in the app while the form was open: blocked with their value", async () => {
    const { deps } = await world();
    const f = await form(deps, "Aussie Buckets");
    expect((await channelSave(deps, "Aussie Buckets", "google_ads", 6400)).status).toBe(201);
    const d = f.w.ctx.deals.find((x) => x.label === "Google Ads")!;
    const res = await saveBudgetEdit(post("/api/budget/edit", { clientId: f.c.id, mode: "channel", dealId: d.id, lines: [{ ...d.lines[0], amount: 6600 }], reason: "x", retype: "6600", clientApproved: false, base: f.base }), deps);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Google Ads budget changed to \$6,400 in the app/);
  });

  it("scenario 5: a channel with a big HubSpot change waiting can't be edited until it's decided", async () => {
    const { deps, joe } = await world();
    const google = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    deps.signInAs(joe);
    // Ticket #14's rule holds it: +75% and $4,500 on a Medium client.
    expect((await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: google.hubspotDealId, budget: 10500, webhook: "send" }), deps)).status).toBe(201);
    // Held: pacing stays on $6,000.
    expect((await deps.deals.list()).find((d) => d.id === google.id)!.monthlyBudget).toBe(6000);
    deps.signInAs((await deps.users.findByEmail("shrishti@aperitif.agency"))!);
    const res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ held: true });
    // The same client's other channels, and other clients, can still be edited.
    expect((await channelSave(deps, "Aussie Buckets", "meta", 3300)).status).toBe(201);
    expect((await channelSave(deps, "MUJI", "meta", 5200)).status).toBe(201);
  });
});

describe("Dated lines and write-back off (F-10, F-09)", () => {
  it("scenario 6: White & Co. Meta from 20 Dec at $4,000, write-back off: two lines, past days keep their plan, nothing written", async () => {
    const { deps } = await world({ writeBack: false });
    const wc = seed("White & Co.");
    const meta = wc.deals.find((d) => d.channel === "meta")!;
    const before = (await pacingWorld(deps)).clients.find((c) => c.client.id === wc.id)!.channels.find((c) => c.deal.id === meta.id)!.pace.pacing!;
    const f = await form(deps, "White & Co.");
    const d = f.w.ctx.deals.find((x) => x.id === meta.id)!;
    const split = splitLine(d.lines, "2026-12-20", "2026-12-15");
    expect(split.map((l) => [l.start, l.end])).toEqual([["2026-12-01", "2026-12-19"], ["2026-12-20", "2026-12-31"]]);
    expect(split[0].plannedBefore).toBe(before.expected); // 1–14 Dec keep their plan
    const lines = [split[0], { ...split[1], amount: 4000 }];
    const total = Math.round((split[0].amount + 4000) * 100) / 100;
    const res = await saveBudgetEdit(post("/api/budget/edit", { clientId: f.c.id, mode: "channel", dealId: d.id, lines, reason: "Wind-down plan from 20 Dec", retype: total.toFixed(2), clientApproved: false, base: f.base }), deps);
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
    expect(await res.json()).toMatchObject({ status: "not_written", message: "Saved in the app. Not written to HubSpot: write-back is off." });
    expect(deps.records.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    expect(await portalValue(deps, "deal", meta.hubspotDealId)).toBe("6000");
    const stored = await deps.budgetEdits.lines("2026-12-01");
    expect(stored.map((l) => [l.start, l.end, l.amount])).toEqual([["2026-12-01", "2026-12-19", split[0].amount], ["2026-12-20", "2026-12-31", 4000]]);
    const after = (await pacingWorld(deps)).clients.find((c) => c.client.id === wc.id)!.channels.find((c) => c.deal.id === meta.id)!.pace.pacing!;
    expect(after.budget).toBe(total);
    expect(after.expected).toBe(before.expected); // past days locked
    const row = (await deps.changeLog.list()).find((e) => e.scopeLabel === "Budget lines")!;
    expect(row.after).toBe("1–19 Dec $3,677.42, 20–31 Dec $4,000");
    expect(row.hubspotResult).toBe("Not written to HubSpot (write-back is off)");
  });

  it("write-back off: the 15-minute check keeps the app's value while HubSpot still has the old one", async () => {
    const { deps, joe } = await world({ writeBack: false });
    expect((await channelSave(deps, "Aussie Buckets", "google_ads", 6600)).status).toBe(201);
    deps.signInAs(joe);
    await checkNow(post("/api/hubspot/check"), deps);
    const google = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    expect((await deps.deals.list()).find((d) => d.id === google.id)!.monthlyBudget).toBe(6600);
    expect((await deps.changeLog.list({ source: "hubspot" })).length).toBe(0);
  });

  it("a line can't go below what was planned before today", () => {
    const lines = linesForEdit({ monthStart: "2026-12-01", monthEnd: "2026-12-31", today: "2026-12-15", budget: 6200, stored: null, planTo: (d) => 200 * Number(d.slice(8)) });
    expect(lines[0].plannedBefore).toBe(2800);
  });
});

describe("Whole client, future-dated, and the write HubSpot rejects", () => {
  it("whole client: $10,000 → $12,000 shared in proportion, must add up, written to every field", async () => {
    const { deps } = await world();
    const f = await form(deps, "Aussie Buckets");
    const ids = Object.fromEntries(f.w.deals.map((d) => [d.channel, d.id]));
    const body = (channels: Record<string, number>) => ({ clientId: f.c.id, mode: "client", total: 12000, channels: Object.entries(channels).map(([ch, amount]) => ({ dealId: ids[ch], amount })), startsOn: "2026-12-15", reason: "Client lifted December", retype: "12,000", clientApproved: false, base: f.base });
    let res = await saveBudgetEdit(post("/api/budget/edit", body({ google_ads: 7200, meta: 3600, microsoft: 1000 })), deps);
    expect((await res.json()).errors.left).toBe("$200 still to share between the channels.");
    res = await saveBudgetEdit(post("/api/budget/edit", body({ google_ads: 7200, meta: 3600, microsoft: 1200 })), deps);
    expect(res.status).toBe(201);
    expect((await deps.deals.list()).filter((d) => d.clientId === f.c.id).map((d) => d.monthlyBudget).sort()).toEqual([1200, 3600, 7200]);
    expect(deps.records.calls.filter((c) => c.method === "PATCH")).toHaveLength(4);
  });

  it("future-dated: held as Scheduled, nothing changes until its day, then written and applied", async () => {
    const { deps } = await world();
    const f = await form(deps, "Aussie Buckets");
    const ids = Object.fromEntries(f.w.deals.map((d) => [d.channel, d.id]));
    const res = await saveBudgetEdit(post("/api/budget/edit", { clientId: f.c.id, mode: "client", total: 11000, channels: [{ dealId: ids.google_ads, amount: 7000 }, { dealId: ids.meta, amount: 3000 }, { dealId: ids.microsoft, amount: 1000 }], startsOn: "2026-12-20", reason: "Boxing Day lift", retype: "11000", clientApproved: false, base: f.base }), deps);
    expect(await res.json()).toMatchObject({ status: "scheduled" });
    expect(deps.records.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    expect((await deps.clients.get(f.c.id))!.totalBudget).toBe(10000);
    expect(await applyDueEdits(deps, "2026-12-19")).toEqual({ applied: 0, cancelled: 0, failed: 0 });
    expect(await applyDueEdits(deps, "2026-12-20")).toEqual({ applied: 1, cancelled: 0, failed: 0 });
    expect((await deps.clients.get(f.c.id))!.totalBudget).toBe(11000);
    expect((await deps.budgetChanges.list("2026-12-01")).filter((c) => c.source === "app").map((c) => c.effectiveFrom)).toEqual(["2026-12-20"]);
    expect((await deps.budgetEdits.list())[0]).toMatchObject({ status: "written", resolvedFrom: "scheduled" });
  });

  it("the write HubSpot rejects: one out-of-sync alert, pacing keeps the last confirmed value; Retry writes it", async () => {
    const { deps, joe } = await world();
    const google = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    deps.signInAs(joe);
    await portalAction(post("/api/test-mode/hubspot", { action: "reject_writes", objectType: "deal", id: google.hubspotDealId, reject: true }), deps);
    const res = await channelSave(deps, "Aussie Buckets", "google_ads", 6600);
    expect(await res.json()).toMatchObject({ status: "failed" });
    expect((await deps.deals.list()).find((d) => d.id === google.id)!.monthlyBudget).toBe(6000);
    const alerts = await deps.alerts.list({ status: "open" });
    expect(alerts.filter((a) => a.type === "out_of_sync")).toHaveLength(1);
    expect(alerts.find((a) => a.type === "out_of_sync")!.detail).toMatch(/HubSpot refused the Google Ads Client Channel Budget \(403\)/);
    const failed = (await deps.budgetEdits.list({ statuses: ["failed"] }))[0];
    expect((await deps.changeLog.list()).filter((e) => e.kind === "budget").every((e) => e.hubspotResult === "HubSpot write failed")).toBe(true);
    await portalAction(post("/api/test-mode/hubspot", { action: "reject_writes", objectType: "deal", id: google.hubspotDealId, reject: false }), deps);
    const retry = await retryBudgetEdit(post("/api/budget/retry", { editId: failed.id }), deps);
    expect(retry.status).toBe(201);
    expect((await deps.deals.list()).find((d) => d.id === google.id)!.monthlyBudget).toBe(6600);
    expect((await deps.alerts.list({ status: "open" })).filter((a) => a.type === "out_of_sync")).toHaveLength(0);
    expect((await deps.budgetEdits.get(failed.id))!).toMatchObject({ status: "written", resolvedFrom: "failed" });
  });

  it("Viewers can't save a budget", async () => {
    const { deps } = await world();
    const v = deps.seed({ email: "viewer@aperitif.agency", role: "viewer" });
    deps.signInAs(v);
    expect((await saveBudgetEdit(post("/api/budget/edit", {}), deps)).status).toBe(403);
  });
});
