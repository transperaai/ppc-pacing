// Ticket #10 · F-15, F-04 · AC-06 (alerts), AC-18 (alerts): the alerts engine and the
// Alerts log's actions. The done scenarios run end to end on the seed (the morning load
// with fake Windsor, the test HubSpot portal), then the AC-06 cases just inside and just
// outside each alert's range run on the engine's plain functions.
import { describe, expect, it } from "vitest";
import { ALERT_TYPES, channelAlerts, isMineAlert, repeatsEachMorning, type ChannelAlertInput } from "@/lib/alerts";
import { DEFAULT_THRESHOLDS } from "@/lib/pacing";
import { channelPace } from "@/lib/pacing-view";
import { SEED } from "@/lib/test-mode/seed";
import { addDays } from "@/lib/windsor-load";
import { markAlertKnown, resolveAlert } from "@/server/alert-actions";
import type { Alert } from "@/server/deps";
import { portalAction } from "@/server/hubspot/handlers";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runLoadNow, runPacingScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;

async function world() {
  const deps = memoryDeps({ testMode: true });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  const shrishti = await named("shrishti@aperitif.agency", "editor", "Shrishti");
  const viewer = await named("viewer@aperitif.agency", "viewer", "Vic");
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  return { deps, joe, shrishti, viewer };
}
type World = Awaited<ReturnType<typeof world>>["deps"];

const scenario = async (deps: World, spend: string) => {
  const res = await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend }), deps);
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
};

const alertsFor = async (deps: World, client: string, channel: string, status?: Alert["status"]) =>
  (await deps.alerts.list(status ? { status } : {})).filter((a) => a.clientId === seed(client).id && a.channel === channel);

/** What reached Slack for this alert: the alert router's posts (ticket #11), each with the four lines it posted. */
const slackPosts = async (deps: World, ref: string) =>
  (await deps.outboundLog.list({ service: "router", limit: 500 }))
    .filter((c) => c.url.endsWith("/v1/alerts") && (c.requestBody as { ref?: string }).ref === ref && (c.responseBody as { status?: string }).status === "posted")
    .map((c) => ({ ...c, requestBody: { text: (c.responseBody as { text: string }).text } }));

