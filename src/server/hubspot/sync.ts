import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { COMPANY_PROPS, DEAL_PROPS, stageStatuses, TEST_PIPELINE_ID, text, type PipelineStage } from "@/lib/hubspot/fields";
import { reconcile, type Snapshot } from "@/lib/hubspot/reconcile";
import { AM_FROM_OWNER_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { SEED } from "@/lib/test-mode/seed";
import { hubspot } from "../connectors";
import type { ChannelDeal } from "@/lib/clients";
import type { BudgetChange, Deps, Run } from "../deps";
import { loadToday } from "../windsor/daily-load";
import { recordRun } from "../runs/record-run";
import { readAll, readCompanies } from "./read";
import { withoutAppValues } from "../budget/edit";
import { checkMismatches } from "../budget/mismatch";
import { assignSizeBand, followSmallChanges, holdBigChanges } from "../budget/hubspot-changes";

// The HubSpot sync (F-01, F-04, F-05; AC-04, AC-18). A webhook brings in the changed
// companies and deals within seconds; the 15-minute check reads everything and catches
// whatever a webhook missed. Both write through reconcile(), log every difference as
// "From HubSpot" on the Change log, and record a run (A2).

export const WEBHOOK_JOB = "HubSpot webhook";
export const CHECK_JOB = "HubSpot 15-minute check";

export type SyncHow = "webhook" | "check";
export const SYNC_REASON: Record<SyncHow, string> = {
  webhook: "From HubSpot (webhook)",
  check: "From HubSpot (15-minute check)",
};

/** Throws when HubSpot isn't set up for live reads yet. Test mode always uses the fake portal. */
export async function pipelineId(deps: Deps): Promise<string> {
  if (await deps.testMode()) return TEST_PIPELINE_ID;
  const id = env.hubspotPipelineId();
  if (!id) throw new Error("HubSpot is not connected yet: HUBSPOT_PERFORMANCE_PIPELINE_ID is not set.");
  return id;
}

/** Owner ids the snapshot uses (company owner, or an Account Manager field that holds an owner id), to names. */
async function ownerNames(deps: Deps, snap: Snapshot, fromOwner: boolean, who: { actorId?: string | null }) {
  const ids = new Set<string>();
  if (fromOwner) for (const c of snap.companies) { const v = text(c.properties[COMPANY_PROPS.owner]); if (v) ids.add(v); }
  for (const d of snap.deals) { const v = text(d.properties[DEAL_PROPS.accountManager]); if (v && /^\d+$/.test(v)) ids.add(v); }
  const names: Record<string, string> = {};
  // Speed (18 Dec): every owner is looked up at the same time.
  const found = await Promise.all([...ids].map(async (id) => ({ id, res: await hubspot.getOwner(deps.outbound, id, who) })));
  for (const { id, res } of found) {
    const o = res.body as { firstName?: string; lastName?: string; email?: string };
    if (res.status === 200) names[id] = [o.firstName, o.lastName].filter(Boolean).join(" ") || o.email || id;
  }
  return names;
}

/** The Performance Pipeline's stages, as statuses. The deal stage is the status (F-04). */
export async function stages(deps: Deps, who: { actorId?: string | null }) {
  const id = await pipelineId(deps);
  const res = await hubspot.getPipeline(deps.outbound, id, who);
  if (res.status !== 200) throw new Error(`HubSpot answered ${res.status} to reading the Performance Pipeline's stages.`);
  return stageStatuses(((res.body as { stages?: PipelineStage[] }).stages ?? []));
}

export async function applySnapshot(deps: Deps, raw: Snapshot, how: SyncHow, who: { actorId?: string | null } = {}) {
  // Ticket #13: the app's own budget values (its write echo, or values it holds while write-back is off) aren't HubSpot changes.
  // Ticket #14 (F-07): a big HubSpot budget change, or one that clashes with a scheduled app
  // change, is held (pacing keeps the app's value); small ones apply and the client follows below.
  const judged = await holdBigChanges(deps, raw, await withoutAppValues(deps, raw), who);
  const snap = judged.snapshot;
  const [clients, deals, stored, isTest] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.settingsStore.list(), deps.testMode()]);
  const fromOwner = resolveSetting(AM_FROM_OWNER_KEY, stored).value === true;
  const [names, stageMap] = await Promise.all([ownerNames(deps, snap, fromOwner, who), stages(deps, who)]);
  const plan = reconcile({
    snapshot: snap,
    clients,
    deals,
    now: new Date().toISOString(),
    isTest,
    amFromCompanyOwner: fromOwner,
    ownerNames: names,
    stages: stageMap,
    newId: randomUUID,
    knownId: isTest
      ? (kind, hsId) =>
          kind === "company"
            ? SEED.find((c) => c.hubspotCompanyId === hsId)?.id
            : SEED.flatMap((c) => c.deals).find((d) => d.hubspotDealId === hsId)?.id
      : undefined,
  });
  if (plan.clients.length || plan.deals.length || plan.changes.length) await deps.hubspotSync.apply(plan, SYNC_REASON[how]);
  // Ticket #9: a deal's budget changed, so pacing keeps what's been spent and spreads the
  // rest of the new budget from today (F-06's mid-month rule; the 6:00 load has spend to yesterday).
  const changed = budgetChanges(deals, plan.deals, await loadToday(deps));
  if (changed.length) await deps.budgetChanges.record(changed);
  // Ticket #14: the monthly budget moves with a channel change (or the channels share a monthly
  // change), written back to HubSpot and logged, and the AM gets an FYI in Slack.
  if (judged.applied.length) await followSmallChanges(deps, judged.applied, { clients, deals }, SYNC_REASON[how], who);
  // Ticket #15 (F-08): a client whose total or channels changed is checked for a Budget mismatch.
  const touched = [...new Set([...plan.clients.map((c) => c.id), ...plan.deals.map((d) => d.clientId)])];
  if (touched.length) await checkMismatches(deps, { clientIds: touched });
  // Ticket #14: the size band follows the client total.
  for (const id of plan.clients.map((c) => c.id)) await assignSizeBand(deps, id);
  return plan;
}

