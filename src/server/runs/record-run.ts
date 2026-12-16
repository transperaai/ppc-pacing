import { decideOutcome } from "@/lib/runs/outcome";
import type { Deps, Run } from "../deps";

/**
 * Every job runs through this (A2): it writes the start, then the finish with the
 * result and record count. A job that loads 0 records where some are expected is
 * marked failed, not green, and reported like a crash.
 */
export async function recordRun(
  deps: Pick<Deps, "runs" | "errors">,
  job: { name: string; expectsRecords: boolean; isTest?: boolean; userId?: string | null },
  work: (run: Run) => Promise<{ recordCount: number; problem?: string | null }>,
): Promise<Run> {
  const run = await deps.runs.start({ job: job.name, expectsRecords: job.expectsRecords, isTest: job.isTest ?? false });
  let recordCount = 0;
  let problem: string | null = null;
  let error: unknown;
  try {
    const done = await work(run);
    recordCount = done.recordCount;
    problem = done.problem ?? null;
  } catch (e) {
    error = e;
  }
  const outcome = decideOutcome({ error, recordCount, expectsRecords: job.expectsRecords, problem });
  const finished = await deps.runs.finish(run.id, { result: outcome.result, recordCount, message: outcome.message });
  if (outcome.result === "failed") {
    deps.errors.report(error ?? new Error(`${job.name}: ${outcome.message}`), {
      step: `job:${job.name}`,
      userId: job.userId,
      input: { runId: run.id, recordCount, expectsRecords: job.expectsRecords },
    });
  }
  return finished;
}
