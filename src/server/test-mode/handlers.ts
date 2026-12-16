import { z } from "zod";
import { CHANNEL_LABELS } from "@/lib/clients";
import { seedLinks, seedRows } from "@/lib/test-mode/seed";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { feedLabel } from "@/lib/windsor-load";
import { hubspot, slack } from "../connectors";
import type { AppUser, Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { recordRun } from "../runs/record-run";
import { windsorTestLoad } from "../runs/test-load";

// Test mode (F-29, maintenance kit A8): load or reset the seed, try the calls that
// would leave the app, and replay any logged call. All Admin only, all refused unless
// test mode is on, so none of them can touch a real system.

export const SEED_JOB = "Load test seed";
export const SLACK_TEST_CHANNEL = "#ppc-pacing";

const NOT_ON = "Switch test mode on first.";

/** Write the seed again: every test client and its deals and exceptions go, then the seed comes back with the same ids. */
export async function loadSeed(deps: Deps, userId: string | null) {
  const rows = seedRows();
  return recordRun(deps, { name: SEED_JOB, expectsRecords: true, isTest: true, userId }, async () => {
    const n = await deps.testSeed.load(rows);
    // Loading the seed removes the old links (with the deals); link the seeded accounts again.
    await linkSeedAccounts(deps, userId);
    return { recordCount: n.clients + n.deals };
  });
}

/** Link the seeded Windsor accounts (ticket #5). Linking one that's already linked does nothing. */
async function linkSeedAccounts(deps: Deps, userId: string | null) {
  for (const l of seedLinks()) {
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
}

export const resetSeed = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: NOT_ON }, 409);
  return jsonResponse(await loadSeed(deps, user.id), 201);
});

const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

/**
 * The plain-text practice summary: one line per client with its AM, channels and monthly
 * budget, and any channel whose figures are out of date (ticket #5) says so.
 */
export async function summaryText(deps: Deps): Promise<string> {
  const [clients, deals, feeds] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.feeds.list()]);
  const now = deps.now();
  const lines = clients.map((c) => {
    const ch = deals
      .filter((d) => d.clientId === c.id && d.channel)
      .map((d) => {
        const label = feedLabel(feeds.find((f) => f.clientId === c.id && f.channel === d.channel), now);
        const flag = label.outOfDate || label.label === "Needs setup: currency" ? ` (${label.label.toLowerCase()})` : "";
        return `${CHANNEL_LABELS[d.channel!]} ${money(d.monthlyBudget ?? 0)}${flag}`;
      })
      .join(", ");
    return `• ${c.name} (AM ${c.accountManager ?? "none"}): ${money(c.totalBudget ?? 0)}/month. ${ch}`;
  });
  return [`Daily pacing summary: ${clients.length} clients`, ...lines, "Pacing figures arrive with the pacing board."].join("\n");
}

async function tryBudgetSave(deps: Deps, user: AppUser) {
  const [clients, deals] = await Promise.all([deps.clients.list(), deps.deals.list()]);
  const first = clients.flatMap((c) => deals.filter((d) => d.clientId === c.id && d.channel && d.hubspotDealId && d.monthlyBudget !== null))[0];
  if (!first) return jsonResponse({ error: "No channel deal to save a budget for. Reset the seed." }, 409);
  const res = await hubspot.saveChannelBudget(
    deps.outbound,
    { dealId: first.hubspotDealId!, dealName: first.dealName, amount: (first.monthlyBudget ?? 0) + 500 },
    { actorId: user.id },
  );
  return jsonResponse(res.call, 201);
}

async function trySlackSummary(deps: Deps, user: AppUser) {
  const res = await slack.postMessage(
    deps.outbound,
    { channel: SLACK_TEST_CHANNEL, text: await summaryText(deps), purpose: "Daily summary to Slack" },
    { actorId: user.id },
  );
  return jsonResponse(res.call, 201);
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
