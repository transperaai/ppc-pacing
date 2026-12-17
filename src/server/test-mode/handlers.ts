import { z } from "zod";
import { seedPortal } from "@/lib/test-mode/fake-hubspot";
import { seedLinks, seedRows } from "@/lib/test-mode/seed";
import { SEED_KPIS } from "@/lib/test-mode/seed-kpis";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { hubspot } from "../connectors";
import type { AppUser, Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { recordRun } from "../runs/record-run";
import { windsorTestLoad } from "../runs/test-load";
import { checkWindsorAccounts } from "../windsor/accounts";
import { postDailySummary } from "../slack-summary";
import { dayLabel } from "@/lib/slack-summary";

// Test mode (F-29, maintenance kit A8): load or reset the seed, try the calls that
// would leave the app, and replay any logged call. All Admin only, all refused unless
// test mode is on, so none of them can touch a real system.

export const SEED_JOB = "Load test seed";
export { SLACK_TEST_CHANNEL } from "../slack-summary";

const NOT_ON = "Switch test mode on first.";

/** Write the seed again: every test client and its deals and exceptions go, then the seed comes back with the same ids. */
export async function loadSeed(deps: Deps, userId: string | null, o: { without?: string[] } = {}) {
  const rows = seedRows(o.without);
  return recordRun(deps, { name: SEED_JOB, expectsRecords: true, isTest: true, userId }, async () => {
    // Ticket #16: back to the seed's today (15 Dec) after any time travel.
    await deps.testClock.set(null);
    // Ticket #12: test summaries posted before the reset are forgotten, so the day can be sent again.
    await deps.slackPosts.clearTest();
    // The fake HubSpot portal starts as the seed too, so the app and "HubSpot" agree.
    await deps.testPortal.replace(seedPortal(o.without));
    const n = await deps.testSeed.load(rows);
    // Ticket #17: the seeded clients' KPI setups (the seed load removed the old ones with the clients).
    for (const setup of SEED_KPIS.filter((k) => !o.without?.includes(k.clientId))) await deps.kpis.save({ setup, actor: null, reason: "Test seed", log: [] });
    // Loading the seed removes the old links (with the deals); link the seeded accounts again.
    await linkSeedAccounts(deps, userId);
    // Ticket #8: Windsor's account list goes back to the seed's (nothing connected later, nothing ignored) and is read again.
    await deps.testWindsor.clear();
    await deps.windsorAccounts.resetTest();
    await checkWindsorAccounts(deps, { userId });
    return { recordCount: n.clients + n.deals };
  });
}

/** Link the seeded Windsor accounts (ticket #5). Linking one that's already linked does nothing. */
async function linkSeedAccounts(deps: Deps, userId: string | null) {
  const dealIds = new Set((await deps.deals.list()).map((d) => d.id));
  for (const l of seedLinks().filter((l) => dealIds.has(l.dealId))) {
    await deps.linkedAccounts.link({ dealId: l.dealId, connector: WINDSOR_CONNECTORS[l.channel], accountId: l.accountId, accountName: l.accountName, linkedBy: userId });
  }
}

/**
 * Called when test mode is switched on: the first time, the seed is loaded so the board
 * isn't empty. A seed loaded before links existed gets its accounts linked.
 */
export async function ensureSeed(deps: Deps, userId: string | null) {
  if (!(await deps.testSeed.isLoaded())) await loadSeed(deps, userId);
  else if ((await deps.linkedAccounts.list()).length === 0) await linkSeedAccounts(deps, userId);
  if ((await deps.windsorAccounts.list()).length === 0) await checkWindsorAccounts(deps, { userId });
}

export const resetSeed = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: NOT_ON }, 409);
  return jsonResponse(await loadSeed(deps, user.id), 201);
});

// Ticket #12: the real 9:00 summary replaced the practice one; these names stay for the older tests.
export { buildSummary, summaryText, type Summary } from "../slack-summary";

async function tryBudgetSave(deps: Deps, user: AppUser) {
  const [clients, deals] = await Promise.all([deps.clients.list(), deps.deals.list()]);
  const first = clients.flatMap((c) => deals.filter((d) => d.clientId === c.id && d.channel && d.hubspotDealId && d.monthlyBudget !== null))[0];
  if (!first) return jsonResponse({ error: "No channel deal to save a budget for. Reset the seed." }, 409);
  const res = await hubspot.saveChannelBudget(
    deps.outbound,
    // The same amount it has, so the fake portal (which now keeps writes, ticket #13) stays in step with the app.
    { dealId: first.hubspotDealId!, dealName: first.dealName, amount: first.monthlyBudget ?? 0 },
    { actorId: user.id },
  );
  return jsonResponse(res.call, 201);
}

/** The 9:00 summary for test mode's today, guarded by its date key like the real one. */
async function trySlackSummary(deps: Deps, user: AppUser) {
  const out = await postDailySummary(deps, { actorId: user.id });
  if (out.posted) return jsonResponse({ ...out, message: `The summary for ${dayLabel(out.day)} posted, with ${out.threads} AM thread${out.threads === 1 ? "" : "s"}. See the Slack test log.` }, 201);
  // Not posting at the weekend, or twice for one day, is the rule working: say so, not an error.
  return out.why === "failed" ? jsonResponse({ ...out, error: out.message }, 502) : jsonResponse(out, 200);
}

const tryBody = z.object({ action: z.enum(["budget_save", "slack_summary", "windsor_load"]) }).strict();

/** Scenario 2: run a budget save, a Slack summary or a Windsor load, and see that only fake responses come back. */
export const tryOutbound = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = tryBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose what to try." }, 400);
  if (!(await deps.testMode())) return jsonResponse({ error: NOT_ON }, 409);
  switch (parsed.data.action) {
    case "budget_save":
      return tryBudgetSave(deps, user);
    case "slack_summary":
      return trySlackSummary(deps, user);
    case "windsor_load":
      return jsonResponse(await windsorTestLoad(deps, { response: "normal", userId: user.id }), 201);
  }
});

/** A8 replay: re-run any logged call in test mode with exactly the response it got then (used by /diagnose). */
export const replayCall = guarded("jobs.runTest", async (_req, { user, deps, params }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: NOT_ON }, 409);
  const id = Number(params.id);
  const call = Number.isSafeInteger(id) ? await deps.outboundLog.get(id) : null;
  if (!call) return jsonResponse({ error: "No such call." }, 404);
  if (call.status === null) return jsonResponse({ error: "That call got no response, so there is nothing to replay." }, 409);
  if (call.service === "windsor") {
    return jsonResponse(await windsorTestLoad(deps, { response: "normal", userId: user.id, replay: call }), 201);
  }
  const res = await deps.outbound.call(
    {
      service: call.service,
      method: call.method as "GET" | "POST" | "PATCH",
      url: call.url,
      body: call.requestBody ?? undefined,
      purpose: call.purpose.replace(/^Replay of call #\d+: /, ""),
    },
    { actorId: user.id, replay: call },
  );
  return jsonResponse(res.call, 201);
});
