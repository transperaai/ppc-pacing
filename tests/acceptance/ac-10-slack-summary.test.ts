// Ticket #12 · F-15, F-16 · AC-10: the 9:00 summary, each AM's thread, the morning repeats
// of critical alerts, and the Monday weekend recap. Run end to end on the seed in test mode.
import { describe, expect, it } from "vitest";
import { SEED } from "@/lib/test-mode/seed";
import { coveredDays, isSummaryDay, summaryMessages } from "@/lib/slack-summary";
import { parseTime, formatTime, SLACK_KEYS } from "@/lib/settings/catalogue";
import { markAlertKnown } from "@/server/alert-actions";
import { buildSummary, cronSlackSummary, melbourneMinutes, postDailySummary, postSummaryNow } from "@/server/slack-summary";
import { loadSeed, tryOutbound } from "@/server/test-mode/handlers";
import { timeTravel } from "@/server/test-mode/flights";
import { pacingWorld } from "@/server/pacing";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runPacingScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;

async function world() {
  const deps = memoryDeps({ testMode: true });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  // Aussie Buckets Google at +18.1% (critical overspend), as in ticket #10's scenario 1.
  const res = await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend: "3200" }), deps);
  expect(res.status).toBe(201);
  return { deps, joe };
}
type World = Awaited<ReturnType<typeof world>>["deps"];

const slackTexts = async (deps: World) =>
  (await deps.outboundLog.list({ service: "router", limit: 500 }))
    .filter((c) => c.url.endsWith("/v1/messages"))
    .reverse()
    .map((c) => {
      const b = c.requestBody as { text: string; threadTs?: string; test: boolean };
      return { channel: (c.responseBody as { channel: string }).channel, text: b.text, thread_ts: b.threadTs, test: b.test };
    });

const setSetting = (deps: World, key: string, value: unknown) =>
  deps.settingsStore.save({ key, target: { scope: "global" }, value: value as never, actor: { id: "x", name: "Joe" }, reason: "test", subject: key, scopeLabel: "Everyone", clientId: null });

