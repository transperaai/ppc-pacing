import { z } from "zod";
import { agencyToday, clientView, lineState } from "@/lib/client-state";
import { accountLabel, nothingToPace, unmappedAccounts } from "@/lib/linking";
import { CHANNEL_LABELS } from "@/lib/clients";
import { seedPortal } from "@/lib/test-mode/fake-hubspot";
import { seedLinks, seedRows } from "@/lib/test-mode/seed";
import { SEED_KPIS } from "@/lib/test-mode/seed-kpis";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { feedLabel } from "@/lib/windsor-load";
import { flightStatusSuffix, runningOn } from "@/lib/flights";
import { hubspot, slack } from "../connectors";
import type { AppUser, Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { recordRun } from "../runs/record-run";
import { windsorTestLoad } from "../runs/test-load";
import { checkWindsorAccounts } from "../windsor/accounts";
import { summaryFlights } from "../flights";
import { loadToday } from "../windsor/daily-load";
import { winnersForThread, winnersScan } from "../winners";
import { scanWindow } from "@/lib/winners";

// Test mode (F-29, maintenance kit A8): load or reset the seed, try the calls that
// would leave the app, and replay any logged call. All Admin only, all refused unless
// test mode is on, so none of them can touch a real system.

export const SEED_JOB = "Load test seed";
export const SLACK_TEST_CHANNEL = "#ppc-pacing";

const NOT_ON = "Switch test mode on first.";

/** Write the seed again: every test client and its deals and exceptions go, then the seed comes back with the same ids. */
export async function loadSeed(deps: Deps, userId: string | null, o: { without?: string[] } = {}) {
  const rows = seedRows(o.without);
  return recordRun(deps, { name: SEED_JOB, expectsRecords: true, isTest: true, userId }, async () => {
    // Ticket #16: back to the seed's today (15 Dec) after any time travel.
    await deps.testClock.set(null);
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

const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

export type Summary = {
  main: string;
  /** One thread per AM, listing only their live clients (F-05: a new AM gets the client from the next summary). */
  threads: { am: string; text: string }[];
  /** "Removed in HubSpot" lines listed in this summary; each is listed once. */
  removals: { clientIds: string[]; dealIds: string[] };
  /** Ended Extras listed in this summary (ticket #16); each is listed once. */
  extrasEnded: string[];
};

/** The practice 9:00 summary. Ticket #12 posts the real one with pacing figures; the grouping and the removed list are the same. */
export async function buildSummary(deps: Deps, today = agencyToday()): Promise<Summary> {
  const [clients, deals, feeds, links, accounts] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.feeds.list(), deps.linkedAccounts.list(), deps.windsorAccounts.list()]);
  const linked = new Set(links.map((l) => l.dealId));
  const now = deps.now();
  // Ticket #5: a channel whose figures are out of date (or need a currency fix) says so.
  const feedFlag = (clientId: string, channel: string) => {
    const label = feedLabel(feeds.find((f) => f.clientId === clientId && f.channel === channel), now);
    return label.outOfDate || label.label === "Needs setup: currency" ? ` (${label.label.toLowerCase()})` : "";
  };
  const views = clients.map((c) => ({ c, v: clientView(c, deals, today, linked) }));
  // Ticket #16: Extras ended since the last summary, Budget missing, and the Extra running on each channel.
  const flights = await summaryFlights(deps);
  const running = (dealId: string) => runningOn(flights.extras.filter((x) => x.dealId === dealId), flights.today);
  const live = views.filter((x) => x.v.active);

  const removedClients = clients.filter((c) => c.removedInHubspotAt && !c.removalReportedAt);
  const removedDeals = deals.filter((d) => d.removedInHubspotAt && !d.removalReportedAt && !removedClients.some((c) => c.id === d.clientId));
  const nameOf = (id: string) => clients.find((c) => c.id === id)?.name ?? "";
  const removedLines = [
    ...removedClients.map((c) => c.name),
    ...removedDeals.map((d) => (d.channel ? `${nameOf(d.clientId)} ${CHANNEL_LABELS[d.channel]}` : d.dealName)),
  ];
  const needsSetup = live.flatMap((x) => x.v.liveLines.filter((d) => !d.channel).map((d) => d.dealName));
  // Ticket #8: listed in every summary until linked or ignored (F-02), and deals with a budget and no account (F-03).
  const unmapped = unmappedAccounts(accounts, links, deps.now()).map((a) => `${a.accountName} (${accountLabel(a)})`);
  const noAccount = nothingToPace(clients, deals, linked, today).map(({ client, deal }) => `${client.name} ${CHANNEL_LABELS[deal.channel!]} ${money(deal.monthlyBudget ?? 0)}`);

  const main = [
    `Daily pacing summary: ${live.length} active client${live.length === 1 ? "" : "s"}${views.length > live.length ? `, ${views.length - live.length} not active` : ""}. Each AM's clients are in the thread below.`,
    ...(removedLines.length ? [`Removed in HubSpot: ${removedLines.join(", ")}`] : []),
    ...(needsSetup.length ? [`Needs setup in HubSpot (not paced): ${needsSetup.join(", ")}`] : []),
    ...(unmapped.length ? [`Unmapped Windsor accounts (spend not paced, link or ignore on Clients & accounts > Ad accounts): ${unmapped.join(", ")}`] : []),
    ...(noAccount.length ? [`Budget but nothing to pace (no Windsor account linked): ${noAccount.join(", ")}`] : []),
    ...(flights.ended.length ? [`Extras ended: ${flights.ended.map((e) => e.text).join("; ")}`] : []),
    ...(flights.missing.length ? [`Budget missing (spent last month, no budget this month): ${flights.missing.join(", ")}`] : []),
    "Pacing figures arrive with the pacing board.",
  ].join("\n");

  const byAm = new Map<string, string[]>();
  for (const { c, v } of live) {
    const am = c.accountManager ?? "No AM";
    const ch = v.liveLines
      .filter((d) => d.channel)
      .map((d) => `${CHANNEL_LABELS[d.channel!]} ${money(d.monthlyBudget ?? 0)}${lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) }).nothingToPace ? " (budget but nothing to pace)" : feedFlag(c.id, d.channel!)}${d.ppcStatus === "paused" || v.status === "paused" ? " (paused, no alerts)" : ""}${flightStatusSuffix(running(d.id))}`)
      .join(", ");
    const ended = flights.ended.filter((e) => e.clientId === c.id).map((e) => `   ${e.text}`);
    byAm.set(am, [...(byAm.get(am) ?? []), [`• ${c.name} (AM ${am}): ${money(c.totalBudget ?? 0)}/month. ${ch}${v.muted ? " Muted." : ""}`, ...ended].join("\n")]);
  }
  // Ticket #18 (F-19): on Mondays, each AM's thread ends with their clients' winners.
  const scan = scanWindow(today).scanDate === today ? await winnersScan(deps, { today }) : null;
  const threads = [...byAm.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([am, lines]) => ({ am, text: [`${am}: your clients (${lines.length})`, ...lines, ...(scan ? winnersForThread(scan, am) : [])].join("\n") }));

  return { main, threads, removals: { clientIds: removedClients.map((c) => c.id), dealIds: removedDeals.map((d) => d.id) }, extrasEnded: flights.ended.map((e) => e.id) };
}

/** The whole summary as one text (main message, then each thread). */
export async function summaryText(deps: Deps): Promise<string> {
  const s = await buildSummary(deps);
  return [s.main, ...s.threads.map((t) => t.text)].join("\n\n");
}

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

async function trySlackSummary(deps: Deps, user: AppUser, o: { monday?: boolean } = {}) {
  // "Monday's summary": as if today were this week's scan Monday, so its threads carry the winners (ticket #18).
  const s = await buildSummary(deps, o.monday ? scanWindow(await loadToday(deps)).scanDate : agencyToday());
  const res = await slack.postMessage(deps.outbound, { channel: SLACK_TEST_CHANNEL, text: s.main, purpose: "Daily summary to Slack" }, { actorId: user.id });
  const ts = (res.body as { ts?: string }).ts;
  for (const t of s.threads) {
    await slack.postMessage(
      deps.outbound,
      { channel: SLACK_TEST_CHANNEL, text: t.text, threadTs: ts, purpose: `Daily summary: ${t.am}'s thread` },
      { actorId: user.id },
    );
  }
  // Each "Removed in HubSpot" line is listed once.
  if (s.removals.clientIds.length || s.removals.dealIds.length) await deps.hubspotSync.markRemovalsReported({ ...s.removals, at: new Date().toISOString() });
  // Each "Extra ended" line is listed once too (ticket #16).
  await deps.extras.markReported(s.extrasEnded, new Date().toISOString());
  return jsonResponse(res.call, 201);
}

const tryBody = z.object({ action: z.enum(["budget_save", "slack_summary", "slack_summary_monday", "windsor_load"]) }).strict();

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
    case "slack_summary_monday":
      return trySlackSummary(deps, user, { monday: true });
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
