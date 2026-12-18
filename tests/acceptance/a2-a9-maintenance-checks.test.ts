// Ticket #24 · F-25 · maintenance kit A2, A9, A23: the 7:00 daily checks stay silent on a
// clean day and, on a bad one, send one alert through the router and fire the Claude
// maintenance task once with the build, run type and findings. Seeded cases in test mode.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dailyFindings, jobFindings, JOB_REGISTER, taskPayload, uncheckedFindings, type DailyInputs, type RunLike } from "@/lib/maintenance/daily-checks";
import { DAILY_HEALTH_CHECK, runDailyChecks, runDailyChecksNow } from "@/server/maintenance/daily";
import { loadSeed } from "@/server/test-mode/handlers";
import { runHealthScenario } from "@/server/test-mode/health-scenarios";
import { memoryDeps } from "../support/memory-deps";
import vercel from "../../vercel.json";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = await deps.users.update(deps.seed({ email: "joe@aperitif.agency", role: "admin" }).id, { name: "Joe" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runHealthScenario(post("/api/test-mode/health", { scenario: "normal" }), deps);
  return { deps, joe };
}

const sentryBefore = process.env.SENTRY_DSN;
beforeAll(() => void (process.env.SENTRY_DSN = "https://key@sentry.invalid/1"));
afterAll(() => void (sentryBefore === undefined ? delete process.env.SENTRY_DSN : (process.env.SENTRY_DSN = sentryBefore)));

const calls = async (deps: ReturnType<typeof memoryDeps>, service: "router" | "claude") => deps.outboundLog.list({ service, testMode: true, limit: 100 });

describe("Story 1 · silent on good days, awake on bad ones", () => {
  it("scenario 1: a clean day sends nothing and fires nothing", async () => {
    const { deps } = await world();
    const routerBefore = (await calls(deps, "router")).length;
    const res = await runDailyChecksNow(post("/api/maintenance/daily", { scenario: "clean" }), deps);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { findings: unknown[]; message: string; task: unknown; router: unknown };
    expect(body.findings).toEqual([]);
    expect(body.message).toBe("Clean day: no message, no AI call.");
    expect(body.router).toBeNull();
    expect(body.task).toBeNull();
    expect((await calls(deps, "router")).length).toBe(routerBefore);
    expect(await calls(deps, "claude")).toEqual([]);
    const row = (await deps.healthChecks.latest()).find((r) => r.checkName === DAILY_HEALTH_CHECK)!;
    expect(row.status).toBe("green");
    expect(deps.network).toEqual([]);
  });

  it("scenario 2: a missed 6:00 load sends one alert through the router and fires one Claude task with the build, run type and finding", async () => {
    const { deps } = await world();
    await runDailyChecksNow(post("/api/maintenance/daily", { scenario: "clean" }), deps);
    const res = await runDailyChecksNow(post("/api/maintenance/daily", { scenario: "missed_load" }), deps);
    const body = (await res.json()) as { ref: string; findings: { summary: string; kind: string; severity: string }[]; router: { status: string }; task: { status: string; sessionUrl: string } };
    expect(body.findings).toEqual([expect.objectContaining({ summary: "Today's 6:00 Windsor load didn't run.", kind: "JOB", severity: "critical" })]);
    expect(body.router.status).toBe("posted");
    expect(body.task.status).toBe("fired");
    expect(body.task.sessionUrl).toMatch(/^https:\/\/claude\.ai\/code\/session_/);

    const sent = (await calls(deps, "router")).filter((c) => (c.requestBody as { ref: string }).ref === body.ref);
    expect(sent).toHaveLength(1);
    expect(sent[0].requestBody).toMatchObject({ source: "scheduled-check", test: true, severity: "critical", command: `/diagnose ${body.ref}`, title: "Daily checks: Today's 6:00 Windsor load didn't run" });
    const fired = await calls(deps, "claude");
    expect(fired).toHaveLength(1);
    const payload = JSON.parse((fired[0].requestBody as { text: string }).text);
    expect(payload).toMatchObject({ build: "ppc-pacing", run_type: "daily", ref: body.ref, test: true });
    expect(payload.findings[0]).toMatchObject({ check: "jobs", summary: "Today's 6:00 Windsor load didn't run." });
    expect(deps.network).toEqual([]);
  });

  it("the seeded missed load works on its own, without a clean day first", async () => {
    const { deps } = await world();
    const body = (await (await runDailyChecksNow(post("/api/maintenance/daily", { scenario: "missed_load" }), deps)).json()) as { findings: { summary: string }[] };
    expect(body.findings.map((f) => f.summary)).toEqual(["Today's 6:00 Windsor load didn't run."]);
  });

  it("only an Admin can run the checks, and the seeded days only work in test mode", async () => {
    const { deps } = await world();
    const viewer = deps.seed({ email: "v@aperitif.agency", role: "viewer" });
    deps.signInAs(viewer);
    expect((await runDailyChecksNow(post("/api/maintenance/daily", {}), deps)).status).toBe(403);
    const live = memoryDeps({ testMode: false });
    const admin = live.seed({ email: "a@aperitif.agency", role: "admin" });
    live.signInAs(admin);
    expect((await runDailyChecksNow(post("/api/maintenance/daily", { scenario: "missed_load" }), live)).status).toBe(409);
  });

  it("the daily checks are on the schedule at 7:00 Melbourne (20:00 UTC)", () => {
    expect(vercel.crons).toContainEqual({ path: "/api/cron/maintenance-daily", schedule: "0 20 * * *" });
  });
});

describe("The checks themselves (Logic baked in)", () => {
  const now = new Date("2026-12-17T07:00:00+11:00");
  const at = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const run = (job: string, h: number, result: RunLike["result"] = "succeeded", message: string | null = null): RunLike => ({ job, startedAt: at(h), finishedAt: at(h), result, message, isTest: false });
  const live = { now, testMode: false, previousCheckAt: null, connected: { hubspot: true } };
  const allOk = [run("Windsor daily load", 1), run("HubSpot 15-minute check", 0.2), run("Nightly HubSpot reconcile", 5)];

  it("live: every registered job ran in its window, so nothing is found", () => {
    expect(jobFindings(allOk, live)).toEqual([]);
  });

  it("live: a missed reconcile, a stuck load and a still-failing HubSpot check are each found", () => {
    const runs = [{ ...run("Windsor daily load", 1, "running"), finishedAt: null }, run("HubSpot 15-minute check", 0.2, "failed", "HubSpot answered 401"), run("Nightly HubSpot reconcile", 30)];
    expect(jobFindings(runs, live).map((f) => f.summary)).toEqual([
      "Today's 6:00 Windsor load is stuck.",
      "The 15-minute HubSpot check failed.",
      "The 2:00 am HubSpot reconcile didn't run.",
    ]);
  });

  it("a job that failed and then ran cleanly has recovered: not a finding", () => {
    expect(jobFindings([...allOk, run("Windsor daily load", 2, "failed", "503")], live)).toEqual([]);
  });

  it("HubSpot jobs aren't held to account while HubSpot isn't connected", () => {
    expect(jobFindings([run("Windsor daily load", 1)], { ...live, connected: { hubspot: false } })).toEqual([]);
  });

  it("every check: stale data, new Sentry issues, the cut-off, backups and old open alerts each make one finding", () => {
    const i: DailyInputs = {
      ...live,
      runs: allOk,
      staleChannels: [{ label: "Meta", level: "amber", reason: "Windsor answered 503." }],
      sentryIssues: [{ id: "1", title: "TypeError: x", count: 3, firstSeen: at(2), permalink: null }],
      paused: { paused: true, byName: "Watchdog", at: at(3) },
      backups: { level: "amber", value: "Late", reason: "Last reported 2 days ago." },
      openAlerts: { level: "red", value: "4 open (1 critical)", reason: "1 critical alert open over a day and not marked known." },
    };
    expect(dailyFindings(i).map((f) => [f.check, f.kind, f.severity])).toEqual([
      ["data", "SRC", "medium"],
      ["sentry", "ERR", "high"],
      ["spend", "SPD", "critical"],
      ["backups", "BAK", "medium"],
      ["alerts", "ALR", "high"],
    ]);
    expect(dailyFindings({ ...i, staleChannels: [], sentryIssues: null, paused: { paused: false, byName: null, at: null }, backups: { level: "green", value: "OK", reason: "" }, openAlerts: { level: "green", value: "0 open", reason: "" } })).toEqual([]);
  });

  it("the task's text carries the build, run type, reference and findings", () => {
    expect(JSON.parse(taskPayload({ build: "ppc-pacing", runType: "daily", ref: "MNT-1", test: false, link: "https://x/system-health", findings: [] }))).toEqual({
      build: "ppc-pacing",
      run_type: "daily",
      ref: "MNT-1",
      test: false,
      link: "https://x/system-health",
      findings: [],
    });
  });

  it("the job register in code matches maintenance/registers/jobs.md", async () => {
    const md = (await import("node:fs")).readFileSync("maintenance/registers/jobs.md", "utf8");
    for (const j of JOB_REGISTER) expect(md, j.job).toContain(j.job);
  });

  it("live without the Claude task connected: the alert still goes out and the gap is recorded", async () => {
    const deps = memoryDeps({ testMode: false });
    const r = await runDailyChecks(deps);
    expect(r.findings.length).toBeGreaterThan(0);
    expect(r.task).toMatchObject({ status: "not_connected" });
  });

  it("a check that couldn't look reaches Slack as a low finding, not only System health", async () => {
    expect(uncheckedFindings([])).toEqual([]);
    expect(uncheckedFindings(["Sentry issues not checked: SENTRY_AUTH_TOKEN isn't set."])).toEqual([
      { check: "sentry", kind: "ERR", severity: "low", summary: "Couldn't check for new Sentry issues.", detail: "Sentry issues not checked: SENTRY_AUTH_TOKEN isn't set." },
    ]);
    // Live with Sentry not set up (memory deps): the note is also a finding, so the alert goes out.
    const r = await runDailyChecks(memoryDeps({ testMode: false }));
    expect(r.notes.length).toBeGreaterThan(0);
    expect(r.findings.filter((f) => f.summary === "Couldn't check for new Sentry issues.")).toHaveLength(r.notes.length);
    expect(r.ref).toMatch(/^MNT-/);
  });
});

// The weekly checks and the smoke test run in GitHub Actions as plain scripts.
describe("Weekly checks, the smoke test and the docs check (scripts)", async () => {
  // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
  const weekly = await import("../../scripts/maintenance/weekly.mjs");
  // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
  const router = await import("../../scripts/maintenance/router.mjs");
  // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
  const fire = await import("../../scripts/maintenance/fire-task.mjs");
  // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
  const docs = await import("../../scripts/maintenance/docs-check.mjs");
  // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
  const watch = await import("../../scripts/maintenance/watch.mjs");
  const now = new Date("2026-12-21T20:00:00Z");

  it("a credential inside its warning window, and a key due for rotation, are found; undated rows are only counted", () => {
    const credentialsMd = "| Credential | Build | Vendor | Account holder | Expires | Warning window | Renewal steps |\n| --- |\n| Windsor.ai licence | PPC Pacing | Windsor.ai | Aperitif | 2027-01-10 | 30 days | Renew plan |\n| HubSpot app install | PPC Pacing | HubSpot | Aperitif | None | n/a | Reinstall |";
    const keysMd = "| Key | Vendor | Account owner | Created | Permissions and why | Can a program disable it? | How (or manual steps) |\n| --- |\n| Windsor.ai API key | Windsor.ai | Aperitif | 2025-12-30 | Read only | No | Regenerate |";
    const r = weekly.credentialFindings({ credentialsMd, keysMd, now });
    expect(r.findings.map((f: { summary: string }) => f.summary)).toEqual(["Windsor.ai licence expires in 19 days (2027-01-10).", "Windsor.ai API key is due for rotation in 8 days (created 2025-12-30)."]);
    expect(r.undated).toBe(1);
  });

  it("vendor feeds: the first week saves a baseline; new entries the next week are a finding", () => {
    const xml = (ids: string[]) => `<rss><channel>${ids.map((i) => `<item><title>${i}</title><link>https://x/${i}</link><guid>${i}</guid></item>`).join("")}</channel></rss>`;
    const first = weekly.feedFindings([{ vendor: "HubSpot", url: "u", entries: weekly.feedEntries(xml(["a", "b"])) }], null);
    expect(first.findings).toEqual([]);
    const next = weekly.feedFindings([{ vendor: "HubSpot", url: "u", entries: weekly.feedEntries(xml(["c", "a", "b"])) }], first.saved);
    expect(next.findings).toEqual([expect.objectContaining({ check: "vendor", summary: "HubSpot: 1 new entry since last week.", detail: "c (https://x/c)" })]);
    expect(weekly.feedFindings([{ vendor: "Slack", url: "u", error: "HTTP 404" }], null).findings[0].summary).toBe("Slack's feed couldn't be read.");
  });

  it("a watched model that's gone or retiring is found", () => {
    const f = weekly.modelFindings([{ id: "anthropic/b", expiration_date: "2027-01-01" }], ["anthropic/a", "anthropic/b"], now);
    expect(f.map((x: { summary: string }) => x.summary)).toEqual(["anthropic/a is no longer offered on OpenRouter.", "anthropic/b retires on 2027-01-01."]);
  });

  it("vulnerabilities: an actively exploited hole is critical on its own; other high ones wait for the update round", () => {
    const audit = { advisories: { 1: { id: 1, github_advisory_id: "GHSA-1", module_name: "next", severity: "critical", title: "RCE", cves: ["CVE-2026-1"], url: "u" }, 2: { id: 2, module_name: "x", severity: "high", title: "DoS", cves: [] }, 3: { id: 3, module_name: "y", severity: "low", title: "meh", cves: [] } } };
    const f = weekly.vulnerabilityFindings({ audit, osv: null, kevIds: new Set(["CVE-2026-1"]) });
    expect(f.map((x: { severity: string; summary: string }) => [x.severity, x.summary])).toEqual([
      ["critical", "Actively exploited hole in next: RCE."],
      ["medium", "1 high or critical advisory for the next update round."],
    ]);
  });

  it("scripts sign router calls exactly like the app, and fire the task with the beta header", async () => {
    const { routerSignature } = await import("@/server/outbound/http");
    const url = "https://router.example/v1/alerts?x=1";
    expect(router.routerSignature("s3cret", "1700000000", "POST", url, '{"a":1}')).toBe(await routerSignature("s3cret", "1700000000", "POST", url, '{"a":1}'));
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchImpl = async (u: string, init: RequestInit) => (seen.push({ url: u, init }), new Response(JSON.stringify({ type: "routine_fire", claude_code_session_url: "https://claude.ai/code/session_1" })));
    const res = await fire.fireTask({ url: "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire", token: "t", text: fire.payload({ runType: "smoke", ref: "SMOKE-1" }), fetchImpl });
    expect(res.body.claude_code_session_url).toBe("https://claude.ai/code/session_1");
    expect((seen[0].init.headers as Record<string, string>)["anthropic-beta"]).toBe("experimental-cc-routine-2026-04-01");
    expect(JSON.parse(JSON.parse(seen[0].init.body as string).text)).toMatchObject({ build: "ppc-pacing", run_type: "smoke", ref: "SMOKE-1" });
  });

  it("in GitHub Actions the scripts reach the router with GitHub's identity token, so GitHub holds no router secret", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchImpl = async (u: string, init: RequestInit) => (seen.push({ url: u, init }), new Response(JSON.stringify({ value: "gh-oidc-token", status: "posted" })));
    const gh = { ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.actions.example/x?api-version=2.0", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "req" };
    const auth = await router.routerAuth(gh, fetchImpl);
    expect(auth).toEqual({ url: router.ROUTER_URL, bearer: "gh-oidc-token" });
    expect(seen[0].url).toBe("https://token.actions.example/x?api-version=2.0&audience=aperitif-alert-router");
    await router.sendAlert({ ...auth, fetchImpl }, { ref: "MNT-1", title: "t", severity: "low" });
    const headers = seen[1].init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer gh-oidc-token");
    expect(headers["x-aperitif-build"]).toBe("ppc-pacing");
    expect(headers["x-aperitif-signature"]).toBeUndefined();
    // With the secret set (the app, a person's machine) it signs instead; with neither it says what's missing.
    expect(await router.routerAuth({ ALERT_ROUTER_SECRET: "s" })).toEqual({ url: router.ROUTER_URL, secret: "s" });
    await expect(router.routerAuth({})).rejects.toThrow(/id-token: write/);
    for (const wf of ["maintenance-weekly.yml", "maintenance-smoke-test.yml", "maintenance-post.yml", "maintenance-watch.yml"]) {
      const text = readFileSync(`.github/workflows/${wf}`, "utf8");
      expect(text, wf).toContain("id-token: write");
      expect(text, wf).not.toContain("ALERT_ROUTER_SECRET");
    }
  });

  it("checks on the checks: silent when both ran; an alert when the daily didn't run, couldn't reach Slack, or the weekly is overdue", () => {
    const h = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
    const ok = [
      { check_name: "maintenance_daily", checked_at: h(1.5), router_status: null, ref: null },
      { check_name: "maintenance_weekly", checked_at: h(24), router_status: "posted", ref: "WK-1" },
    ];
    expect(watch.watchFindings(ok, now)).toEqual([]);
    // The weekly checks haven't reported yet (first week): not held to account.
    expect(watch.watchFindings([ok[0]], now)).toEqual([]);
    const sum = (rows: unknown[]) => watch.watchFindings(rows, now).map((f: { severity: string; summary: string }) => [f.severity, f.summary]);
    expect(sum([])).toEqual([["critical", "The 7:00 daily checks didn't run."]]);
    expect(sum([{ ...ok[0], checked_at: h(27) }, ok[1]])).toEqual([["critical", "The 7:00 daily checks didn't run."]]);
    expect(sum([{ ...ok[0], router_status: "failed", ref: "MNT-9" }, ok[1]])).toEqual([["high", "The daily checks found problems but couldn't reach Slack (MNT-9)."]]);
    expect(sum([ok[0], { ...ok[1], checked_at: h(24 * 9) }])).toEqual([["high", "The Monday weekly checks didn't run."]]);
    expect(watch.watchTitle([{ summary: "The 7:00 daily checks didn't run." }])).toBe("Checks on the checks: The 7:00 daily checks didn't run");
    const text = readFileSync(".github/workflows/maintenance-watch.yml", "utf8");
    expect(text).toContain('cron: "30 21 * * *"');
    expect(text).toContain("id-token: write");
  });

  it("the smoke test asks for fresh router access on every check, since GitHub's token expires within minutes", async () => {
    // @ts-expect-error: plain .mjs scripts shared with GitHub Actions
    const smoke = await import("../../scripts/maintenance/smoke-test.mjs");
    let asked = 0;
    const seen: string[] = [];
    const fetchImpl = async (_u: string, init: RequestInit) => {
      seen.push((init.headers as Record<string, string>).authorization);
      return new Response(JSON.stringify({ alerts: seen.length === 3 ? [{ ref: "SMOKE-1" }] : [] }));
    };
    const router = async () => ({ url: "https://router.example", bearer: `token-${++asked}`, fetchImpl });
    const hit = await smoke.waitForRef({ ref: "SMOKE-1", test: true, router, sleep: async () => {} });
    expect(hit).toEqual({ ref: "SMOKE-1" });
    expect(seen).toEqual(["Bearer token-1", "Bearer token-2", "Bearer token-3"]);
  });

  it("a weekly check that couldn't look is a low finding too", () => {
    expect(weekly.uncheckedFindings([])).toEqual([]);
    expect(weekly.uncheckedFindings(["pnpm audit gave no result.", "OSV-Scanner gave no result."])).toEqual([
      { check: "unchecked", severity: "low", summary: "2 weekly checks couldn't look.", detail: "pnpm audit gave no result. OSV-Scanner gave no result." },
    ]);
  });

  it("the docs check: code changed without its register fails; with it, or labelled docs-not-needed, passes", () => {
    expect(docs.docsCheck(["vercel.json", "src/app/api/cron/x/route.ts"]).ok).toBe(false);
    expect(docs.docsCheck(["vercel.json", "maintenance/registers/jobs.md"]).ok).toBe(true);
    expect(docs.docsCheck(["src/lib/env.ts"], { labels: ["docs-not-needed"] })).toMatchObject({ ok: true, waived: true });
    expect(docs.docsCheck(["src/app/(app)/page.tsx"]).ok).toBe(true);
  });
});
