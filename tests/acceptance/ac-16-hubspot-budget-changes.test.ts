// Ticket #14 · F-07 · AC-16: budget changes made in HubSpot, small ones applied, big ones held.
// "Every seeded change just under / over the rule per band behaves as specified, including
// escalation timing and no echo loop." End to end on the seed: the fake HubSpot portal and its
// webhook, the HubSpot sync, Confirm / Keep old, the escalation check and the pacing engine.
import { describe, expect, it } from "vitest";
import { HUBSPOT_CHANGE_HELD } from "@/lib/budget-check";
import { COMPANY_PROPS, DEAL_PROPS } from "@/lib/hubspot/fields";
import { appValuesFor, sizeBandFor } from "@/lib/hubspot-changes";
import { SEED } from "@/lib/test-mode/seed";
import { editWorld, saveBudgetEdit } from "@/server/budget/edit";
import { decideHeld, escalateHeld } from "@/server/budget/hubspot-changes";
import { checkNow, portalAction } from "@/server/hubspot/handlers";
import { pacingWorld } from "@/server/pacing";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;
const dealOf = (client: string, ch: string) => seed(client).deals.find((d) => d.channel === ch)!;

async function world(o: { writeBack: boolean } = { writeBack: true }) {
  const deps = memoryDeps({ testMode: true });
  const people: Record<string, string> = {};
  for (const [name, role, esc] of [["Shrishti", "editor", false], ["Sophie", "editor", true], ["Wendlley", "editor", true]] as const) {
    const u = deps.seed({ email: `${name.toLowerCase()}@aperitif.agency`, role });
    await deps.users.update(u.id, { name, slackUserId: `U${name.toUpperCase().padEnd(8, "X")}`, isEscalationContact: esc, isAccountManager: true });
    people[name] = u.id;
  }
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  await deps.settingsStore.save({ key: "hubspot.writeBackOff", target: { scope: "global" }, value: !o.writeBack, actor: { id: joe.id, name: "Joe" }, reason: "test", subject: "HubSpot write-back off", scopeLabel: "Everyone", clientId: null });
  const as = async (name: string) => deps.signInAs((await deps.users.findById(people[name]))!);
  return { deps, joe, as };
}
type W = Awaited<ReturnType<typeof world>>["deps"];

/** Someone changes a budget in (fake) HubSpot; the webhook arrives. */
const inHubspot = (deps: W, body: Record<string, unknown>) => portalAction(post("/api/test-mode/hubspot", { webhook: "send", ...body }), deps);
const setDeal = (deps: W, client: string, ch: string, budget: number) => inHubspot(deps, { action: "update_deal", dealId: dealOf(client, ch).hubspotDealId, budget });
const appDeal = async (deps: W, client: string, ch: string) => (await deps.deals.list()).find((d) => d.id === dealOf(client, ch).id)!;
const appClient = async (deps: W, name: string) => (await deps.clients.list()).find((c) => c.name === name)!;
const portalDeal = async (deps: W, client: string, ch: string) => Number((await deps.testPortal.list()).find((o) => o.type === "deal" && o.id === dealOf(client, ch).hubspotDealId)!.properties[DEAL_PROPS.budget]);
const portalTotal = async (deps: W, client: string) => Number((await deps.testPortal.list()).find((o) => o.type === "company" && o.id === seed(client).hubspotCompanyId)!.properties[COMPANY_PROPS.totalBudget]);
/** What reached Slack about budget changes, through the alert router (one #ppc-pacing channel; the prototype's Budget-alerts channel was folded in). */
const routerPosts = (deps: W) =>
  deps.records.calls.filter((c) => c.service === "router" && /\/v1\/(alerts|messages)$/.test(c.url) && (c.responseBody as { status?: string; ok?: boolean })?.status !== "suppressed");
const budgetSlack = (deps: W) =>
  routerPosts(deps)
    .filter((c) => /HubSpot|PPC Pacing \(Edit budget\)/.test(JSON.stringify(c.requestBody)))
    .map((c) => (c.responseBody as { text?: string }).text ?? (c.requestBody as { text: string }).text);
const dms = (deps: W) => deps.records.calls.filter((c) => c.service === "router" && c.url.endsWith("/v1/dm")).map((c) => c.requestBody as { users: string[]; text: string });
const waiting = async (deps: W) => deps.budgetEdits.held({ status: "waiting" });
const decide = (deps: W, body: Record<string, unknown>) => decideHeld(post("/api/budget/held", body), deps);
const hours = (deps: W, h: number) => {
  deps.records.clock.now = new Date(deps.records.clock.now.getTime() + h * 3_600_000);
};

