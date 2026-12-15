// F-25, maintenance kit A2 (ticket #2 AC): "A job that writes zero records where
// some are expected shows as failed." Every job writes start, finish, result and count.
import { describe, expect, it } from "vitest";
import { maskInput } from "@/lib/mask";
import { decideOutcome } from "@/lib/runs/outcome";
import { recordRun } from "@/server/runs/record-run";
import { runTestLoad } from "@/server/runs/test-load";
import { memoryDeps } from "../support/memory-deps";

describe("run outcome", () => {
  it("0 records where some are expected is failed", () => {
    expect(decideOutcome({ recordCount: 0, expectsRecords: true }).result).toBe("failed");
  });
  it("0 records where none are expected is a success", () => {
    expect(decideOutcome({ recordCount: 0, expectsRecords: false }).result).toBe("succeeded");
  });
  it("records loaded is a success", () => {
    expect(decideOutcome({ recordCount: 22, expectsRecords: true })).toEqual({ result: "succeeded", message: null });
  });
  it("an error is a failure even with records", () => {
    expect(decideOutcome({ recordCount: 5, expectsRecords: true, error: new Error("timeout") }).result).toBe("failed");
  });
});

describe("recordRun", () => {
  it("writes start and finish with result and count, and reports a silent empty load to Sentry", async () => {
    const deps = memoryDeps();
    const run = await recordRun(deps, { name: "Morning load", expectsRecords: true }, async () => ({ recordCount: 0 }));
    expect(run).toMatchObject({ result: "failed", recordCount: 0, message: "Loaded 0 records where some were expected." });
    expect(run.finishedAt).toBeTruthy();
    expect(deps.records.errors).toHaveLength(1);
    expect(deps.records.errors[0].ctx.step).toBe("job:Morning load");
  });

  it("a crash is recorded as failed, not left running", async () => {
    const deps = memoryDeps();
    const run = await recordRun(deps, { name: "Morning load", expectsRecords: true }, async () => {
      throw new Error("Windsor timed out");
    });
    expect(run.result).toBe("failed");
    expect(run.message).toContain("Windsor timed out");
  });

  it("a normal load is green and reports nothing", async () => {
    const deps = memoryDeps();
    const run = await recordRun(deps, { name: "Morning load", expectsRecords: true }, async () => ({ recordCount: 22 }));
    expect(run).toMatchObject({ result: "succeeded", recordCount: 22 });
    expect(deps.records.errors).toHaveLength(0);
  });
});

describe("test load (done scenario 4)", () => {
  const post = (response: string) =>
    new Request("http://test/api/runs/test-load", { method: "POST", body: JSON.stringify({ response }), headers: { "content-type": "application/json" } });

  function world() {
    const deps = memoryDeps();
    const admin = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
    const editor = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    deps.records.addClient({ name: "Aussie Buckets", sizeBand: "medium", channels: ["google_ads", "meta", "microsoft"] });
    deps.records.addClient({ name: "MUJI", sizeBand: "medium", channels: ["meta", "tiktok", "google_ads"] });
    deps.signInAs(admin);
    return { deps, editor };
  }

  it("an empty response for accounts that should have spend is marked failed with 0 records", async () => {
    const { deps } = world();
    const res = await runTestLoad(post("empty"), deps);
    expect(res.status).toBe(201);
    expect((await deps.runs.list())[0]).toMatchObject({ result: "failed", recordCount: 0, expectsRecords: true, isTest: true });
  });

  it("a normal response loads one row per seeded account and is green", async () => {
    const { deps } = world();
    await runTestLoad(post("normal"), deps);
    expect((await deps.runs.list())[0]).toMatchObject({ result: "succeeded", recordCount: 6 });
  });

  it("only an Admin can run it", async () => {
    const { deps, editor } = world();
    deps.signInAs(editor);
    expect((await runTestLoad(post("empty"), deps)).status).toBe(403);
  });
});

describe("error records mask client data (rule 10)", () => {
  it("keeps the shape but no text or amounts", () => {
    expect(maskInput({ client: "MUJI", budget: 5000, active: true, tags: ["a"] })).toEqual({
      client: "[text, 4 chars]",
      budget: "[number, 4 digits]",
      active: true,
      tags: ["[text, 1 chars]"],
    });
  });
});
