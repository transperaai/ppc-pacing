// Wake the Claude maintenance task through its API trigger (ticket #24; maintenance kit
// checks/CHECKS.md). The text carries the build, run type and findings; the task treats it
// as data and follows maintenance/procedures/scheduled-runs.md.
//
//   CLAUDE_TASK_FIRE_URL=… CLAUDE_TASK_TOKEN=… node scripts/maintenance/fire-task.mjs --run-type smoke --ref SMOKE-123
import { fileURLToPath } from "node:url";
import { arg } from "./lib.mjs";

export const CLAUDE_FIRE_BETA = "experimental-cc-routine-2026-04-01";

export async function fireTask({ url, token, text, fetchImpl = fetch }) {
  if (!url || !token) throw new Error("Set CLAUDE_TASK_FIRE_URL and CLAUDE_TASK_TOKEN.");
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "anthropic-beta": CLAUDE_FIRE_BETA, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const raw = await res.text();
  let body = raw;
  try {
    body = JSON.parse(raw);
  } catch {
    // keep the text
  }
  return { status: res.status, body };
}

export const payload = ({ runType, ref, test = false, link = null, findings = [] }) => JSON.stringify({ build: "ppc-pacing", run_type: runType, ref, test, link, findings });

async function main() {
  const text = payload({ runType: arg("run-type", "smoke"), ref: arg("ref"), test: arg("test", false) === true });
  const res = await fireTask({ url: process.env.CLAUDE_TASK_FIRE_URL, token: process.env.CLAUDE_TASK_TOKEN, text });
  console.log(JSON.stringify({ status: res.status, session: res.body?.claude_code_session_url ?? null }));
  if (res.status >= 300) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e.message), process.exit(1)));