describe("Story 1 · small HubSpot changes flow through, big ones wait for the AM", () => {
  it("scenario 1: Aussie Buckets (Medium) Google $6,000 → $7,200 in HubSpot: applied, logged from HubSpot, FYI in budget-alerts tags Shrishti", async () => {
    const { deps } = await world();
    expect((await setDeal(deps, "Aussie Buckets", "google_ads", 7200)).status).toBe(201);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(7200);
    // Edit budget's rule: the monthly budget moves by the same $1,200, and HubSpot is told.
    expect((await appClient(deps, "Aussie Buckets")).totalBudget).toBe(11200);
    expect(await portalTotal(deps, "Aussie Buckets")).toBe(11200);
    expect(await waiting(deps)).toHaveLength(0);
    const log = await deps.changeLog.list({ clientIds: [seed("Aussie Buckets").id] });
    expect(log.find((e) => e.subject === "Aussie Buckets · Google Ads")).toMatchObject({ source: "hubspot", before: 6000, after: 7200, reason: "From HubSpot (webhook)" });
    expect(log.find((e) => e.scopeLabel === "Client Total Budget")).toMatchObject({ source: "system", before: 10000, after: 11200 });
    const [fyi] = budgetSlack(deps);
    expect(fyi).toMatch(/🟢 \*HubSpot budget change applied\* · Aussie Buckets\n<@USHRISHTI>\n/);
    expect(fyi).toContain("Google Ads $6,000 → $7,200 (+20%) in HubSpot. A small change, so it's applied and pacing uses it from today.");
    expect(fyi).toContain("The monthly budget moves to match: $10,000 → $11,200.");
    // Pacing uses it from today.
    const p = (await pacingWorld(deps)).clients.find((x) => x.client.id === seed("Aussie Buckets").id)!;
    expect(p.channels.find((x) => x.deal.channel === "google_ads")!.pace.pacing?.budget).toBe(7200);
  });

  it("scenario 2: the same channel to $10,500 (+75%, $4,500) is held: pacing stays on $6,000, an alert tags Shrishti, Budget changes lists it", async () => {
    const { deps } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(6000);
    expect((await appClient(deps, "Aussie Buckets")).totalBudget).toBe(10000);
    const [h] = await waiting(deps);
    expect(h).toMatchObject({ field: "channel", oldValue: 6000, newValue: 10500, conflictEditId: null });
    const [alert] = (await deps.alerts.list({ status: "open", clientId: seed("Aussie Buckets").id })).filter((a) => a.type === HUBSPOT_CHANGE_HELD);
    expect(alert).toMatchObject({ channel: "google_ads", accountManager: "Shrishti", title: "Big HubSpot change waiting: Aussie Buckets · Google Ads" });
    const held = budgetSlack(deps)[0];
    expect(held).toMatch(/🟠 \*Big HubSpot budget change waiting · Aussie Buckets · Google Ads\*\n<@USHRISHTI>\n/);
    expect(held).toContain("HubSpot changed the budget *$6,000 → $10,500 (+75%)*");
    expect(held).toContain("Pacing stays on $6,000 until someone confirms it or keeps the old amount.");
    // Remember to change budgets in the app next time (Austin, 18 Dec).
    expect(held).toContain("💡 Next time, change budgets in PPC Pacing (Edit budget).");
    expect(held).toContain("|Confirm or keep in PPC Pacing>");
    const p = (await pacingWorld(deps)).clients.find((x) => x.client.id === seed("Aussie Buckets").id)!;
    expect(p.channels.find((x) => x.deal.channel === "google_ads")!.pace.pacing?.budget).toBe(6000);
    // The 15-minute check sees the same HubSpot value: still one held change, still $6,000, nothing new in Slack.
    await checkNow(post("/api/hubspot/check"), deps);
    expect(await waiting(deps)).toHaveLength(1);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(6000);
    expect(budgetSlack(deps)).toHaveLength(1);
  });

  it("Confirm needs a reason and $10,500 typed again; then pacing moves to $10,500 and the monthly budget to $14,500", async () => {
    const { deps, as } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    const [h] = await waiting(deps);
    await as("Shrishti");
    let res = await decide(deps, { heldId: h.id, action: "confirm", reason: " ", retype: "10500" });
    expect((await res.json()).errors.reason).toBe("Add a reason.");
    res = await decide(deps, { heldId: h.id, action: "confirm", reason: "Client approved on the call", retype: "10,050" });
    expect((await res.json()).errors.retype).toBe("Type $10,500 to confirm.");
    res = await decide(deps, { heldId: h.id, action: "confirm", reason: "Client approved on the call", retype: "10,500" });
    expect(res.status).toBe(201);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(10500);
    expect((await appClient(deps, "Aussie Buckets")).totalBudget).toBe(14500);
    expect(await portalTotal(deps, "Aussie Buckets")).toBe(14500);
    expect((await deps.budgetEdits.held()).find((x) => x.id === h.id)).toMatchObject({ status: "confirmed", resolvedBy: "Shrishti", reason: "Client approved on the call" });
    expect((await deps.alerts.list({ status: "open" })).filter((a) => a.type === HUBSPOT_CHANGE_HELD)).toHaveLength(0);
    // Deciding twice isn't possible.
    expect((await decide(deps, { heldId: h.id, action: "keep", reason: "x" })).status).toBe(409);
    // Viewers can't decide.
    const viewer = deps.seed({ email: "v@aperitif.agency", role: "viewer" });
    deps.signInAs(viewer);
    expect((await decide(deps, { heldId: h.id, action: "keep", reason: "x" })).status).toBe(403);
  });

  it("scenario 3: Keep $6,000 puts HubSpot's Google deal back to $6,000, logged, and no new change comes back (no echo loop)", async () => {
    const { deps, as } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    const [h] = await waiting(deps);
    await as("Shrishti");
    expect((await decide(deps, { heldId: h.id, action: "keep", reason: "" })).status).toBe(400);
    const res = await decide(deps, { heldId: h.id, action: "keep", reason: "Typo in HubSpot" });
    expect(res.status).toBe(201);
    expect(await portalDeal(deps, "Aussie Buckets", "google_ads")).toBe(6000);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(6000);
    const log = await deps.changeLog.list({ clientIds: [seed("Aussie Buckets").id] });
    expect(log[0]).toMatchObject({ source: "app", subject: "Aussie Buckets · Google Ads", before: 10500, after: 6000, hubspotResult: "HubSpot: set back to $6,000" });
    expect(log[0].reason).toMatch(/Kept \$6,000 instead of the HubSpot change to \$10,500: Typo in HubSpot/);
    // The webhook for the app's own write, and the 15-minute check, bring nothing new.
    const before = (await deps.changeLog.list({ clientIds: [seed("Aussie Buckets").id] })).length;
    await inHubspot(deps, { action: "update_deal", dealId: dealOf("Aussie Buckets", "google_ads").hubspotDealId, budget: 6000 }).catch(() => null);
    await checkNow(post("/api/hubspot/check"), deps);
    expect((await deps.changeLog.list({ clientIds: [seed("Aussie Buckets").id] })).length).toBe(before);
    expect((await deps.budgetEdits.held()).filter((x) => x.status === "waiting")).toHaveLength(0);
  });

  it("Keep old with write-back off: the app keeps $6,000, HubSpot keeps $10,500, and it isn't asked again", async () => {
    const { deps, as } = await world({ writeBack: false });
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    const [h] = await waiting(deps);
    await as("Shrishti");
    expect((await decide(deps, { heldId: h.id, action: "keep", reason: "Typo" })).status).toBe(201);
    expect(await portalDeal(deps, "Aussie Buckets", "google_ads")).toBe(10500);
    await checkNow(post("/api/hubspot/check"), deps);
    expect(await waiting(deps)).toHaveLength(0);
    expect((await appDeal(deps, "Aussie Buckets", "google_ads")).monthlyBudget).toBe(6000);
  });

  it("HubSpot set back to $6,000 by hand closes the waiting change; a newer HubSpot value replaces it", async () => {
    const { deps } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    await setDeal(deps, "Aussie Buckets", "google_ads", 11000);
    expect((await waiting(deps)).map((h) => h.newValue)).toEqual([11000]);
    await setDeal(deps, "Aussie Buckets", "google_ads", 6000);
    expect(await waiting(deps)).toHaveLength(0);
    expect((await deps.budgetEdits.held())[0]).toMatchObject({ status: "kept", resolvedBy: "HubSpot" });
  });

  it("AC-16: just under and just over the rule in every band (both the % and the $ must be reached)", async () => {
    // Small: 100% and $1,000. easyaml.com Google $2,000.
    // Medium: 75% and $3,000. Aussie Buckets Google $6,000.
    // Large: 50% and $5,000. Bargain Car Rentals Google $15,000.
    const cases: [string, number, boolean][] = [
      ["easyaml.com", 3999, false], // +99.95%, $1,999
      ["easyaml.com", 4000, true], // +100%, $2,000
      ["Aussie Buckets", 10499, false], // +74.98%, $4,499
      ["Aussie Buckets", 10500, true], // +75%, $4,500
      ["Bargain Car Rentals", 22499, false], // +49.99%, $7,499
      ["Bargain Car Rentals", 22500, true], // +50%, $7,500
    ];
    for (const [client, to, held] of cases) {
      const { deps } = await world();
      await setDeal(deps, client, "google_ads", to);
      expect({ client, to, held: (await waiting(deps)).length === 1 }).toEqual({ client, to, held });
      expect((await appDeal(deps, client, "google_ads")).monthlyBudget).toBe(held ? dealOf(client, "google_ads").monthlyBudget : to);
    }
    // A big % but under the $ floor is small: easyaml.com Microsoft $300 → $900 (+200%, $600).
    const { deps } = await world();
    await setDeal(deps, "easyaml.com", "microsoft", 900);
    expect(await waiting(deps)).toHaveLength(0);
    // Decreases count the same way: Bargain Car Rentals Google $15,000 → $7,500 (−50%, $7,500) is held.
    await setDeal(deps, "Bargain Car Rentals", "google_ads", 7500);
    expect(await waiting(deps)).toHaveLength(1);
  });

  it("a monthly-only change in HubSpot is shared across the channels in proportion; a big one is held", async () => {
    const { deps } = await world();
    await inHubspot(deps, { action: "update_company", companyId: seed("Aussie Buckets").hubspotCompanyId, totalBudget: 12000 });
    expect((await appClient(deps, "Aussie Buckets")).totalBudget).toBe(12000);
    const ab = (await deps.deals.list()).filter((d) => d.clientId === seed("Aussie Buckets").id).map((d) => [d.channel, d.monthlyBudget]);
    expect(Object.fromEntries(ab)).toEqual({ google_ads: 7200, meta: 3600, microsoft: 1200 });
    expect(await portalDeal(deps, "Aussie Buckets", "meta")).toBe(3600);
    await inHubspot(deps, { action: "update_company", companyId: seed("Aussie Buckets").hubspotCompanyId, totalBudget: 22000 });
    expect((await waiting(deps)).map((h) => [h.field, h.oldValue, h.newValue])).toEqual([["total", 12000, 22000]]);
    expect((await appClient(deps, "Aussie Buckets")).totalBudget).toBe(12000);
  });

  it("the size band follows the client total", () => {
    expect([sizeBandFor(4999), sizeBandFor(5000), sizeBandFor(20000), sizeBandFor(20001), sizeBandFor(null)]).toEqual(["small", "medium", "medium", "large", null]);
    const c = { id: "c", totalBudget: 10000 } as Parameters<typeof appValuesFor>[0];
    const d = (id: string, ch: string, b: number) => ({ id, clientId: "c", channel: ch, dealName: id, monthlyBudget: b, ppcStatus: "active" }) as Parameters<typeof appValuesFor>[1][number];
    expect(appValuesFor(c, [d("g", "google_ads", 6000), d("m", "meta", 4000)], [{ dealId: "g", before: 6000, after: 7200 }]).total).toEqual({ before: 10000, after: 11200 });
  });
});

