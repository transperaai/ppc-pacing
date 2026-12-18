import { z } from "zod";
import { guarded, jsonResponse } from "../guard";
import { runCheck } from "../hubspot/sync";
import { runDailyLoad } from "../windsor/daily-load";
import { HUBSPOT_DOWN } from "../outbound/fakes";
import { AI_WRONG_FIGURE } from "@/lib/test-mode/fake-ai";
import type { Deps } from "../deps";

// System health → Health checks (ticket #23, done scenario 1). Test mode only: make
// something go wrong through the real code paths and watch the lights follow.
// - Back to normal: the fake tools answer normally, the morning load and the HubSpot check
//   run cleanly, and the outside checks (backups, restore test, test suite, Sentry usage)
//   report green test results, as GitHub Actions does live.
// - Meta goes stale: the morning load runs with Meta unreachable (other channels normal).
// - HubSpot sync fails: the fake HubSpot refuses the app's token and the check runs, so it
//   fails the way a revoked token would. It keeps failing until Back to normal.
// - AI answers carry a wrong figure (ticket #21): the test AI writes a wrong dollar figure
//   into every /pacing ask answer, so the figure check has something to stop. Until Back to normal.

export const HEALTH_SCENARIOS = {
  normal: "Back to normal",
  meta_stale: "Meta load goes stale",
  hubspot_down: "HubSpot sync fails",
  ai_wrong_figure: "AI answers carry a wrong figure",
} as const;

const body = z.object({ scenario: z.enum(Object.keys(HEALTH_SCENARIOS) as [keyof typeof HEALTH_SCENARIOS]) }).strict();

/** Green results for the checks that run outside the app, marked as test results. */
export async function recordTestOutsideChecks(deps: Deps) {
  const at = deps.now().toISOString();
  await deps.healthChecks.record({ checkName: "backups", status: "green", detail: "Supabase daily backup 2:00 am today; weekly copy outside Vercel and Supabase 2 days ago (test result).", data: { test: true }, checkedAt: at });
  await deps.healthChecks.record({ checkName: "restore_test", status: "green", detail: "restored row counts matched on every table (test result).", data: { test: true }, checkedAt: at });
  await deps.healthChecks.record({ checkName: "tests", status: "green", detail: "All tests passed on main (test result).", data: { test: true }, checkedAt: at });
  await deps.healthChecks.record({ checkName: "sentry_usage", status: "green", detail: "412 of 5,000 errors this month (test result).", data: { errors: 412, test: true }, checkedAt: at });
}

export const runHealthScenario = guarded("jobs.runTest", async (req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Health scenarios only work in test mode." }, 409);
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed health scenarios." }, 400);
  const scenario = parsed.data.scenario;
  const who = { actorId: user.id };
  if (scenario === "normal") {
    await deps.systemState.setTestFaults([]);
    await recordTestOutsideChecks(deps);
    await runCheck(deps, who);
    await runDailyLoad(deps, { userId: user.id, fakeVariant: "normal" });
    return jsonResponse({ message: "Back to normal: clean load, clean HubSpot check, outside checks green." }, 201);
  }
  if (scenario === "meta_stale") {
    await runDailyLoad(deps, { userId: user.id, fakeVariant: "only:facebook:connection_failed" });
    return jsonResponse({ message: "Morning load ran with Meta unreachable. Meta is out of date." }, 201);
  }
  const state = await deps.systemState.get();
  if (scenario === "ai_wrong_figure") {
    await deps.systemState.setTestFaults([...new Set([...state.testFaults, AI_WRONG_FIGURE])]);
    return jsonResponse({ message: "The test AI now puts a wrong figure in its answers. Ask with /pacing ask below; Back to normal stops it." }, 201);
  }
  await deps.systemState.setTestFaults([...new Set([...state.testFaults, HUBSPOT_DOWN])]);
  const run = await runCheck(deps, who);
  return jsonResponse({ message: `HubSpot check ${run.result}: ${run.message ?? ""}`.trim() }, 201);
});
