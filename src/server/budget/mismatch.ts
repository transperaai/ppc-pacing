import { BUDGET_MISMATCH, budgetMismatch, mismatchWords } from "@/lib/budget-check";

export { BUDGET_MISMATCH, RECONCILE_DRIFT } from "@/lib/budget-check";
import type { Deps } from "../deps";

// Ticket #15 (F-08; AC-17): the client total against its active channel budgets. One
// "Budget mismatch" alert tags the AM while they differ, from either side; it closes the
// moment they match. Pacing always uses the channel budgets. Checked after every HubSpot
// sync, every Edit budget save and every nightly reconcile.



/** Open or close each client's Budget mismatch alert to match its figures now. Returns how many are open. */
export async function checkMismatches(deps: Deps, o: { clientIds?: string[]; runId?: number | null } = {}): Promise<number> {
  const [clients, deals, open] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.alerts.list({ status: "open" })]);
  const only = o.clientIds ? new Set(o.clientIds) : null;
  let n = 0;
  for (const c of clients) {
    if (only && !only.has(c.id)) continue;
    const m = budgetMismatch(c, deals);
    const current = open.find((a) => a.clientId === c.id && a.type === BUDGET_MISMATCH);
    if (!m) {
      if (current) await deps.alerts.close({ clientId: c.id, channel: null, type: BUDGET_MISMATCH, reason: "Client total and channel budgets match" });
      continue;
    }
    n++;
    const words = mismatchWords(m);
    // The figures moved but still don't add up: the alert says the new ones.
    if (current && current.detail !== words.detail) await deps.alerts.close({ clientId: c.id, channel: null, type: BUDGET_MISMATCH, reason: "Figures changed" });
    if (!current || current.detail !== words.detail) {
      await deps.alerts.open({ type: BUDGET_MISMATCH, prefix: "BM", clientId: c.id, channel: null, accountManager: c.accountManager ?? null, ...words, runId: o.runId ?? null });
    }
  }
  return n;
}

