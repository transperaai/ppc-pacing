// Ticket #23 · AC-13 · F-25, F-26, F-28 · maintenance kit A10, A13, A17, A20, A24:
// System health by code, Report a problem, the paused flag and the emergency cut-off,
// and the restore count check. Seeded cases in test mode.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cutOffRef, isApprover, isCutOffPhrase } from "@/lib/cut-off";
import { capacityLine } from "@/lib/health";
import { pausedDecision } from "@/lib/paused";
import { cleanMessage, recentErrors, reportTitle } from "@/lib/problem-report";
import { SEED } from "@/lib/test-mode/seed";
import { cutOff, switchBackOn } from "@/server/cut-off";
import { saveSetting } from "@/server/settings/handlers";
import { healthPanel } from "@/server/health";
import { reportProblem } from "@/server/problem-reports";
import { loadSeed } from "@/server/test-mode/handlers";
import { runHealthScenario } from "@/server/test-mode/health-scenarios";
import { memoryDeps } from "../support/memory-deps";
// @ts-expect-error: a plain .mjs script shared with GitHub Actions
import { compareCounts } from "../../scripts/maintenance/lib.mjs";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function world() {
  const deps = memoryDeps({ testMode: true });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  const austin = await named("austin@aperitif.agency", "admin", "Austin");
  const shrishti = await named("shrishti@aperitif.agency", "viewer", "Shrishti");
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runHealthScenario(post("/api/test-mode/health", { scenario: "normal" }), deps);
  return { deps, joe, austin, shrishti };
}

// The preview and production have Sentry set up; Protections checks for it.
const sentryBefore = process.env.SENTRY_DSN;
beforeAll(() => void (process.env.SENTRY_DSN = "https://key@sentry.invalid/1"));
afterAll(() => void (sentryBefore === undefined ? delete process.env.SENTRY_DSN : (process.env.SENTRY_DSN = sentryBefore)));

const light = (panel: Awaited<ReturnType<typeof healthPanel>>, id: string) => [...panel.tiles, ...panel.checks].find((l) => l.id === id)!;

describe("Story 2 · health at a glance (scenario 1)", () => {
  it("after Back to normal every light is green", async () => {
    const { deps } = await world();
    const panel = await healthPanel(deps);
    expect([...panel.tiles, ...panel.checks].filter((l) => l.level !== "green").map((l) => `${l.id}: ${l.reason}`)).toEqual([]);
    expect(panel.overall).toBe("green");
    expect(panel.channels.find((c) => c.channel === "meta")).toMatchObject({ level: "green", status: "Up to date" });
  });

  it("a stale Meta load and a failed HubSpot sync: Meta amber and HubSpot red, each with the reason; everything else green", async () => {
    const { deps } = await world();
    await runHealthScenario(post("/api/test-mode/health", { scenario: "meta_stale" }), deps);
    const res = await runHealthScenario(post("/api/test-mode/health", { scenario: "hubspot_down" }), deps);
    expect(res.status).toBe(201);
    const panel = await healthPanel(deps);
    const meta = panel.channels.find((c) => c.channel === "meta")!;
    expect(meta.level).toBe("amber");
    expect(meta.status).toBe("Out of date");
    expect(meta.reason).toBe("Aussie Buckets and 5 other clients: Windsor answered with an error (HTTP 503). Last good load 15 Dec, 7:00am.");
    expect(panel.hubspot.level).toBe("red");
    expect(panel.hubspot.reason).toMatch(/HubSpot 15-minute check failed .*HubSpot answered 401/);
    expect(light(panel, "freshness")).toMatchObject({ level: "amber" });
    expect(light(panel, "hubspot")).toMatchObject({ level: "red", value: "Failing" });
    const others = [...panel.tiles, ...panel.checks].filter((l) => !["freshness", "hubspot"].includes(l.id));
    expect(others.filter((l) => l.level !== "green").map((l) => l.id)).toEqual([]);
    expect(panel.channels.filter((c) => c.channel !== "meta" && c.level && c.level !== "green")).toEqual([]);
    // Meta turns red once it has been out of date for over a day.
    deps.records.clock.now = new Date(deps.records.clock.now.getTime() + 55 * 3_600_000);
    expect((await healthPanel(deps)).channels.find((c) => c.channel === "meta")!.level).toBe("red");
    // Back to normal clears both.
    deps.records.clock.now = new Date(deps.records.clock.now.getTime() - 55 * 3_600_000);
    await runHealthScenario(post("/api/test-mode/health", { scenario: "normal" }), deps);
    expect((await healthPanel(deps)).overall).toBe("green");
    expect(deps.network).toEqual([]);
  });

  it("an outside check that never reported is amber, never green", async () => {
    const deps = memoryDeps({ testMode: true });
    const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
    deps.signInAs(joe);
    const panel = await healthPanel(deps);
    expect(light(panel, "backups")).toMatchObject({ level: "amber", value: "Not reported" });
    expect(light(panel, "tests")).toMatchObject({ level: "amber", value: "Not reported" });
  });

  it("capacity warns at 70% of a limit and is red from 90%; an unknown limit has no colour", () => {
    const at = (used: number) => capacityLine({ id: "x", vendor: "V", what: "w", used, limit: 100, unit: "u", source: "" }).level;
    expect([at(69), at(70), at(89), at(90)]).toEqual(["green", "amber", "amber", "red"]);
    expect(capacityLine({ id: "x", vendor: "V", what: "w", used: 5, limit: null, unit: "u", source: "" }).level).toBeNull();
  });
});

