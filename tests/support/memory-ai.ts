import type { AiRun, AiStore } from "@/server/deps";

// In-memory stand-in for src/server/ai/store-supabase.ts (ticket #21).
export function memoryAi(testMode: () => Promise<boolean>, now: () => Date) {
  const runs: AiRun[] = [];
  const calls: { id: number; runId: number | null; day: string; model: string; cost: number; isTest: boolean }[] = [];
  const notices = new Set<string>();
  const store: AiStore = {
    startRun: async (r) => {
      const run: AiRun = { id: runs.length + 1, startedAt: now().toISOString(), finishedAt: null, ...r, outcome: "running", steps: 0, cost: 0, toolCalls: [], draft: null, answer: null, problems: [], isTest: await testMode() };
      runs.push(run);
      return structuredClone(run);
    },
    finishRun: async (id, r) => void Object.assign(runs.find((x) => x.id === id)!, r, { finishedAt: now().toISOString() }),
    runs: async (limit = 20) => {
      const t = await testMode();
      return runs.filter((r) => r.isTest === t).reverse().slice(0, limit).map((r) => structuredClone(r));
    },
    purgeBefore: async (at) => {
      const before = runs.length;
      for (let i = runs.length - 1; i >= 0; i--) if (runs[i].startedAt < at) runs.splice(i, 1);
      return before - runs.length;
    },
    logCall: async (c) => void calls.push({ id: calls.length + 1, runId: c.runId, day: c.day, model: c.model, cost: c.cost, isTest: await testMode() }),
    reserve: async (c) => {
      const id = calls.length + 1;
      calls.push({ id, runId: c.runId, day: c.day, model: c.model, cost: c.cost, isTest: await testMode() });
      return id;
    },
    settle: async (id, c) => void (calls.find((x) => x.id === id)!.cost = c.cost),
    spentOn: async (day) => {
      const t = await testMode();
      const mine = calls.filter((c) => c.isTest === t && c.day === day);
      return { spent: mine.reduce((s, c) => s + c.cost, 0), calls: mine.length };
    },
    claimNotice: async (day, kind) => {
      const k = `${await testMode()}|${day}|${kind}`;
      if (notices.has(k)) return false;
      notices.add(k);
      return true;
    },
  };
  return { store, runs, calls, notices };
}