describe("Story 2 · a held change that sits gets escalated", () => {
  it("scenario 4: at 24 h Sophie and Wendlley are tagged; a reminder follows every 3 days until it's decided", async () => {
    const { deps, as } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    expect(budgetSlack(deps)).toHaveLength(1);
    hours(deps, 23);
    expect(await escalateHeld(deps)).toEqual({ escalated: 0, reminded: 0 });
    hours(deps, 1);
    expect(await escalateHeld(deps)).toEqual({ escalated: 1, reminded: 0 });
    const esc = budgetSlack(deps).at(-1)!;
    expect(esc).toMatch(/🚨 \*Escalated: HubSpot change waiting 24 h · Aussie Buckets · Google Ads\*\n<@USHRISHTI>\n/);
    // The escalation contacts are told privately, not tagged in the channel (Austin, 18 Dec).
    expect(esc).not.toContain("<@USOPHIEXX>");
    expect(dms(deps)).toHaveLength(1);
    expect(dms(deps)[0].users.sort()).toEqual(["USOPHIEXX", "UWENDLLEY"]);
    expect(dms(deps)[0].text).toContain("Escalated to you:");
    const [alert] = (await deps.alerts.list({ status: "open" })).filter((a) => a.type === HUBSPOT_CHANGE_HELD);
    expect(alert.escalatedAt).not.toBeNull();
    // Every 15 minutes the check runs again: nothing more until 3 days later.
    hours(deps, 71);
    expect(await escalateHeld(deps)).toEqual({ escalated: 0, reminded: 0 });
    hours(deps, 1);
    expect(await escalateHeld(deps)).toEqual({ escalated: 0, reminded: 1 });
    expect(budgetSlack(deps).at(-1)).toMatch(/🔔 \*Still waiting 4 days: HubSpot budget change · Aussie Buckets · Google Ads\*/);
    hours(deps, 72);
    expect(await escalateHeld(deps)).toEqual({ escalated: 0, reminded: 1 });
    expect(budgetSlack(deps).at(-1)).toMatch(/Still waiting 7 days: HubSpot budget change/);
    expect(budgetSlack(deps)).toHaveLength(4); // held, escalated, 2 reminders: a week, four messages
    // Once decided, nothing more.
    await as("Shrishti");
    const [h] = await waiting(deps);
    await decide(deps, { heldId: h.id, action: "keep", reason: "Typo" });
    hours(deps, 24 * 7);
    expect(await escalateHeld(deps)).toEqual({ escalated: 0, reminded: 0 });
  });

  it("test mode time travel moves a held change forward a day, then three", async () => {
    const { deps } = await world();
    await setDeal(deps, "Aussie Buckets", "google_ads", 10500);
    expect(await (await inHubspot(deps, { action: "time_travel", hours: 24, webhook: undefined })).json()).toEqual({ escalated: 1, reminded: 0 });
    expect(await (await inHubspot(deps, { action: "time_travel", hours: 72, webhook: undefined })).json()).toEqual({ escalated: 0, reminded: 1 });
  });
});