describe("Story 1 · one alert per real problem, kept until it's fixed, quiet once Known", () => {
  it("scenario 1: Aussie Buckets Google at +18.1%, the load runs twice: exactly one Critical overspend alert, with a reference and a link", async () => {
    const { deps } = await world();
    await scenario(deps, "3200");
    await scenario(deps, "3200");
    const open = await alertsFor(deps, "Aussie Buckets", "google_ads");
    expect(open).toHaveLength(1);
    const [a] = open;
    expect(a.type).toBe("critical_overspend");
    expect(a.status).toBe("open");
    expect(a.ref).toMatch(/^PA-\d+$/);
    expect(a.route).toBe("immediate");
    expect(a.accountManager).toBe("Shrishti");
    expect(a.timesSeen).toBe(2);
    expect(a.detail).toBe("Spent $3,200 vs expected $2,709.68 (+18.1%); forecast $6,960.28 of $6,000.");
    // Sent once, straight away, tagging the AM, with the reference and the link to the client.
    const posts = await slackPosts(deps, a.ref);
    expect(posts).toHaveLength(1);
    const text = (posts[0].requestBody as { text: string }).text;
    expect(text).toContain("Critical overspend");
    expect(text).toContain("@Shrishti");
    expect(text).toContain(`/clients/${seed("Aussie Buckets").id}?tab=alerts&alert=${a.ref}#alert-${a.ref}`);
  });

  it("scenario 2: Shrishti marks it Known with a note: it moves to Known with her note and stops repeating until the status changes", async () => {
    const { deps, joe, shrishti } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    expect(repeatsEachMorning(a)).toBe(true);

    deps.signInAs(shrishti);
    const res = await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Client approved a push week", days: 3 }), deps);
    expect(res.status).toBe(200);
    const known = (await deps.alerts.get(a.id))!;
    expect(known.status).toBe("known");
    expect(known.knownNote).toBe("Client approved a push week");
    expect(known.knownBy).toBe("Shrishti");
    expect(repeatsEachMorning(known)).toBe(false);

    // Still critical on the next load: it stays Known, no new alert, no new Slack post.
    deps.signInAs(joe);
    await scenario(deps, "3200");
    const after = await alertsFor(deps, "Aussie Buckets", "google_ads");
    expect(after.filter((x) => x.status !== "closed")).toEqual([expect.objectContaining({ id: a.id, status: "known" })]);
    expect(await slackPosts(deps, a.ref)).toHaveLength(1);

    // The status changes (critical overspend → overpacing): the Known alert closes and the new status speaks up.
    await scenario(deps, "2900");
    const now = await alertsFor(deps, "Aussie Buckets", "google_ads");
    expect(now.find((x) => x.id === a.id)!.status).toBe("closed");
    expect(now.filter((x) => x.status === "open").map((x) => x.type)).toEqual(["overpacing"]);
  });

  it("scenario 3: spend comes back to −2% on the next load: the alert moves to Closed with the time it closed", async () => {
    const { deps } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    await scenario(deps, "2650");
    const closed = (await deps.alerts.get(a.id))!;
    expect(closed.status).toBe("closed");
    expect(closed.closedAt).toBeTruthy();
    expect(closed.closedBy).toBeNull();
    expect(closed.closedReason).toBe("Cleared on the load to 14 Dec: it's On track.");
    expect(await alertsFor(deps, "Aussie Buckets", "google_ads", "open")).toEqual([]);
  });

  it("a Known alert also closes itself once the issue clears", async () => {
    const { deps, joe, shrishti } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    deps.signInAs(shrishti);
    await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Push week", days: 1 }), deps);
    deps.signInAs(joe);
    await scenario(deps, "2650");
    expect((await deps.alerts.get(a.id))!.status).toBe("closed");
  });

  it("scenario 4 (AC-18): MUJI TikTok Paused and spending $80 yesterday: no pacing alert, one Spend with no budget alert tagging Wendlley", async () => {
    const { deps } = await world();
    const tiktok = seed("MUJI").deals.find((d) => d.channel === "tiktok")!;
    const res = await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: tiktok.hubspotDealId, ppcStatus: "paused", webhook: "send" }), deps);
    expect(res.status).toBe(201);
    await runDailyLoad(deps, { userId: null });
    await runDailyLoad(deps, { userId: null });
    const open = await alertsFor(deps, "MUJI", "tiktok", "open");
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ type: "no_budget", accountManager: "Wendlley", route: "immediate", detail: "$80 spent on 14 Dec while TikTok is Paused in HubSpot." });
    expect(open[0].ref).toMatch(/^PA-\d+$/);
  });

  it("scenario 5: White & Co. Meta spent in the 3 days before but $0 yesterday, with budget left: one Spend stopped alert tags Sophie", async () => {
    const { deps } = await world();
    await runDailyLoad(deps, { userId: null });
    const stopped = (await alertsFor(deps, "White & Co.", "meta", "open")).filter((a) => a.type === "spend_stopped");
    expect(stopped).toHaveLength(1);
    expect(stopped[0]).toMatchObject({ accountManager: "Sophie", route: "immediate" });
    expect(stopped[0].detail).toMatch(/^No spend on 14 Dec; \$3,610 budget left; spent \$[\d,.]+ on 13 Dec\.$/);
  });
});