describe("Story 1 · a 9:00 summary and my own thread with only my clients", () => {
  it("scenario 1: one summary with clients needing attention, counts by status, budget changes, Extras ended, unmapped accounts and mismatches", async () => {
    const { deps, joe } = await world();
    const out = await postDailySummary(deps, { actorId: joe.id });
    expect(out).toMatchObject({ posted: true, day: "2026-12-15", channel: "#ppc-pacing-test" });
    // Through the alert router, which holds the Slack token and picks the test channel.
    expect((await slackTexts(deps)).every((p) => p.test && p.channel === "#ppc-pacing-test")).toBe(true);
    const posts = await slackTexts(deps);
    const mains = posts.filter((p) => !p.thread_ts);
    expect(mains).toHaveLength(1);
    const main = mains[0].text;
    expect(main).toContain("📊 *Pacing check · Tue 15 Dec*, figures to Mon 14 Dec");
    expect(main).toMatch(/Spent yesterday: \*\$[\d,.]+\*/);
    expect(main).toMatch(/🔴 \d+ critical · 🟡 \d+ over or under · 🟢 \d+ on track/);
    // Channel first, then status, then one line per client (Austin's current check, 18 Dec).
    expect(main).toContain("*Google Ads*\n🔴 Critical\n• <");
    expect(main).toContain(`/clients/${seed("Aussie Buckets").id}?ch=google_ads|Aussie Buckets> — $3,200 / $6,000, +18.1% · Shrishti`);
    expect(main).toContain("3 Windsor accounts aren't linked");
    expect(main).toContain("Harbour Physio");
    // The links sit at the top and the bottom (Austin, 18 Dec).
    expect(main.match(/Open the pacing board/g)).toHaveLength(2);
    expect(main.match(/\/report\?from=slack\|Report a problem>/g)).toHaveLength(2);
    expect(main).toContain("───────────────");
  });

  it("scenario 2: Wendlley's thread has only Bargain Car Rentals, Leaselab and MUJI; Shrishti's only Aussie Buckets and easyaml.com", async () => {
    const { deps } = await world();
    const s = await buildSummary(deps);
    const thread = (am: string) => s.threads.find((t) => t.am === am)!.text;
    const names = SEED.map((c) => c.name);
    const mentioned = (text: string) => names.filter((n) => text.includes(n)).sort();
    expect(mentioned(thread("Wendlley"))).toEqual(["Bargain Car Rentals", "Leaselab", "MUJI"]);
    expect(mentioned(thread("Shrishti"))).toEqual(["Aussie Buckets", "easyaml.com"]);
    expect(thread("Shrishti").startsWith("👋 @Shrishti · *your clients today*")).toBe(true);
    expect(s.threads.map((t) => t.am)).toEqual(["Shrishti", "Sophie", "Wendlley"]);
  });

  it("scenario 4: each line's figures are the pacing board's, and its link opens that client and channel", async () => {
    const { deps } = await world();
    const s = await buildSummary(deps);
    const w = await pacingWorld(deps);
    const ab = w.clients.find((c) => c.client.id === seed("Aussie Buckets").id)!;
    const g = ab.channels.find((c) => c.deal.channel === "google_ads")!.pace;
    const text = s.threads.find((t) => t.am === "Shrishti")!.text;
    const block = text.slice(text.indexOf("*Aussie Buckets*"));
    expect(g.pacing!.variance).toBeCloseTo(0.181, 3);
    expect(block).toContain("🔴 *Google Ads* · 18.1% over pace");
    expect(block).toContain("month $3,200 of $6,000 · forecast $6,960");
    expect(block).toContain(`/clients/${seed("Aussie Buckets").id}|Open client>`);
    expect(block).toContain("|Open in Google Ads (412-873-1190)>");
    expect(s.main).toContain(`/clients/${seed("Aussie Buckets").id}?ch=google_ads|Aussie Buckets>`);
  });

  it("a re-run never posts twice; the cron waits for the summary time on a weekday", async () => {
    const { deps, joe } = await world();
    expect((await postDailySummary(deps, { actorId: joe.id })).posted).toBe(true);
    const n = (await slackTexts(deps)).length;
    expect(await postDailySummary(deps, { actorId: joe.id })).toMatchObject({ posted: false, why: "already_posted" });
    const res = await tryOutbound(post("/api/test-mode/try", { action: "slack_summary" }), deps);
    expect((await res.json()).why).toBe("already_posted");
    expect((await slackTexts(deps)).length).toBe(n);
    // A seed reset forgets test posts, so the day can be sent again.
    await loadSeed(deps, joe.id);
    expect((await postDailySummary(deps, { actorId: joe.id })).posted).toBe(true);

    expect(melbourneMinutes(new Date("2026-12-15T22:00:00Z"))).toBe(9 * 60); // 9:00 am AEDT
    const cron = (deps2: World) => cronSlackSummary(new Request("http://test/api/cron/slack-summary", { headers: { authorization: "Bearer cron" } }), deps2);
    process.env.CRON_SECRET = "cron";
    const d2 = (await world()).deps;
    d2.records.clock.now = new Date("2026-12-15T21:45:00Z"); // 8:45 Melbourne
    expect(await (await cron(d2)).json()).toMatchObject({ posted: false, why: "not_yet" });
    d2.records.clock.now = new Date("2026-12-15T22:00:00Z");
    expect(await (await cron(d2)).json()).toMatchObject({ posted: true });
    expect(await (await cron(d2)).json()).toMatchObject({ posted: false, why: "already_posted" });
    await setSetting(d2, SLACK_KEYS.summaryTime, 600);
    await loadSeed(d2, joe.id);
    expect(await (await cron(d2)).json()).toMatchObject({ posted: false, why: "not_yet" });
  });
});

describe("Story 2 · critical problems straight away, repeated each morning until resolved", () => {
  it("scenario 3: the load sends an immediate alert tagging Shrishti; it repeats in her thread each morning until marked known", async () => {
    const { deps, joe } = await world();
    const routed = (await deps.outboundLog.list({ service: "router", limit: 500 })).filter((c) => (c.responseBody as { status?: string }).status === "posted");
    const alert = (await deps.alerts.list({ status: "open" })).find((a) => a.clientId === seed("Aussie Buckets").id && a.type === "critical_overspend")!;
    const text = routed.map((c) => (c.responseBody as { text: string }).text).find((t) => t.includes(alert.ref))!;
    expect(text).toContain("@Shrishti");
    expect(text).toContain(`/clients/${seed("Aussie Buckets").id}?tab=alerts&alert=${alert.ref}`);

    const thread = async () => (await buildSummary(deps)).threads.find((t) => t.am === "Shrishti")!.text;
    expect(await thread()).toContain("Critical overspend alert open since 14 Dec, repeats each morning");
    expect((await buildSummary(deps)).threads.find((t) => t.am === "Wendlley")!.text).not.toContain(alert.ref);

    const r = await markAlertKnown(post("/api/alerts/known", { id: alert.id, note: "Client approved", days: 3 }), deps);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(await thread()).not.toContain("Critical overspend alert open since");
    void joe;
  });

  it("weekend: immediate alerts still post, the summary doesn't", async () => {
    const { deps, joe } = await world();
    await timeTravel(post("/api/test-mode/time-travel", { to: "2026-12-19" }), deps);
    expect(await postDailySummary(deps, { actorId: joe.id })).toMatchObject({ posted: false, why: "weekend" });
    expect((await slackTexts(deps)).length).toBe(0);
  });
});

