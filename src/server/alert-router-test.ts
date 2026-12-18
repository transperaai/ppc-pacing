import { ROUTER_SEVERITY, pacingCommand, type RouterAlert, type RouterAnswer } from "@/lib/alert-router";
import { testAlertMessage } from "@/lib/slack-messages";
import { env } from "@/lib/env";
import { SEED } from "@/lib/test-mode/seed";
import { router } from "./connectors";
import { guarded, jsonResponse } from "./guard";

// System health → Alert router → Send a test alert (ticket #11, done scenario 1 and the
// QA checklist). Sends the same test Critical overspend for Aussie Buckets each time, so
// sending it twice within the router's dedupe window shows the second is counted, not
// posted. Always marked as a test: the router posts it to the build's test channel.
// In test mode the app answers for the router and nothing leaves the app; with test mode
// off it really goes to the router on Cloudflare.

export const TEST_ALERT_REF = "PA-TEST";

export function testAlert(): RouterAlert {
  const aussie = SEED.find((c) => c.name === "Aussie Buckets")!;
  const link = `${env.appUrl()}/clients/${aussie.id}`;
  // Message 1 exactly, marked as a test (Austin's Slack review, issue 61).
  const m = testAlertMessage(
    { clientName: "Aussie Buckets", channel: "google_ads", appLink: link, accountId: null },
    { spentYesterday: 412.5, dataTo: null, spent: 3200, expected: 2709.68, budget: 6000, forecast: 6960.28, variance: 0.181, criticalBecause: "spend" },
  );
  return {
    source: "test",
    test: true,
    ref: TEST_ALERT_REF,
    title: m.title,
    layout: m.layout,
    severity: ROUTER_SEVERITY.critical,
    link,
    command: pacingCommand("Aussie Buckets"),
    mentions: [],
  };
}

const MESSAGES: Record<RouterAnswer["status"], (a: RouterAnswer) => string> = {
  posted: (a) => `Posted to the test Slack channel as ${a.ref}.`,
  duplicate: (a) => `Counted as a repeat of ${a.ref} (${a.count} times), not posted again.`,
  held: (a) => `The router has ${a.ref} but can't reach Slack yet; it retries every 5 minutes.`,
  failed: (a) => `The router has ${a.ref} but Slack refused it: ${a.error ?? "no reason given"}. It retries every 5 minutes.`,
};

export const sendTestAlert = guarded("jobs.runTest", async (_req, { user, deps }) => {
  const live = !(await deps.testMode());
  if (live && !env.alertRouterConfigured()) return jsonResponse({ error: "The alert router isn't connected yet: ALERT_ROUTER_URL and ALERT_ROUTER_SECRET aren't set." }, 409);
  try {
    const res = await router.send(deps.outbound, testAlert(), { purpose: "Test alert to the alert router" }, { actorId: user.id });
    const answer = res.body as RouterAnswer & { error?: string };
    if (res.status >= 400 || !answer?.status) return jsonResponse({ error: `The router said no (${res.status}): ${answer?.error ?? "no reason given"}`, call: res.call }, 502);
    return jsonResponse({ ...answer, message: MESSAGES[answer.status](answer), call: res.call }, 201);
  } catch (e) {
    return jsonResponse({ error: `Couldn't reach the alert router: ${e instanceof Error ? e.message : String(e)}` }, 502);
  }
});
