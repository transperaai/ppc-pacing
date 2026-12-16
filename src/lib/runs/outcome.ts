// F-25, maintenance kit A2: a job that quietly loads nothing must look as broken as a crash.
export type RunResult = "running" | "succeeded" | "failed";

export type RunOutcome = { result: Exclude<RunResult, "running">; message: string | null };

export function decideOutcome(input: { error?: unknown; recordCount: number; expectsRecords: boolean; problem?: string | null }): RunOutcome {
  if (input.error !== undefined) {
    const msg = input.error instanceof Error ? input.error.message : String(input.error);
    return { result: "failed", message: `Stopped with an error: ${msg}` };
  }
  // A job that finished but stopped part of its work (say one channel's data failed a check) is failed too.
  if (input.problem) return { result: "failed", message: input.problem };
  if (input.expectsRecords && input.recordCount === 0) {
    return { result: "failed", message: "Loaded 0 records where some were expected." };
  }
  return { result: "succeeded", message: null };
}
