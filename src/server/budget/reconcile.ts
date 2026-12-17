import { driftAlerts, findDrift } from "@/lib/budget-check";
import { env } from "@/lib/env";
import type { Alert, Deps, Run } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { readAll } from "../hubspot/read";
import { pipelineId, stages } from "../hubspot/sync";
import { recordRun } from "../runs/record-run";
import { checkMismatches, RECONCILE_DRIFT } from "./mismatch";

export const RECONCILE_JOB = "Nightly HubSpot reconcile";
/** Force reconcile (System health): the same check, on demand (Austin, PR 48). */
export const FORCED_RECONCILE_JOB = "HubSpot reconcile (forced)";
/** The same check for one client, straight after every HubSpot write, so a write can't fail silently (Austin, PR 48). */
export const WRITE_CHECK_JOB = "HubSpot check after a budget save";

const SOURCE: Record<string, string> = {
  [RECONCILE_JOB]: "nightly check",
  [FORCED_RECONCILE_JOB]: "forced reconcile",
  [WRITE_CHECK_JOB]: "check after a budget save",
};

// Ticket #15 (F-08, F-09; AC-17, AC-19).
// - Budget mismatch: whenever a client's total and its active channel budgets stop adding
//   up, from either side, one alert tags the AM; it closes the moment they match. Checked
//   after every HubSpot sync, every Edit budget save and every nightly reconcile.
// - Nightly reconcile (02:00 Melbourne): every budget and status in the app is compared
//   with HubSpot; each difference opens an out-of-sync alert naming the client, field and
//   both values. Nothing is changed, on either side.
// - The same check runs on demand (Force reconcile) and, for the one client, straight after
//   every HubSpot write (Austin, PR 48), so a write that didn't land can't go unnoticed.

/**
 * The reconcile. Reads HubSpot, compares, opens and closes alerts. Changes no budget or status anywhere.
 * With clientIds, only those clients are compared and only their alerts move (the check after a write).
 */
export async function runReconcile(deps: Deps, who: { actorId?: string | null } = {}, opts: { job?: string; clientIds?: string[] } = {}): Promise<Run> {
  const isTest = await deps.testMode();
  const job = opts.job ?? RECONCILE_JOB;
  const source = SOURCE[job] ?? "HubSpot check";
  const inScope = (clientId: string) => !opts.clientIds || opts.clientIds.includes(clientId);
  return recordRun(deps, { name: job, expectsRecords: (await deps.clients.list()).length > 0, isTest, userId: who.actorId }, async (run) => {
    const snapshot = await readAll(deps, { pipelineId: await pipelineId(deps) }, who);
    const [allClients, allDeals, held, marks, open, st] = await Promise.all([
      deps.clients.list(),
      deps.deals.list(),
      deps.budgetEdits.held({ status: "waiting" }),
      deps.budgetEdits.marks(),
      deps.alerts.list({ status: ["open", "known"] }),
      stages(deps, who),
    ]);
    const clients = allClients.filter((c) => inScope(c.id));
    const deals = allDeals.filter((d) => inScope(d.clientId));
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
    const openDrift = open.filter((a: Alert): a is Alert & { clientId: string } => a.type === RECONCILE_DRIFT && a.clientId !== null && inScope(a.clientId));

    // Differences gone since the last check: their alerts close (open or known).
    for (const a of openDrift) {
      if (!found.has(key(a))) await deps.alerts.close({ clientId: a.clientId, channel: a.channel, type: RECONCILE_DRIFT, reason: `App and HubSpot match again (${source})` });
    }
    // Still different: the one alert per client and channel stays, with today's values (open() updates it in place).
    for (const a of alerts) {
      await deps.alerts.open({ type: RECONCILE_DRIFT, prefix: "OS", severity: "high", clientId: a.clientId, channel: a.channel, accountManager: am(a.clientId, a.channel), title: a.title, detail: a.detail, runId: run.id });
    }
    await checkMismatches(deps, { runId: run.id, clientIds: opts.clientIds });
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

/**
 * After a HubSpot write: the reconcile for that client. Never throws, so it can't undo or hide
 * the save's own result; if the check itself can't run, its run is marked failed (Runs, Sentry).
 * Returns the client's open out-of-sync alerts after the check.
 */
export async function checkAfterWrite(deps: Deps, clientId: string, who: { actorId?: string | null } = {}): Promise<{ run: Run | null; drift: Alert[] }> {
  let run: Run | null = null;
  try {
    run = await runReconcile(deps, who, { job: WRITE_CHECK_JOB, clientIds: [clientId] });
  } catch (e) {
    deps.errors.report(e, { step: `job:${WRITE_CHECK_JOB}`, userId: who.actorId, input: { clientId } });
  }
  const drift = (await deps.alerts.list({ status: ["open", "known"] }).catch(() => [] as Alert[])).filter((a) => a.type === RECONCILE_DRIFT && a.clientId === clientId);
  return { run, drift };
}

/** Force reconcile (System health, and Test HubSpot in test mode): the full reconcile, now. */
export const reconcileNow = guarded("hubspot.reconcile", async (_req, { user, deps }) => {
  if (!(await deps.testMode()) && (!env.hubspotPipelineId() || !env.connectorCredentials().hubspot)) {
    return jsonResponse({ error: "HubSpot is not connected yet. Switch test mode on to try the reconcile on the fake portal." }, 409);
  }
  return jsonResponse(await runReconcile(deps, { actorId: user.id }, { job: FORCED_RECONCILE_JOB }), 201);
});
