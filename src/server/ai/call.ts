import { routerTitle } from "@/lib/alert-router";
import { agencyToday } from "@/lib/client-state";
import { env } from "@/lib/env";
import { AI_KEYS } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { router } from "../connectors";
import type { Deps } from "../deps";
import type { ToolSpec } from "./tools";

// Ticket #21 (maintenance kit A4, A5): the one door for every AI call in the app. It
// - reads the model from Settings (AI model),
// - checks the daily cap before every call: if the call could take the day past the cap
//   (today's spend plus what a call has cost today on average) nothing is called and the
//   caller gets "capped" (the alerts channel hears once a day),
// - calls OpenRouter through the HTTP layer (test mode: the stand-in model, nothing spent),
//   retrying a busy or failed call with growing waits,
// - logs each call's cost from OpenRouter's answer (usage.cost, US$), against today's
//   Melbourne day,
// - warns the alerts channel once a day when the day's spend passes 80% of the cap.

export const OPENROUTER_CHAT = "https://openrouter.ai/api/v1/chat/completions";
/** Retries after the first try, and the waits before each (A6: growing waits). */
export const RETRY_WAITS_MS = [1000, 3000];
export const WARN_AT = 0.8;
/** The most a single answer may write. Keeps every call small. */
export const MAX_TOKENS = 700;
/** The longest one AI call may take. */
export const CALL_TIMEOUT_MS = 25_000;

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolCall = { id: string; type?: "function"; function: { name: string; arguments: string } };

export type AiSettings = { askOn: boolean; model: string; dailyCap: number };

export async function aiSettings(deps: Deps): Promise<AiSettings> {
  const stored = await deps.settingsStore.list();
  return {
    askOn: resolveSetting(AI_KEYS.askOn, stored).value === true,
    model: String(resolveSetting(AI_KEYS.model, stored).value),
    dailyCap: Number(resolveSetting(AI_KEYS.dailyCap, stored).value),
  };
}

/** `perCall`: the day's average cost of one call so far (0 before the first), what the next call is expected to cost. */
export type CapState = { day: string; spent: number; cap: number; share: number; perCall: number };

export async function capState(deps: Deps, cap?: number): Promise<CapState> {
  const day = agencyToday(deps.now());
  const c = cap ?? (await aiSettings(deps)).dailyCap;
  const { spent, calls } = await deps.ai.spentOn(day);
  return { day, spent, cap: c, share: c > 0 ? spent / c : 1, perCall: calls ? spent / calls : 0 };
}

const usd = (n: number) => `US$${n.toFixed(n < 0.1 ? 3 : 2)}`;
const refDay = (day: string) => day.replace(/-/g, "");

/** Tell the alerts channel, once a day per kind, through the alert router. Never blocks the answer. */
async function notice(deps: Deps, s: CapState, kind: "warning" | "stop", actorId: string | null) {
  try {
    if (!(await deps.ai.claimNotice(s.day, kind))) return;
    const ref = `SPD-${refDay(s.day)}${kind === "warning" ? "1" : "2"}`;
    const title =
      kind === "warning"
        ? `AI spend at ${Math.round(s.share * 100)}% of today's cap: ${usd(s.spent)} of US$${s.cap.toFixed(2)}. /pacing ask stops at the cap.`
        : `AI daily cap reached: ${usd(s.spent)} of US$${s.cap.toFixed(2)}. /pacing ask is stopped until tomorrow (Melbourne).`;
    await router.send(
      deps.outbound,
      { source: "app", test: await deps.testMode(), ref, title: routerTitle(title), severity: kind === "warning" ? "medium" : "high", link: `${env.appUrl()}/system-health`, command: `/diagnose ${ref}`, mentions: [] },
      { purpose: kind === "warning" ? "AI spend passed 80% of the daily cap" : "AI daily cap reached" },
      { actorId },
    );
  } catch (e) {
    deps.errors.report(e, { step: `ai:cap-${kind}`, userId: actorId });
  }
}

export type AiCallResult =
  | { ok: true; message: { content: string | null; tool_calls?: ToolCall[] }; cost: number }
  | { ok: false; reason: "capped"; state: CapState }
  | { ok: false; reason: "failed"; error: string; cost: number };

type OpenRouterBody = {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
  usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
};

/** One AI call, through the door. */
/** US$ per token (prompt, completion) for the models offered, from OpenRouter's price list. Only used when an answer doesn't carry its cost, and to cost a call before it's made. */
export const MODEL_PRICES: Record<string, { prompt: number; completion: number }> = {
  "anthropic/claude-haiku-5.5": { prompt: 0.1e-6, completion: 0.5e-6 },
  "anthropic/claude-sonnet-5.5": { prompt: 2e-6, completion: 10e-6 },
};
/** Unknown model: price it as the dearest one offered, so a missing price can only make the cap stricter. */
const priceOf = (model: string) => MODEL_PRICES[model] ?? { prompt: 2e-6, completion: 10e-6 };

/** The most a call can cost: its prompt (about 4 characters a token) and a full-length answer. */
export function worstCallCost(model: string, messages: unknown, tools?: unknown): number {
  const p = priceOf(model);
  return (Math.ceil(JSON.stringify([messages, tools ?? null]).length / 4) * p.prompt) + MAX_TOKENS * p.completion;
}