describe("Monday weekend recap follows the toggle", () => {
  it("scenario 5: on, Monday covers Saturday and Sunday; off, Sunday only; a re-run never posts twice", async () => {
    const { deps, joe } = await world();
    await timeTravel(post("/api/test-mode/time-travel", { to: "2026-12-21" }), deps);
    let out = await postDailySummary(deps, { actorId: joe.id });
    expect(out).toMatchObject({ posted: true, day: "2026-12-21" });
    let main = (await slackTexts(deps)).filter((p) => !p.thread_ts).at(-1)!.text;
    expect(main).toContain("· weekend recap");
    expect(main).toMatch(/Spent over the weekend: \*\$[\d,.]+\* \(Sat \$[\d,.]+ · Sun \$[\d,.]+\)/);
    expect(await postDailySummary(deps, { actorId: joe.id })).toMatchObject({ posted: false, why: "already_posted" });

    await loadSeed(deps, joe.id);
    await runDailyLoad(deps, { userId: joe.id });
    await setSetting(deps, SLACK_KEYS.mondayRecap, false);
    await timeTravel(post("/api/test-mode/time-travel", { to: "2026-12-21" }), deps);
    out = await postDailySummary(deps, { actorId: joe.id });
    expect(out.posted).toBe(true);
    main = (await slackTexts(deps)).filter((p) => !p.thread_ts).at(-1)!.text;
    expect(main).toMatch(/^Spent yesterday: \*\$[\d,.]+\*$/m);
    expect(main).not.toContain("weekend");
  });
});

describe("the plain rules", () => {
  it("weekdays only; Monday's coverage follows the toggle", () => {
    expect(["2026-12-14", "2026-12-15", "2026-12-18", "2026-12-19", "2026-12-20"].map(isSummaryDay)).toEqual([true, true, true, false, false]);
    expect(coveredDays("2026-12-21", true)).toEqual(["2026-12-19", "2026-12-20"]);
    expect(coveredDays("2026-12-21", false)).toEqual(["2026-12-20"]);
    expect(coveredDays("2026-12-16", true)).toEqual(["2026-12-15"]);
  });
  it("summary time is typed as a time and shown as one", () => {
    expect(["9:00", "9.15am", "14:30", "2:30 pm", "12am", "25:00", "9:70"].map(parseTime)).toEqual([540, 555, 870, 870, 0, NaN, NaN]);
    expect(formatTime(540)).toBe("9:00 am");
    expect(formatTime(870)).toBe("2:30 pm");
  });
  it("an AM with nothing to flag still gets a short thread", () => {
    const m = summaryMessages({
      day: "2026-12-15", mondayRecap: true, dataTo: "2026-12-14", clients: [{ id: "c", name: "Calm Co", am: "Sophie", pill: "On track", channels: [] }],
      repeating: [], kpi: [], mismatches: [], immediateOpen: 0, budgetChanges: [], extrasEnded: [], unmapped: [], removed: [], needsSetup: [], nothingToPace: [], budgetMissing: [],
      ams: [{ name: "Sophie", mention: "U0123ABC" }], winners: () => [],
      links: { board: "b", client: () => "c", alert: () => "a", accounts: "x", budgetChanges: "y", report: "r" },
    });
    expect(m.threads[0].text).toBe("👋 <@U0123ABC> · nothing needs attention today 🟢 · spent yesterday $0 · Calm Co");
    expect(m.main).toContain("🔴 0 critical · 🟡 0 over or under · 🟢 0 on track");
  });
  it("Post today's summary now posts once a day, through the router, then says it already went out", async () => {
    const { deps } = await world();
    const first = await postSummaryNow(post("/api/slack/summary"), deps);
    expect(first.status).toBe(201);
    expect((await first.json()).message).toMatch(/^The summary for Tue 15 Dec posted to #ppc-pacing-test, with \d+ AM threads?\.$/);
    const again = await postSummaryNow(post("/api/slack/summary"), deps);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ posted: false, why: "already_posted" });
    expect((await slackTexts(deps)).filter((p) => !p.thread_ts)).toHaveLength(1);
  });
});