describe("Story 1 · reporting a problem takes one click (scenario 2)", () => {
  it("Shrishti on Aussie Buckets types 'numbers look off': a REQ comes back and the alerts channel gets it with her name, the page, time, version and recent errors", async () => {
    const { deps, shrishti } = await world();
    deps.signInAs(shrishti);
    const aussie = SEED.find((c) => c.name === "Aussie Buckets")!;
    const at = deps.records.clock.now.toISOString();
    const res = await reportProblem(
      post("/api/problems", { message: "  numbers look off ", pageUrl: `https://app.test/clients/${aussie.id}`, pageTitle: "Aussie Buckets", recentErrors: [{ at, message: "GET /api/kpis answered 500" }] }),
      deps,
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ref).toBe("REQ-0001");
    expect(body.message).toBe("Thanks. Your reference is REQ-0001.");
    const [call] = await deps.outboundLog.list({ service: "router" });
    const sent = call.requestBody as { ref: string; title: string; command: string; test: boolean; link: string };
    expect(sent).toMatchObject({ ref: "REQ-0001", command: "/diagnose REQ-0001", test: true, link: `https://app.test/clients/${aussie.id}` });
    expect(sent.title).toBe("Problem reported · REQ-0001");
    const layout = (call.requestBody as { layout: { body: string; links: { text: string; url: string }[] } }).layout;
    expect(layout.body).toContain("Shrishti on *Aussie Buckets*: \"numbers look off\"");
    expect(layout.body).toMatch(/15 Dec, 7:00am/);
    expect(layout.body).toContain("1 recent error: GET /api/kpis answered 500");
    const text = (call.responseBody as { text: string }).text.split("\n");
    expect(text[0]).toBe("🧪 🟡 *Problem reported · REQ-0001*");
    expect(text.at(-1)).toBe("`/diagnose REQ-0001` · paste into Claude Code to look into it");
    const [saved] = await deps.problemReports.list();
    expect(saved).toMatchObject({ ref: "REQ-0001", userName: "Shrishti", pageTitle: "Aussie Buckets", message: "numbers look off", version: "local", routerStatus: "posted", isTest: true });
    expect(deps.network).toEqual([]);
  });

  it("an empty line is refused; anyone signed in can report; errors older than 30 minutes are left out", async () => {
    const { deps } = await world();
    expect((await reportProblem(post("/api/problems", { message: "   " }), deps)).status).toBe(400);
    deps.signOut();
    expect((await reportProblem(post("/api/problems", { message: "x" }), deps)).status).toBe(401);
    const now = new Date("2026-12-15T07:00:00+11:00");
    expect(recentErrors([{ at: new Date(now.getTime() - 31 * 60_000).toISOString(), message: "old" }, { at: now.toISOString(), message: "new" }, { nope: 1 }], now)).toEqual([{ at: now.toISOString(), message: "new" }]);
    expect(cleanMessage("x".repeat(501))).toBeNull();
    expect(reportTitle({ userName: "A", message: "m", pageTitle: null, pageUrl: "/report", fromSlack: true, version: "v", recentErrors: [], createdAt: now.toISOString() })).toContain("on the Slack link");
  });
});