describe("An emptied budget", () => {
  it("a channel budget emptied in HubSpot isn't held: the sync takes it, as #16's Budget missing expects", async () => {
    const { deps } = await world();
    await inHubspot(deps, { action: "update_deal", dealId: dealOf("Aussie Buckets", "microsoft").hubspotDealId, budget: null });
    expect(await waiting(deps)).toHaveLength(0);
    expect((await appDeal(deps, "Aussie Buckets", "microsoft")).monthlyBudget).toBeNull();
  });
});

describe("Conflicts with a scheduled change", () => {
  it("scenario 5: White & Co. Meta has $4,000 scheduled for 20 Dec; Meta to $6,300 in HubSpot (small) is held as a conflict so Sophie picks", async () => {
    const { deps, as, joe } = await world({ writeBack: false }); // as on the preview
    await as("Sophie");
    const c = await appClient(deps, "White & Co.");
    const w = await editWorld(deps, c);
    const channels = w.deals.map((d) => ({ dealId: d.id, amount: d.channel === "meta" ? 4000 : d.monthlyBudget }));
    const saved = await saveBudgetEdit(post("/api/budget/edit", { clientId: c.id, mode: "client", total: 13000, channels, startsOn: "2026-12-20", reason: "Meta down from the 20th", retype: "13000", clientApproved: false, base: { total: 15000, deals: w.deals.map((d) => ({ dealId: d.id, budget: d.monthlyBudget })) } }), deps);
    expect(await saved.json()).toMatchObject({ status: "scheduled" });
    deps.signInAs(joe); // Test HubSpot is for admins
    await setDeal(deps, "White & Co.", "meta", 6300); // +5%: small on its own
    const [h] = await waiting(deps);
    expect(h).toMatchObject({ oldValue: 6000, newValue: 6300 });
    expect(h.conflictEditId).not.toBeNull();
    expect((await appDeal(deps, "White & Co.", "meta")).monthlyBudget).toBe(6000);
    const [alert] = (await deps.alerts.list({ status: "open" })).filter((a) => a.type === HUBSPOT_CHANGE_HELD);
    expect(alert.title).toBe("Conflicts with a scheduled change: White & Co. · Meta");
    expect(budgetSlack(deps)[0]).toMatch(/clashes with a scheduled change · White &amp; Co\. · Meta\*\n<@USOPHIEXX>\n[\s\S]*scheduled for Sun 20 Dec \(\$4,000\)/);
    // Sophie picks HubSpot's: it applies and the scheduled change is cancelled.
    await as("Sophie");
    expect((await decide(deps, { heldId: h.id, action: "confirm", reason: "Client asked in HubSpot", retype: "6300" })).status).toBe(201);
    expect((await appDeal(deps, "White & Co.", "meta")).monthlyBudget).toBe(6300);
    expect((await deps.budgetEdits.get(h.conflictEditId!))!.status).toBe("cancelled");
    // HubSpot already holds $6,300, so a later HubSpot change back to $6,000 still comes through.
    deps.signInAs(joe);
    await setDeal(deps, "White & Co.", "meta", 6000);
    expect((await appDeal(deps, "White & Co.", "meta")).monthlyBudget).toBe(6000);
  });
});
