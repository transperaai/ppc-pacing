// Slack message catalogue (the "review every Slack message" ticket): a 9:00 summary on the
// seed with as many of its sections showing as test mode can make, so each one can be reviewed.
// Runs the real code paths in memory (never the shared database).
import { describe, expect, it } from "vitest";
import { SEED } from "@/lib/test-mode/seed";
import { buildSummary } from "@/server/slack-summary";
import { loadSeed } from "@/server/test-mode/handlers";
import { extraUnderspend } from "@/server/test-mode/flights";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runKpiScenario, runPacingScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("Slack catalogue", () => {
  it("a summary with attention lines, KPI alerts, an Extra running and the morning repeats", async () => {
    const deps = memoryDeps({ testMode: true });
    const joe = await deps.users.update(deps.seed({ email: "joe@aperitif.agency", role: "admin" }).id, { name: "Joe" });
    deps.signInAs(joe);
    await loadSeed(deps, joe.id);
    await runDailyLoad(deps, { userId: joe.id });
    expect((await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend: "3200" }), deps)).status).toBe(201);
    expect((await runKpiScenario(post("/api/test-mode/kpi-scenario", { scenario: "leaselab_cpa_100" }), deps)).status).toBe(201);
    await extraUnderspend(post("/api/test-mode/extra-underspend"), deps);
    const s = await buildSummary(deps);
    expect(s.main).toContain("Pacing summary");
    expect(SEED.length).toBeGreaterThan(0);
    if (process.env.SLACK_CAPTURE_RICH) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(process.env.SLACK_CAPTURE_RICH, JSON.stringify(s, null, 2));
    }
  });
});