/** One budget change for each known deal whose monthly budget is now different, effective from `today`. */
export function budgetChanges(before: ChannelDeal[], after: ChannelDeal[], today: string): BudgetChange[] {
  const old = new Map(before.map((d) => [d.id, d]));
  return after.flatMap((d) => {
    const was = old.get(d.id);
    if (!was || (was.monthlyBudget ?? null) === (d.monthlyBudget ?? null)) return [];
    return [{ dealId: d.id, effectiveFrom: today, monthlyBudget: d.monthlyBudget ?? null, previousBudget: was.monthlyBudget ?? null, source: "hubspot" as const }];
  });
}

/** The webhook path: only the companies and deals HubSpot said changed. */
export async function syncChanged(deps: Deps, q: { companyIds: string[]; dealIds: string[] }, who: { actorId?: string | null } = {}): Promise<Run> {
  // The record count is the number of changes the webhook brought in (0 is normal: a repeat delivery).
  return recordRun(deps, { name: WEBHOOK_JOB, expectsRecords: false, isTest: await deps.testMode(), userId: who.actorId }, async () => {
    const snap = await readCompanies(deps, { ...q, pipelineId: await pipelineId(deps) }, who);
    return { recordCount: (await applySnapshot(deps, snap, "webhook", who)).changes.length };
  });
}

/** The 15-minute check: read everything and catch whatever a webhook missed. */
export async function runCheck(deps: Deps, who: { actorId?: string | null } = {}): Promise<Run> {
  const isTest = await deps.testMode();
  const known = (await deps.clients.list()).length;
  // Reading no deals while the app has clients would mean something broke (A2): expect records then.
  return recordRun(deps, { name: CHECK_JOB, expectsRecords: known > 0, isTest, userId: who.actorId }, async () => {
    const snap = await readAll(deps, { pipelineId: await pipelineId(deps) }, who);
    await applySnapshot(deps, snap, "check", who);
    return { recordCount: snap.deals.length };
  });
}