describe("AC-06 · every seeded alert case opens exactly one alert with the right routing", () => {
  it("routes each type as in Annex A3", () => {
    expect(Object.fromEntries(Object.entries(ALERT_TYPES).map(([k, v]) => [k, v.route]))).toEqual({
      critical_overspend: "immediate",
      spend_stopped: "immediate",
      no_data: "immediate",
      no_budget: "immediate",
      critical_underpacing: "thread",
      overpacing: "summary",
      underpacing: "summary",
      unmapped: "summary",
      budget_missing: "summary",
    });
  });

  it("the normal seed: one alert per issue, every one with a reference, and a second load opens nothing new", async () => {
    const { deps } = await world();
    const first = await deps.alerts.list({ status: "open" });
    await runDailyLoad(deps, { userId: null });
    const second = await deps.alerts.list({ status: "open" });
    expect(second.map((a) => a.ref).sort()).toEqual(first.map((a) => a.ref).sort());
    const keys = second.map((a) => `${a.clientId}|${a.channel}|${a.accountId}|${a.type}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of second) expect(a.ref).toMatch(new RegExp(`^${ALERT_TYPES[a.type as keyof typeof ALERT_TYPES].prefix}-\\d+$`));
    const name = (id: string | null) => SEED.find((c) => c.id === id)?.name ?? "—";
    expect(second.map((a) => `${name(a.clientId)} ${a.channel} ${a.type}`).sort()).toEqual(
      [
        "— google_ads unmapped",
        "— google_ads unmapped",
        "— meta unmapped",
        "Aussie Buckets microsoft underpacing",
        "Bargain Car Rentals google_ads underpacing",
        "Bargain Car Rentals meta critical_overspend",
        "MUJI meta critical_overspend",
        "White & Co. meta spend_stopped",
        "White & Co. meta underpacing",
        "easyaml.com chatgpt critical_underpacing",
        "easyaml.com linkedin critical_underpacing",
      ].sort(),
    );
  });

  it("unmapped accounts: one alert each, closed once the account is linked", async () => {
    const { deps, joe } = await world();
    const um = (await deps.alerts.list({ status: "open" })).filter((a) => a.type === "unmapped");
    expect(um.map((a) => a.accountId).sort()).toEqual(["581-990-4410", "905-114-6620", "act_7712093345"]);
    expect(um.every((a) => a.clientId === null && a.route === "summary")).toBe(true);
    const deal = seed("Bargain Car Rentals").deals.find((d) => d.channel === "google_ads")!;
    await deps.linkedAccounts.link({ dealId: deal.id, connector: "google_ads", accountId: "581-990-4410", accountName: "Bargain Car Rentals NZ", linkedBy: joe.id });
    await runDailyLoad(deps, { userId: null });
    const nz = um.find((a) => a.accountId === "581-990-4410")!;
    expect((await deps.alerts.get(nz.id))!).toMatchObject({ status: "closed", closedReason: "Cleared: the account is linked to a channel deal." });
  });

  it("budget missing (raised on day 1 by the month rollover) closes once the channel has a budget", async () => {
    const { deps } = await world();
    const c = seed("Aussie Buckets");
    const { alert } = await deps.alerts.open({ type: "budget_missing", prefix: "BM", clientId: c.id, channel: "meta", accountManager: "Shrishti", title: "Budget missing on Meta", detail: "No budget", route: "summary", severity: "info", runId: null });
    await runDailyLoad(deps, { userId: null });
    expect((await deps.alerts.get(alert.id))!.status).toBe("closed");
  });

  it("figures out of date: the channel isn't judged, so its alerts stay as they are and No data opens", async () => {
    const { deps } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    const res = await runLoadNow(post("/api/runs/windsor-load", { response: "connection_failed" }), deps);
    expect(res.status).toBe(201);
    const open = await alertsFor(deps, "Aussie Buckets", "google_ads", "open");
    expect(open.map((x) => x.type).sort()).toEqual(["critical_overspend", "no_data"]);
    expect(open.find((x) => x.type === "critical_overspend")!.id).toBe(a.id);
  });

  it("a muted client raises nothing, and its open alerts close (AC-18)", async () => {
    const { deps, joe } = await world();
    const muji = seed("MUJI");
    expect(await alertsFor(deps, "MUJI", "meta", "open")).toHaveLength(1);
    await deps.hubspotSync.setMute({ clientId: muji.id, until: "2099-12-31", actor: { id: joe.id, name: "Joe" }, reason: "Site rebuild" });
    await runDailyLoad(deps, { userId: null });
    expect((await deps.alerts.list({ status: ["open", "known"] })).filter((a) => a.clientId === muji.id)).toEqual([]);
  });

  it("Resolve closes it now with who resolved it; if the issue is still there next load, a new alert opens", async () => {
    const { deps, joe, shrishti } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    deps.signInAs(shrishti);
    expect((await resolveAlert(post("/api/alerts/resolve", { id: a.id }), deps)).status).toBe(200);
    expect((await deps.alerts.get(a.id))!).toMatchObject({ status: "closed", closedBy: "Shrishti", closedReason: "Resolved by Shrishti." });
    deps.signInAs(joe);
    await scenario(deps, "3200");
    const open = await alertsFor(deps, "Aussie Buckets", "google_ads", "open");
    expect(open).toHaveLength(1);
    expect(open[0].ref).not.toBe(a.ref);
  });

  it("Mark known needs a note, and only Editors and Admins can mark known or resolve (AC-12)", async () => {
    const { deps, shrishti, viewer } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    deps.signInAs(viewer);
    expect((await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "x", days: 1 }), deps)).status).toBe(403);
    expect((await resolveAlert(post("/api/alerts/resolve", { id: a.id }), deps)).status).toBe(403);
    deps.signInAs(shrishti);
    const res = await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "   ", days: 1 }), deps);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("Add a note: why it's known.");
    const noDays = await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Push week", days: 2 }), deps);
    expect(noDays.status).toBe(400);
    expect(((await noDays.json()) as { error: string }).error).toBe("Choose when to remind you again.");
    expect((await deps.alerts.get(a.id))!.status).toBe("open");
  });
});

describe("Known never silences an alert for good (Austin's QA of PR 44, 17 Dec)", () => {
  const nextDays = (deps: World, n: number) => {
    deps.records.clock.now = new Date(deps.now().getTime() + n * 86_400_000);
  };

  it("Known with 'remind me in 1 day': quiet until that day, then back to Open and the AM is reminded; the 2nd reminder tags the escalation contacts too", async () => {
    const { deps, joe, shrishti } = await world();
    await deps.users.update(joe.id, { isEscalationContact: true, slackUserId: "U0JOE" });
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");

    deps.signInAs(shrishti);
    expect((await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Client approved a push week", days: 1 }), deps)).status).toBe(200);
    const known = (await deps.alerts.get(a.id))!;
    expect(known.status).toBe("known");
    expect(known.remindOn).toBe("2026-12-16");

    // Same day, still overspending: stays Known and quiet.
    deps.signInAs(joe);
    await scenario(deps, "3200");
    expect((await deps.alerts.get(a.id))!.status).toBe("known");
    expect(await slackPosts(deps, a.ref)).toHaveLength(1);

    // The next day, still there: back to Open, 1st reminder to the AM only.
    nextDays(deps, 1);
    await scenario(deps, "3200");
    const first = (await deps.alerts.get(a.id))!;
    expect(first).toMatchObject({ status: "open", reminders: 1, escalatedAt: null, remindOn: null });
    expect(first.knownNote).toBe("Client approved a push week");
    expect(repeatsEachMorning(first)).toBe(true);
    let posts = await slackPosts(deps, a.ref);
    expect(posts).toHaveLength(2);
    const texts = (ps: typeof posts) => ps.map((x) => (x.requestBody as { text: string }).text);
    let text = texts(posts).find((t) => t.includes("Reminder: still"))!;
    expect(text).toContain("Reminder: still critical overspend");
    expect(text).toContain("@Shrishti");
    expect(text).toContain("Marked known by Shrishti");
    expect(text).not.toContain("<@U0JOE>");
    // Still one alert for the problem: the reminder is the same alert, not a new one.
    expect((await alertsFor(deps, "Aussie Buckets", "google_ads")).filter((x) => x.status !== "closed")).toHaveLength(1);

    // Known again for 3 days; on day 3 it's still there: 2nd reminder, escalated.
    deps.signInAs(shrishti);
    expect((await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Waiting on the client", days: 3 }), deps)).status).toBe(200);
    deps.signInAs(joe);
    nextDays(deps, 2);
    await scenario(deps, "3200");
    expect((await deps.alerts.get(a.id))!.status).toBe("known");
    nextDays(deps, 1);
    await scenario(deps, "3200");
    const second = (await deps.alerts.get(a.id))!;
    expect(second).toMatchObject({ status: "open", reminders: 2 });
    expect(second.escalatedAt).toBeTruthy();
    posts = await slackPosts(deps, a.ref);
    expect(posts).toHaveLength(3);
    text = texts(posts).find((t) => t.includes("Escalated:"))!;
    expect(text).toContain("Escalated: still critical overspend after 2 reminders");
    expect(text).toContain("@Shrishti");
    // The escalation contacts are told privately (Austin, 18 Dec), not tagged in the channel.
    expect(text).not.toContain("<@U0JOE>");
    const dms = (await deps.outboundLog.list({ service: "router", limit: 500 })).filter((c) => c.url.endsWith("/v1/dm"));
    expect(dms).toHaveLength(1);
    expect((dms[0].requestBody as { users: string[] }).users).toEqual(["U0JOE"]);
    expect((dms[0].requestBody as { text: string }).text).toContain("Escalated to you:");

    // It's on the escalation contact's own list (Mine) as well as the AM's.
    expect(isMineAlert(second, { name: "Joe", isEscalationContact: true })).toBe(true);
    expect(isMineAlert(second, { name: "Shrishti", isEscalationContact: false })).toBe(true);
    expect(isMineAlert(first, { name: "Joe", isEscalationContact: true })).toBe(false);
  });

  it("a Known alert that's fixed before its reminder day closes on that load and no reminder is sent", async () => {
    const { deps, joe, shrishti } = await world();
    await scenario(deps, "3200");
    const [a] = await alertsFor(deps, "Aussie Buckets", "google_ads");
    deps.signInAs(shrishti);
    await markAlertKnown(post("/api/alerts/known", { id: a.id, note: "Push week", days: 1 }), deps);
    deps.signInAs(joe);
    nextDays(deps, 1);
    await scenario(deps, "2650");
    expect((await deps.alerts.get(a.id))!).toMatchObject({ status: "closed", reminders: 0 });
    expect(await slackPosts(deps, a.ref)).toHaveLength(1);
  });
});

// ---- The engine's cases just inside and just outside each range (AC-06) ----

/** A 31-day month of $3,100 ($100 a day): expected to 14 Dec is $1,400. `last7` is the spend a day over 8–14 Dec. */
function input(total: number, o: { last7?: number; budget?: number | null; yesterday?: number; prior?: number[]; paused?: boolean; muted?: boolean; stale?: boolean } = {}): ChannelAlertInput {
  const last7 = o.last7 ?? 100;
  const spend: Record<string, number> = {};
  for (let d = 1; d <= 14; d++) spend[`2026-12-${String(d).padStart(2, "0")}`] = d >= 8 ? last7 : (total - last7 * 7) / 7;
  if (o.yesterday !== undefined) {
    const diff = spend["2026-12-14"] - o.yesterday;
    spend["2026-12-14"] = o.yesterday;
    spend["2026-12-01"] += diff;
  }
  if (o.prior) o.prior.forEach((v, i) => {
    const d = addDays("2026-12-14", -(i + 1));
    spend["2026-12-01"] += spend[d] - v;
    spend[d] = v;
  });
  const budget = o.budget === undefined ? 3100 : o.budget;
  const pace = channelPace({
    today: "2026-12-15",
    budget,
    changes: [],
    spend,
    feed: { label: "Up to date", tone: "on-track", outOfDate: false },
    lastGoodDate: "2026-12-14",
    nothingToPace: false,
    paused: o.paused,
    thresholds: DEFAULT_THRESHOLDS,
  });
  return { channel: "google_ads", budget, pace, spend, dataTo: "2026-12-14", stale: !!o.stale, paused: !!o.paused, muted: !!o.muted };
}
const types = (i: ChannelAlertInput) => {
  const v = channelAlerts(i);
  return v.judged ? v.wanted.map((w) => w.type) : null;
};

describe("AC-06 · no alert inside its range, one just outside", () => {
  it.each([
    ["on track at −10.0% ($1,260)", 1260, []],
    ["underpacing just below −10% ($1,259)", 1259, ["underpacing"]],
    ["underpacing at −25.0% ($1,050)", 1050, ["underpacing"]],
    ["critical underpacing just below −25% ($1,049)", 1049, ["critical_underpacing"]],
    ["on track at +5.0% ($1,470)", 1470, []],
    ["overpacing just above +5% ($1,471)", 1471, ["overpacing"]],
    ["overpacing at +15.0% ($1,610)", 1610, ["overpacing"]],
    ["critical overspend just above +15% ($1,611)", 1611, ["critical_overspend"]],
  ] as const)("%s", (_label, total, want) => {
    expect(types(input(total))).toEqual(want);
  });

  it("critical overspend on forecast: on track by spend, but forecast over 110% of budget", () => {
    // $1,400 spent (0%), $140 a day for the last 7 days: forecast $1,400 + $140 × 17 = $3,780 (122%).
    const v = channelAlerts(input(1400, { last7: 140 }));
    expect(v.judged && v.wanted.map((w) => [w.type, w.detail])).toEqual([
      ["critical_overspend", "Forecast $3,780 is 122% of the $3,100 budget; spent $1,400 vs expected $1,400 (0%)."],
    ]);
    // At 110% exactly it isn't: $1,400 + $x × 17 = $3,410 → $118.24 a day.
    expect(types(input(1400, { last7: (3410 - 1400) / 17 }))).toEqual([]);
  });

  it("spend stopped: none yesterday, budget left, spent in the 3 days before", () => {
    expect(types(input(1400, { yesterday: 0 }))).toEqual(["spend_stopped"]);
    // Nothing in the 3 days before either (spent 4 days ago): not "stopped" by this rule.
    expect(types(input(1400, { yesterday: 0, prior: [0, 0, 0] }))).toEqual([]);
    // Spent yesterday: fine.
    expect(types(input(1400, { yesterday: 5 }))).toEqual([]);
    // No budget left: not spend stopped (the budget is used up).
    expect(types(input(3100, { yesterday: 0, budget: 3100, last7: 0 }))).not.toContain("spend_stopped");
  });

  it("spend with no budget: spend and no budget raises it; no spend and no budget doesn't", () => {
    expect(types(input(500, { budget: null }))).toEqual(["no_budget"]);
    expect(types(input(0, { budget: null, last7: 0 }))).toEqual([]);
  });

  it("a Paused channel raises only spend with no budget, and only when it spent yesterday (AC-18)", () => {
    expect(types(input(1611, { paused: true }))).toEqual(["no_budget"]);
    expect(types(input(1611, { paused: true, yesterday: 0 }))).toEqual([]);
  });

  it("a muted client raises nothing; out-of-date figures aren't judged", () => {
    expect(types(input(1611, { muted: true }))).toEqual([]);
    expect(types(input(1611, { stale: true }))).toBeNull();
  });
});
