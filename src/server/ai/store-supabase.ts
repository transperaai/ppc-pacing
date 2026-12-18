import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiOutcome, AiRun, AiStore, AiToolCall } from "../deps";

// Ticket #21: AI run records, the cost log and the cap notices, in Supabase (per world:
// test-mode runs and spend are kept apart from live ones).

type Result<T> = { data: T | null; error: { message: string; code?: string } | null };
function check<T>(res: Result<T>): T | null {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

type RunRow = {
  id: number;
  started_at: string;
  finished_at: string | null;
  user_id: string | null;
  user_name: string;
  question: string;
  model: string;
  outcome: AiOutcome;
  steps: number;
  cost: number | string;
  tool_calls: AiToolCall[] | null;
  draft: string | null;
  answer: string | null;
  problems: string[] | null;
  is_test: boolean;
};

const toRun = (r: RunRow): AiRun => ({
  id: r.id,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  userId: r.user_id,
  userName: r.user_name,
  question: r.question,
  model: r.model,
  outcome: r.outcome,
  steps: r.steps,
  cost: Number(r.cost),
  toolCalls: r.tool_calls ?? [],
  draft: r.draft,
  answer: r.answer,
  problems: r.problems ?? [],
  isTest: r.is_test,
});

export function aiStore(db: SupabaseClient, testMode: () => Promise<boolean>): AiStore {
  return {
    startRun: async (r) =>
      toRun(
        check(
          await db
            .from("ai_runs")
            .insert({ user_id: r.userId, user_name: r.userName, question: r.question, model: r.model, is_test: await testMode() })
            .select("*")
            .single<RunRow>(),
        )!,
      ),
    finishRun: async (id, r) =>
      void check(
        await db
          .from("ai_runs")
          .update({ finished_at: new Date().toISOString(), outcome: r.outcome, steps: r.steps, cost: r.cost, tool_calls: r.toolCalls, draft: r.draft, answer: r.answer, problems: r.problems })
          .eq("id", id),
      ),
    runs: async (limit = 20) =>
      ((check(await db.from("ai_runs").select("*").eq("is_test", await testMode()).order("started_at", { ascending: false }).limit(limit)) ?? []) as RunRow[]).map(toRun),
    purgeBefore: async (at) => {
      const res = await db.from("ai_runs").delete({ count: "exact" }).lt("started_at", at);
      if (res.error) throw new Error(res.error.message);
      return res.count ?? 0;
    },
    logCall: async (c) =>
      void check(
        await db.from("ai_calls").insert({
          run_id: c.runId,
          day: c.day,
          model: c.model,
          cost: c.cost,
          prompt_tokens: c.promptTokens,
          completion_tokens: c.completionTokens,
          status: c.status,
          is_test: await testMode(),
        }),
      ),
    reserve: async (c) => {
      const row = check(
        await db.from("ai_calls").insert({ run_id: c.runId, day: c.day, model: c.model, cost: c.cost, status: null, is_test: await testMode() }).select("id").single<{ id: number }>(),
      );
      return row!.id;
    },
    settle: async (id, c) =>
      void check(await db.from("ai_calls").update({ cost: c.cost, prompt_tokens: c.promptTokens, completion_tokens: c.completionTokens, status: c.status, at: new Date().toISOString() }).eq("id", id)),
    spentOn: async (day) => {
      const rows = (check(await db.from("ai_calls").select("cost").eq("is_test", await testMode()).eq("day", day)) ?? []) as { cost: number | string }[];
      return { spent: rows.reduce((t, r) => t + Number(r.cost), 0), calls: rows.length };
    },
    claimNotice: async (day, kind) => {
      const res = await db.from("ai_notices").insert({ day, kind, is_test: await testMode() });
      if (res.error?.code === "23505") return false;
      if (res.error) throw new Error(res.error.message);
      return true;
    },
  };
}
