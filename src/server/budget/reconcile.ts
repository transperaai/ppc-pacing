import { driftAlerts, findDrift } from "@/lib/budget-check";
import { env } from "@/lib/env";
import type { Alert, Deps, Run } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { readAll } from "../hubspot/read";
import { pipelineId, stages } from "../hubspot/sync";
import { recordRun } from "../runs/record-run";
import { checkMismatches, RECONCILE_DRIFT } from "./mismatch";

export const RECONCILE_JOB = "Nightly HubSpot reconcile";

// Ticket #15 (F-08, F-09; AC-17, AC-19).
// - Budget mismatch: whenever a client's total and its active channel budgets stop adding
//   up, from either side, one alert tags the AM; it closes the moment they match. Checked
//   after every HubSpot sync, every Edit budget save and every nightly reconcile.
// - Nightly reconcile (02:00 Melbourne): every budget and status in the app is compared
//   with HubSpot; each difference opens an out-of-sync alert naming the client, field and
//   both values. Nothing is changed, on either side.

/** The nightly reconcile. Reads HubSpot, compares, opens and closes alerts. Changes no budget or status anywhere. */
export async function runReconcile(deps: Deps, who: { actorId?: string | null } = {}): Promise<Run> {
  const isTest = await deps.testMode();
  return recordRun(deps, { name: RECONCILE_JOB, expectsRecords: (await deps.clients.list()).length > 0, isTest, userId: who.actorId }, async (run) => {
    const snapshot = await readAll(deps, { pipelineId: await pipelineId(deps) }, who);
    const [clients, deals, held, marks, open, st] = await Promise.all([
      deps.clients.list(),
      deps.deals.list(),
      deps.budgetEdits.held({ status: "waiting" }),
      deps.budgetEdits.marks(),
      deps.alerts.list({ status: "open" }),
      stages(deps, who),
    ]);
    const drift = findDrift({
      snapshot,
      clients,
      deals,
      stages: st,
      heldDealIds: new Set(held.flatMap((h) => (h.dealId ? [h.dealId] : []))),
      heldTotalClientIds: new Set(held.filter((h) => h.field === "total").map((h) => h.clientId)),
      writing: new Set(marks.filter((m) => m.kind === "writing").map((m) => `${m.objectType}:${m.objectId}`)),
    });
    const alerts = driftAlerts(drift);
    const am = (clientId: string, channel: string | null) =>
      deals.find((d) => d.clientId === clientId && d.channel === channel && d.accountManager)?.accountManager ?? clients.find((c) => c.id === clientId)?.accountManager ?? null;
    const key = (a: { clientId: string; channel: string | null }) => `${a.clientId}|${a.channel ?? ""}`;
    const found = new Map(alerts.map((a) => [key(a), a]));
    const openDrift = open.filter((a: Alert) => a.type === RECONCILE_DRIFT);

    // Differences gone since last night: their alerts close.
    for (const a of openDrift) {
      const now = found.get(key(a));
      if (!now) await deps.alerts.close({ clientId: a.clientId, channel: a.channel, type: RECONCILE_DRIFT, reason: "App and HubSpot match again (nightly check)" });
      else if (now.detail !== a.detail) await deps.alerts.close({ clientId: a.clientId, channel: a.channel, type: RECONCILE_DRIFT, reason: "Values changed (nightly check)" });
    }
    for (const a of alerts) {
      await deps.alerts.open({ type: RECONCILE_DRIFT, prefix: "OS", clientId: a.clientId, channel: a.channel, accountManager: am(a.clientId, a.channel), title: a.title, detail: a.detail, runId: run.id });
    }
    await checkMismatches(deps, { runId: run.id });
    // The record count is the number of records compared (A2: 0 while the app has clients means something broke).
    return { recordCount: snapshot.deals.length + snapshot.companies.length };
  });
}

/** Vercel's schedule calls this once a night (vercel.json). */
export async function scheduledReconcile(req: Request, deps: Deps): Promise<Response> {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return jsonResponse({ error: "Not allowed." }, 401);
  if (!(await deps.testMode()) && (!env.hubspotPipelineId() || !env.connectorCredentials().hubspot)) {
    return jsonResponse({ ok: true, skipped: "HubSpot is not connected yet." });
  }
  const run = await runReconcile(deps);
  return jsonResponse({ ok: run.result === "succeeded", run: run.id });
}

/** "Run the nightly reconcile now" (test HubSpot page). */
export const reconcileNow = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode()) && (!env.hubspotPipelineId() || !env.connectorCredentials().hubspot)) {
    return jsonResponse({ error: "HubSpot is not connected yet. Switch test mode on to try the reconcile on the fake portal." }, 409);
  }
  return jsonResponse(await runReconcile(deps, { actorId: user.id }), 201);
});