/** One AI call, through the door. `deadline` (epoch ms): the question's time limit; the call and its retries stop there. */
export async function callAi(
  deps: Deps,
  q: { runId: number | null; messages: ChatMessage[]; tools?: ToolSpec[]; actorId: string | null; settings?: AiSettings; /** This run's last call's cost. */ expectedCost?: number; deadline?: number },
): Promise<AiCallResult> {
  const settings = q.settings ?? (await aiSettings(deps));
  const before = await capState(deps, settings.dailyCap);
  // Past 80% already (the cap was lowered, or a call took it there): the warning goes first, once a day.
  if (before.share >= WARN_AT) await notice(deps, before, "warning", q.actorId);
  // Never past the cap: the next call is expected to cost what calls have cost today (or this run's last call, if more).
  const expected = Math.max(before.perCall, q.expectedCost ?? 0);
  if (before.spent >= before.cap || before.spent + expected > before.cap + 1e-9) {
    await notice(deps, before, "stop", q.actorId);
    return { ok: false, reason: "capped", state: before };
  }
  // Hold the call's cost against the day first, then look again: questions asked at the same moment
  // all see each other's holds, so together they can't pass the cap (at worst one of them stops early).
  const hold = Math.max(expected, worstCallCost(settings.model, q.messages, q.tools));
  const holdId = await deps.ai.reserve({ runId: q.runId, day: before.day, model: settings.model, cost: hold });
  const held = await capState(deps, settings.dailyCap);
  if (held.spent - hold + expected > held.cap + 1e-9) {
    await deps.ai.settle(holdId, { cost: 0, promptTokens: null, completionTokens: null, status: null });
    const now = { ...held, spent: held.spent - hold, share: held.cap > 0 ? (held.spent - hold) / held.cap : 1 };
    await notice(deps, now, "stop", q.actorId);
    return { ok: false, reason: "capped", state: now };
  }

  let cost = 0;
  let lastError = "";
  let settled = false;
  try {
    for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
      if (attempt > 0) {
        if (q.deadline && deps.now().getTime() + RETRY_WAITS_MS[attempt - 1] >= q.deadline) break;
        await deps.sleep(RETRY_WAITS_MS[attempt - 1]);
      }
      const left = q.deadline ? q.deadline - deps.now().getTime() : CALL_TIMEOUT_MS;
      if (left <= 0) {
        lastError ||= "Out of time for this question.";
        break;
      }
      let status: number | null = null;
      let body: OpenRouterBody | null = null;
      try {
        const res = await deps.outbound.call(
          {
            service: "ai",
            method: "POST",
            url: OPENROUTER_CHAT,
            body: { model: settings.model, messages: q.messages, ...(q.tools ? { tools: q.tools, tool_choice: "auto" } : {}), max_tokens: MAX_TOKENS, temperature: 0 },
            purpose: `/pacing ask: AI call${q.runId ? ` (run ${q.runId})` : ""}`,
            timeoutMs: Math.min(left, CALL_TIMEOUT_MS),
          },
          { actorId: q.actorId },
        );
        status = res.status;
        body = (res.body ?? null) as OpenRouterBody | null;
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
      if (status === null) continue;
      // The cost from OpenRouter's answer; if it isn't there, worked out from the tokens (or the most it could have been).
      const u = body?.usage;
      const p = priceOf(settings.model);
      const callCost =
        typeof u?.cost === "number" && Number.isFinite(u.cost)
          ? u.cost
          : u?.prompt_tokens !== undefined || u?.completion_tokens !== undefined
            ? (u?.prompt_tokens ?? 0) * p.prompt + (u?.completion_tokens ?? 0) * p.completion
            : status < 400
              ? worstCallCost(settings.model, q.messages, q.tools)
              : 0;
      cost += callCost;
      const tokens = { promptTokens: u?.prompt_tokens ?? null, completionTokens: u?.completion_tokens ?? null, status };
      if (!settled) {
        await deps.ai.settle(holdId, { cost: callCost, ...tokens });
        settled = true;
      } else await deps.ai.logCall({ runId: q.runId, day: before.day, model: settings.model, cost: callCost, ...tokens });
      const message = body?.choices?.[0]?.message;
      if (status < 400 && message) {
        const after = await capState(deps, settings.dailyCap);
        if (after.share >= WARN_AT) await notice(deps, after, "warning", q.actorId);
        return { ok: true, message: { content: message.content ?? null, ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) }, cost };
      }
      lastError = `OpenRouter answered ${status}${body?.error?.message ? `: ${body.error.message}` : ""}`;
      // Only a busy or failing service is worth another try; a refused request (no credit, bad key) isn't.
      if (status < 500 && status !== 429 && status !== 408) break;
    }
  } finally {
    // A call that never answered costs nothing: let the hold go.
    if (!settled) await deps.ai.settle(holdId, { cost: 0, promptTokens: null, completionTokens: null, status: null });
  }
  return { ok: false, reason: "failed", error: lastError || "No answer from OpenRouter.", cost };
}
