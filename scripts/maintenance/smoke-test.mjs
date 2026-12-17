// Ticket #24, done scenario 3 (see .github/workflows/maintenance-smoke-test.yml): fire the
// Claude maintenance task with run type "smoke" and a fresh reference, then wait up to 15
// minutes for the task's message with that reference in the router's open-alerts list.
// Passes when it arrives (and closes it), fails otherwise.
import { fileURLToPath } from "node:url";
import { fireTask, payload } from "./fire-task.mjs";
import { routerCall } from "./router.mjs";

export async function waitForRef({ ref, test, router, tries = 30, delayMs = 30_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  for (let i = 0; i < tries; i++) {
    const res = await routerCall({ ...router, method: "GET", path: `/v1/alerts?status=open&test=${test}` });
    const list = Array.isArray(res.body) ? res.body : res.body?.alerts ?? [];
    const hit = list.find((a) => a.ref === ref);
    if (hit) return hit;
    await sleep(delayMs);
  }
  return null;
}

async function main() {
  const ref = process.env.SMOKE_REF ?? `SMOKE-${Date.now()}`;
  const test = process.env.SMOKE_TEST === "true";
  const router = { url: process.env.ALERT_ROUTER_URL, secret: process.env.ALERT_ROUTER_SECRET };
  const fired = await fireTask({ url: process.env.CLAUDE_TASK_FIRE_URL, token: process.env.CLAUDE_TASK_TOKEN, text: payload({ runType: "smoke", ref, test }) });
  if (fired.status >= 300) throw new Error(`The task's API trigger answered ${fired.status}: ${JSON.stringify(fired.body).slice(0, 300)}`);
  console.log(`Fired: ${fired.body?.claude_code_session_url ?? "(no session link)"}. Waiting for ${ref} in ${test ? "the test channel" : "the alerts channel"}…`);
  const hit = await waitForRef({ ref, test, router });
  if (!hit) throw new Error(`No message with ${ref} arrived within 15 minutes. Open the session above to see what the task did.`);
  console.log(`Arrived: ${hit.ref} "${hit.title}" (Slack ${hit.slackTs ?? hit.slack_ts ?? "posted"}).`);
  await routerCall({ ...router, path: "/v1/alerts/close", body: { ref, test, reason: "Smoke test passed" } });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e.message), process.exit(1)));