describe("Story 2 · the emergency stop works (scenario 3)", () => {
  it("Joe types CUT OFF in test mode: a drill. Nothing is paused, nobody is signed out, the key is handled by a fake, the test channel gets a drill alert and the drill is recorded", async () => {
    const { deps, austin } = await world();
    deps.signInAs(austin);
    expect((await cutOff(post("/api/system/cut-off", { phrase: "cut off" }), deps)).status).toBe(400);
    const res = await cutOff(post("/api/system/cut-off", { phrase: "CUT OFF" }), deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ paused: false, drill: true });
    expect(body.keys.map((k: { vendor: string; result: string }) => [k.vendor, k.result])).toEqual([
      ["OpenRouter", "disabled"],
      ["Windsor.ai", "manual"],
      ["HubSpot", "manual"],
      ["Slack", "manual"],
      ["Cloudflare", "manual"],
    ]);
    // Previews share production's database: the real paused flag and sessions are untouched.
    const state = await deps.systemState.get();
    expect(state).toMatchObject({ paused: false, signedOutBefore: null });
    expect(deps.records.sessionsEnded).toHaveLength(0);
    const openrouter = await deps.outboundLog.list({ service: "openrouter" });
    expect(openrouter[0]).toMatchObject({ method: "PATCH", fake: true, requestBody: { disabled: true } });
    const alert = (await deps.outboundLog.list({ service: "router" }))[0].requestBody as { ref: string; severity: string; title: string; test: boolean };
    expect(alert).toMatchObject({ severity: "critical", test: true });
    expect(alert.title).toBe("Drill: emergency cut-off pressed");
    expect((alert as unknown as { layout: { body: string } }).layout.body).toContain("Pressed by Austin at 7:00am in test mode.");
    expect((alert as unknown as { layout: { body: string } }).layout.body).toContain("*Nothing was paused.*");
    expect(alert.ref).toMatch(/^CUT-\d{4}-\d{4}$/);
    const drill = (await deps.healthChecks.latest()).find((c) => c.checkName === "cutoff_drill");
    expect(drill).toMatchObject({ status: "green", isTest: true, data: { by: "Austin", ref: alert.ref } });
    expect(deps.network).toEqual([]);
  });

  it("Joe types CUT OFF in live mode: paused, everyone signed out, the keys listed, and only the approver switches back on", async () => {
    const { deps, joe, austin } = await world();
    await saveSetting(post("/api/settings", { key: "system.testMode", target: { scope: "global" }, value: false, reason: "Live check" }), deps);
    expect(await deps.testMode()).toBe(false);
    deps.signInAs(austin);
    const res = await cutOff(post("/api/system/cut-off", { phrase: "CUT OFF" }), deps);
    expect(res.status).toBe(201);
    expect((await res.json()).paused).toBe(true);
    const state = await deps.systemState.get();
    expect(state).toMatchObject({ paused: true, pausedByName: "Austin", pausedInTestMode: false });
    expect(state.signedOutBefore).toBe(deps.records.clock.now.toISOString());
    expect(deps.records.sessionsEnded).toHaveLength(1);
    // No AI key yet (it arrives with /pacing ask), so nothing to disable; the rest by hand.
    expect(state.keys.map((k) => [k.vendor, k.result])).toEqual([
      ["OpenRouter", "not_set_up"],
      ["Windsor.ai", "manual"],
      ["HubSpot", "manual"],
      ["Slack", "manual"],
      ["Cloudflare", "manual"],
    ]);

    // A second cut-off is refused; someone who isn't the approver can't switch it back on.
    expect((await cutOff(post("/api/system/cut-off", { phrase: "CUT OFF" }), deps)).status).toBe(409);
    expect((await switchBackOn(post("/api/system/resume"), deps)).status).toBe(403);
    expect((await deps.systemState.get()).paused).toBe(true);

    // Joe is the named approver (default joe@aperitif.agency).
    deps.signInAs(joe);
    const on = await switchBackOn(post("/api/system/resume"), deps);
    expect(on.status).toBe(200);
    const after = await deps.systemState.get();
    expect(after).toMatchObject({ paused: false, resumedByName: "Joe" });
    expect(after.keys.find((k) => k.vendor === "OpenRouter")!.result).toBe("not_set_up");
  });

  it("only Admins can cut off", async () => {
    const { deps, shrishti } = await world();
    deps.signInAs(shrishti);
    expect((await cutOff(post("/api/system/cut-off", { phrase: "CUT OFF" }), deps)).status).toBe(403);
  });

  it("the paused flag on every request: pages go to /paused, calls get 503, and a sign-in from before the cut-off no longer counts", () => {
    const paused = { paused: true, signedOutBefore: "2026-12-17T01:00:00Z" };
    const fresh = { lastSignInAt: "2026-12-17T01:05:00Z" };
    expect(pausedDecision("/", paused, fresh)).toBe("to-paused");
    expect(pausedDecision("/clients/x", paused, null)).toBe("to-paused");
    expect(pausedDecision("/api/runs/windsor-load", paused, fresh)).toBe("paused-503");
    expect(pausedDecision("/api/cron/windsor-daily-load", paused, null)).toBe("paused-503");
    expect(pausedDecision("/api/hubspot/webhook", paused, null)).toBe("paused-503");
    expect(pausedDecision("/paused", paused, fresh)).toBe("continue");
    expect(pausedDecision("/sign-in", paused, null)).toBe("continue");
    expect(pausedDecision("/api/system/resume", paused, fresh)).toBe("continue");
    expect(pausedDecision("/", paused, { lastSignInAt: "2026-12-17T00:59:00Z" })).toBe("sign-out-to-paused");
    expect(pausedDecision("/api/session", paused, { lastSignInAt: "2026-12-17T00:59:00Z" })).toBe("sign-out");
    // Switched back on: old sign-ins still don't count, new ones do.
    const on = { paused: false, signedOutBefore: paused.signedOutBefore };
    expect(pausedDecision("/", on, { lastSignInAt: "2026-12-17T00:59:00Z" })).toBe("sign-out");
    expect(pausedDecision("/", on, fresh)).toBe("continue");
    expect(pausedDecision("/", null, fresh)).toBe("continue");
  });

  it("the phrase is exactly CUT OFF, the approver is matched by email, and the reference reads in Melbourne time", () => {
    expect([isCutOffPhrase("CUT OFF"), isCutOffPhrase(" CUT OFF "), isCutOffPhrase("Cut off"), isCutOffPhrase("CUTOFF")]).toEqual([true, true, false, false]);
    expect(isApprover("Joe@Aperitif.agency", ["joe@aperitif.agency"])).toBe(true);
    expect(isApprover("austin@aperitif.agency", ["joe@aperitif.agency"])).toBe(false);
    expect(cutOffRef("CUT", new Date("2026-12-16T22:41:00Z"))).toBe("CUT-1217-0941");
  });
});

describe("Backups can be restored (scenario 4)", () => {
  it("the restore check passes only when every table's row count matches the backup", () => {
    expect(compareCounts({ a: 3, b: 0 }, { a: 3, b: 0 })).toMatchObject({ matches: true, tables: 2, rows: 3 });
    const bad = compareCounts({ a: 3, b: 1 }, { a: 2, b: 1 });
    expect(bad.matches).toBe(false);
    expect(bad.lines.filter((l: { match: boolean }) => !l.match).map((l: { table: string }) => l.table)).toEqual(["a"]);
    expect(compareCounts({ a: 1 }, {}).matches).toBe(false);
  });
});
