import { z } from "zod";
import { ROUTER_BUILD_ID, type RouterAnswer } from "@/lib/alert-router";
import { env } from "@/lib/env";
import {
  DAILY_CHECK_JOB,
  dailyFindings,
  dailyRef,
  dailyTitle,
  uncheckedFindings,
  taskPayload,
  worstSeverity,
  type DailyInputs,
  type Finding,
} from "@/lib/maintenance/daily-checks";
import { claudeTask, router, sentryApi } from "../connectors";
import type { Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { channelHealth, openAlertsLight, outsideCheck } from "../health";
import { recordRun } from "../runs/record-run";
import { recordTestOutsideChecks } from "../test-mode/health-scenarios";
import { DAILY_LOAD_JOB, runDailyLoad } from "../windsor/daily-load";

// The 7:00 daily checks (ticket #24, F-25, maintenance kit A2, A9). Vercel Cron runs them
// in the app's own jobs; an Admin can run them now from System health. A clean day sends
// nothing and makes no AI call. A bad day sends one alert through the shared router and
// fires the Claude maintenance task once with the build, the run type and the findings.

/** What one run of the daily checks did, kept on System health (health_checks "maintenance_daily"). */
export type DailyResult = {
  runId: number;
  ref: string | null;
  findings: Finding[];
  /** Why a check couldn't look (e.g. Sentry not set up). Each is also a low finding, so it reaches Slack. */
  notes: string[];
  router: { status: string; error?: string } | null;
  task: { status: string; sessionUrl?: string | null; error?: string } | null;
};

export const DAILY_HEALTH_CHECK = "maintenance_daily";

async function sentryIssues(deps: Deps, testMode: boolean, notes: string[]): Promise<DailyInputs["sentryIssues"]> {
  const org = env.sentryOrg();
  if (!testMode && !env.sentryApiConfigured()) {
    const missing = [!org && "SENTRY_ORG", !env.connectorCredentials().sentry && "SENTRY_AUTH_TOKEN"].filter(Boolean).join(" and ");
    notes.push(`Sentry issues not checked: ${missing} ${missing.includes(" and ") ? "aren't" : "isn't"} set.`);
    return null;
  }
  try {
    const res = await sentryApi.newIssues(deps.outbound, { org: org ?? "test", project: env.sentryProject() });
    if (res.status !== 200 || !Array.isArray(res.body)) {
      notes.push(`Sentry issues not checked: Sentry answered ${res.status}.`);
      return null;
    }
    return (res.body as { id: string; title: string; count: string | number; firstSeen: string; permalink?: string }[]).map((i) => ({
      id: String(i.id),
      title: i.title,
      count: Number(i.count) || 0,
      firstSeen: i.firstSeen,
      permalink: i.permalink ?? null,
    }));
  } catch (e) {
    notes.push(`Sentry issues not checked: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Gather what the checks read. */
export async function dailyInputs(deps: Deps, notes: string[]): Promise<DailyInputs> {
  const now = deps.now();
  const testMode = await deps.testMode();
  const [runs, rows, state, channels] = await Promise.all([deps.runs.list(500), deps.healthChecks.latest(), deps.systemState.get(), channelHealth(deps, now)]);
  const previous = runs.find((r) => r.job === DAILY_CHECK_JOB && r.isTest === testMode);
  const backups = outsideCheck("backups", "Backups", rows, { now, missing: "The daily backup check hasn't reported yet (GitHub Actions, Backups workflow)." });
  const openAlerts = await openAlertsLight(deps, now);
  return {
    now,
    testMode,
    previousCheckAt: previous?.startedAt ?? null,
    connected: { hubspot: testMode || Boolean(env.hubspotPipelineId() && env.connectorCredentials().hubspot) },
    runs,
    staleChannels: channels
      .filter((c) => (c.level === "amber" || c.level === "red") && c.status.startsWith("Out of date"))
      .map((c) => ({ label: c.label, level: c.level as "amber" | "red", reason: c.reason })),
    sentryIssues: await sentryIssues(deps, testMode, notes),
    paused: { paused: state.paused, byName: state.pausedByName, at: state.pausedAt },
    backups: { level: backups.level, value: backups.value, reason: backups.reason },
    openAlerts: { level: openAlerts.level, value: openAlerts.value, reason: openAlerts.reason },
  };
}

/** Run the daily checks once. Clean: nothing leaves the app. Findings: one alert, one task fired. */
export async function runDailyChecks(deps: Deps, o: { userId?: string | null; seedMissedLoad?: boolean } = {}): Promise<DailyResult> {
  const testMode = await deps.testMode();
  let result: DailyResult | null = null;
  // Read before this run is recorded, so "since the previous check" doesn't find this one.
  const notes: string[] = [];
  const inputs = await dailyInputs(deps, notes);
  if (o.seedMissedLoad && testMode) {
    // Test mode's seeded missed load: the window starts just after the last morning load,
    // as if it hadn't run since (works whether or not a check ran before).
    const lastLoad = inputs.runs.find((r) => r.job === DAILY_LOAD_JOB && r.isTest);
    if (lastLoad) {
      const after = new Date(Date.parse(lastLoad.startedAt) + 1).toISOString();
      if (!inputs.previousCheckAt || inputs.previousCheckAt < after) inputs.previousCheckAt = after;
    }
  }
  const run = await recordRun(deps, { name: DAILY_CHECK_JOB, expectsRecords: false, isTest: testMode, userId: o.userId }, async (run) => {
    const findings = [...dailyFindings(inputs), ...uncheckedFindings(notes)];
    result = { runId: run.id, ref: null, findings, notes, router: null, task: null };
    if (!findings.length) return { recordCount: 0 };

    const ref = dailyRef(run.id);
    result.ref = ref;
    const link = `${env.appUrl()}/system-health`;
    try {
      const res = await router.send(
        deps.outbound,
        {
          source: "scheduled-check",
          test: testMode,
          ref,
          title: dailyTitle(findings),
          severity: worstSeverity(findings),
          link,
          command: `/diagnose ${ref}`,
          mentions: [],
          claudeCode: true,
        },
        { purpose: `Daily checks: ${findings.length} ${findings.length === 1 ? "finding" : "findings"} (${ref})` },
        { actorId: o.userId ?? null },
      );
      result.router = { status: (res.body as RouterAnswer | null)?.status ?? `answered ${res.status}` };
    } catch (e) {
      result.router = { status: "failed", error: e instanceof Error ? e.message : String(e) };
      deps.errors.report(e, { step: "maintenance-daily:router", userId: o.userId, input: { ref } });
    }

    if (!testMode && !env.claudeTaskConfigured()) {
      result.task = { status: "not_connected", error: "CLAUDE_TASK_FIRE_URL and CLAUDE_TASK_TOKEN aren't set." };
    } else {
      try {
        const res = await claudeTask.fire(
          deps.outbound,
          taskPayload({ build: ROUTER_BUILD_ID, runType: "daily", ref, test: testMode, link, findings }),
          { purpose: `Daily checks: wake the Claude maintenance task (${ref})` },
          { actorId: o.userId ?? null },
        );
        const body = res.body as { claude_code_session_url?: string } | null;
        result.task = res.status < 300 ? { status: "fired", sessionUrl: body?.claude_code_session_url ?? null } : { status: "failed", error: `Answered ${res.status}` };
      } catch (e) {
        result.task = { status: "failed", error: e instanceof Error ? e.message : String(e) };
        deps.errors.report(e, { step: "maintenance-daily:claude-task", userId: o.userId, input: { ref } });
      }
    }
    // The checks themselves ran; a finding isn't the job failing. Not reaching the router is.
    return { recordCount: findings.length, problem: result.router?.status === "failed" ? `Couldn't send ${ref} to the alert router: ${result.router.error}` : null };
  });

  const r = (result ?? { runId: run.id, ref: null, findings: [], notes, router: null, task: null }) as DailyResult;
  const level = !r.findings.length ? "green" : worstSeverity(r.findings) === "critical" || worstSeverity(r.findings) === "high" ? "red" : "amber";
  await deps.healthChecks.record({
    checkName: DAILY_HEALTH_CHECK,
    status: level,
    detail: r.findings.length
      ? `${r.findings.length} ${r.findings.length === 1 ? "finding" : "findings"}: ${r.findings.map((f) => f.summary).join(" ")}`
      : "Clean: every check passed. No message, no AI call.",
    data: { ...r, runId: run.id, runResult: run.result },
  });
  return r;
}

/** Vercel Cron, 7:00 Melbourne. Only a request carrying CRON_SECRET gets through. */
export async function cronDailyChecks(req: Request, deps: Deps): Promise<Response> {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return jsonResponse({ error: "Not allowed." }, 401);
  const r = await runDailyChecks(deps, { userId: null });
  return jsonResponse({ ok: true, findings: r.findings.length, ref: r.ref });
}

export const DAILY_SCENARIOS = {
  now: "Run the 7:00 checks now",
  clean: "Clean day",
  missed_load: "Missed 6:00 load",
} as const;

const body = z.object({ scenario: z.enum(Object.keys(DAILY_SCENARIOS) as [keyof typeof DAILY_SCENARIOS]).default("now") }).strict();

/**
 * System health → Maintenance checks. Admin. "Run now" works live and in test mode.
 * Test mode also has the two seeded days (done scenarios 1 and 2):
 * - Clean day: the morning load runs normally, the outside checks report green, then the checks run.
 * - Missed 6:00 load: the checks run as if the morning load hadn't run since its last run.
 */
export const runDailyChecksNow = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed check runs." }, 400);
  const testMode = await deps.testMode();
  const scenario = parsed.data.scenario;
  if (scenario !== "now" && !testMode) return jsonResponse({ error: "The seeded days only work in test mode." }, 409);
  if (scenario === "clean") {
    await deps.systemState.setTestFaults([]);
    await recordTestOutsideChecks(deps);
    await runDailyLoad(deps, { userId: user.id, fakeVariant: "normal" });
  }
  const r = await runDailyChecks(deps, { userId: user.id, seedMissedLoad: scenario === "missed_load" });
  const message = r.findings.length
    ? `${r.findings.length} ${r.findings.length === 1 ? "finding" : "findings"}: ${r.ref} ${r.router?.status === "failed" ? "couldn't reach the router" : "sent through the router"}; Claude task ${r.task?.status === "fired" ? "fired" : r.task?.status === "not_connected" ? "not connected" : "couldn't be fired"}.`
    : "Clean day: no message, no AI call.";
  return jsonResponse({ message, ...r }, 201);
});
