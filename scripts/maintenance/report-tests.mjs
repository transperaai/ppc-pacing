#!/usr/bin/env node
// CI on main (ticket #23): report the test suite's result to System health's Tests light.
import { config, recordCheck } from "./lib.mjs";

const outcome = process.env.OUTCOME ?? "unknown";
const sha = (process.env.GITHUB_SHA ?? "").slice(0, 7);
const passed = outcome === "success";
await recordCheck(config(), {
  name: "tests",
  status: passed ? "green" : "red",
  detail: passed ? `All tests passed on main (${sha}).` : `Tests ${outcome} on main (${sha}). See the CI run.`,
  data: { outcome, sha, run: `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` },
});
console.log(`Reported ${outcome} for ${sha}.`);
