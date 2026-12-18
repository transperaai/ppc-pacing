import { ALERT_TYPES, CHANNEL_TYPES, alertTypeName, repeatsEachMorning } from "@/lib/alerts";
import { BUDGET_MISMATCH, RECONCILE_DRIFT } from "@/lib/budget-check";
import { agencyToday, clientView } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import { env } from "@/lib/env";
import { flightStatusSuffix, runningOn } from "@/lib/flights";
import { isKpiAlertType } from "@/lib/kpis";
import { accountLabel, nothingToPace, unmappedAccounts } from "@/lib/linking";
import { monthOf } from "@/lib/pacing";
import { SLACK_KEYS } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { coveredDays, dayLabel, isSummaryDay, money, summaryMessages, type SummaryAlert, type SummaryClient, type SummaryInput } from "@/lib/slack-summary";
import { scanWindow } from "@/lib/winners";
import { addDays } from "@/lib/windsor-load";
import { router } from "./connectors";
import { ROUTER_CHANNEL, ROUTER_TEST_CHANNEL } from "./outbound/fakes";
import type { Alert, Deps } from "./deps";
import { summaryFlights } from "./flights";
import { guarded, jsonResponse } from "./guard";
import { pacingWorld } from "./pacing";
import { loadToday } from "./windsor/daily-load";
import { mentionTarget } from "./windsor/no-data-alert";
import { winnersForThread, winnersScan } from "./winners";

// Ticket #12 (F-15, F-16, AC-10): the 9:00 summary and each AM's thread. The figures come
// from pacingWorld, the same calculation the board and the client page use, so a line in
// Slack and the view its link opens always agree. Immediate alerts are posted by the
// alerts engine straight after the morning load (src/server/alerts.ts), weekends included.

/**
 * Where the summary goes. It is posted through Aperitif's alert router (POST /v1/messages), which
 * holds the Slack token and picks the channel from its registry: #ppc-pacing live, #ppc-pacing-test
 * in test mode (where the fake router answers and System health shows it as the Slack test log).
 */
export const SLACK_TEST_CHANNEL = ROUTER_TEST_CHANNEL;
export const pacingChannel = async (deps: Deps) => ((await deps.testMode()) ? ROUTER_TEST_CHANNEL : ROUTER_CHANNEL);

export type Summary = {
  main: string;
  threads: { am: string; text: string }[];
  /** "Removed in HubSpot" lines listed in this summary; each is listed once. */
  removals: { clientIds: string[]; dealIds: string[] };
  /** Ended Extras listed in this summary (ticket #16); each is listed once. */
  extrasEnded: string[];
};

const app = () => env.appUrl();
export const summaryLinks: SummaryInput["links"] = {
  board: `${app()}/`,
  client: (id, channel) => `${app()}/clients/${id}${channel ? `?ch=${channel}` : ""}`,
  alert: (clientId, ref) => (clientId ? `${app()}/clients/${clientId}?tab=alerts&alert=${ref}#alert-${ref}` : `${app()}/alerts?q=${ref}`),
  accounts: `${app()}/clients/accounts`,
  budgetChanges: `${app()}/budget-changes`,
  report: `${app()}/report?from=slack`,
};

const toSummaryAlert = (a: Alert): SummaryAlert => ({
  ref: a.ref,
  type: a.type,
  typeName: alertTypeName(a.type),
  clientId: a.clientId,
  channel: a.channel,
  title: a.title,
  detail: a.detail,
  openedAt: a.openedAt,
  known: a.status === "known",
});

/** The day's summary and threads, worked out from what's stored now. `day` is the agency day it's for. */
export async function buildSummary(deps: Deps, day?: string): Promise<Summary> {
  const today = day ?? (await loadToday(deps));
  const world = await pacingWorld(deps);
  const now = deps.now();
  const [clients, deals, links, accounts, stored, active] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.linkedAccounts.list(),
    deps.windsorAccounts.list(),
    deps.settingsStore.list(),
    deps.alerts.list({ status: ["open", "known"] }),
  ]);
  const mondayRecap = resolveSetting(SLACK_KEYS.mondayRecap, stored).value === true;
  const days = coveredDays(today, mondayRecap);
  const spendRows = await deps.metrics.dailySpend(days[0]);
  const linked = new Set(links.map((l) => l.dealId));
  const flights = await summaryFlights(deps);

  const covered = (clientId: string, channel: string) => spendRows.filter((r) => r.clientId === clientId && r.channel === channel && days.includes(r.date)).reduce((s, r) => s + r.spend, 0);
  const liveChannel = (clientId: string, channel: string) => world.clients.some((c) => c.client.id === clientId && c.channels.some((x) => x.deal.channel === channel));
  const pacingAlert = (clientId: string, channel: string) => {
    const a = active.find((x) => x.clientId === clientId && x.channel === channel && (CHANNEL_TYPES.includes(x.type as never) || x.type === "no_data"));
    return a ? { ref: a.ref, known: a.status === "known" } : null;
  };

  const summaryClients: SummaryClient[] = world.clients.map(({ client, channels, overall }) => ({
    id: client.id,
    name: client.name,
    am: client.accountManager ?? null,
    pill: overall.label,
    channels: channels.map(({ deal, pace }) => ({
      channel: deal.channel as Channel,
      dealId: deal.id,
      label: pace.label,
      status: pace.status,
      spent: pace.pacing?.spent ?? null,
      expected: pace.pacing?.expected ?? null,
      budget: pace.pacing?.budget ?? null,
      forecast: pace.pacing?.forecast ?? null,
      variance: pace.pacing?.variance ?? null,
      criticalBecause: pace.pacing?.criticalBecause ?? null,
      accountId: links.find((l) => l.dealId === deal.id)?.accountId ?? null,
      covered: Math.round(covered(client.id, deal.channel!) * 100) / 100,
      flight: flightStatusSuffix(runningOn(world.extras.filter((x) => x.dealId === deal.id), world.today)),
      alert: pacingAlert(client.id, deal.channel!),
    })),
  }));

  // Lists carried over from the practice summary (tickets #4, #5, #8, #16).
  const views = clients.map((c) => ({ c, v: clientView(c, deals, agencyToday(now), linked) }));
  const live = views.filter((x) => x.v.active);
  const removedClients = clients.filter((c) => c.removedInHubspotAt && !c.removalReportedAt);
  const removedDeals = deals.filter((d) => d.removedInHubspotAt && !d.removalReportedAt && !removedClients.some((c) => c.id === d.clientId));
  const nameOf = (id: string) => clients.find((c) => c.id === id)?.name ?? "";

  // Budget changes recorded since the last summary (or the last day, before the first one).
  const since = (await deps.slackPosts.last("summary"))?.postedAt ?? new Date(now.getTime() - 24 * 3600_000).toISOString();
  const changes = (await deps.budgetChanges.list(monthOf(addDays(monthOf(world.today).start, -1)).start)).filter((b) => b.recordedAt && b.recordedAt > since);
  const budgetChanges = changes.flatMap((b) => {
    const d = deals.find((x) => x.id === b.dealId);
    if (!d) return [];
    return [{ clientId: d.clientId, clientName: nameOf(d.clientId), channel: d.channel ?? null, from: b.previousBudget, to: b.monthlyBudget, source: b.source, effectiveFrom: b.effectiveFrom }];
  });

  // Each AM in the order of their names; the tag is their Slack user when Team has it.
  const amNames = [...new Set(summaryClients.map((c) => c.am ?? "No AM"))].sort((a, b) => (a === "No AM" ? 1 : b === "No AM" ? -1 : a.localeCompare(b)));
  const ams = await Promise.all(amNames.map(async (name) => ({ name, mention: name === "No AM" ? "" : ((await mentionTarget(deps, name))[0] ?? name) })));

  // Ticket #18 (F-19): on Mondays each AM's thread ends with their winners.
  const scan = scanWindow(today).scanDate === today ? await winnersScan(deps, { today }) : null;

  const input: SummaryInput = {
    day: today,
    mondayRecap,
    dataTo: world.dataTo,
    clients: summaryClients,
    repeating: active.filter((a) => repeatsEachMorning(a) && a.clientId).map(toSummaryAlert),
    kpi: active.filter((a) => isKpiAlertType(a.type)).map(toSummaryAlert),
    mismatches: active.filter((a) => a.type === BUDGET_MISMATCH || a.type === RECONCILE_DRIFT).map(toSummaryAlert),
    daySpend: days.map((d) => ({ day: d, spend: Math.round(spendRows.filter((r) => r.date === d && liveChannel(r.clientId, r.channel)).reduce((t, r) => t + r.spend, 0) * 100) / 100 })),
    immediateOpen: active.filter((a) => a.status === "open" && (ALERT_TYPES as Record<string, { route: string } | undefined>)[a.type]?.route === "immediate").length,
    budgetChanges,
    extrasEnded: flights.ended.map((e) => ({ clientId: e.clientId, text: e.text })),
    unmapped: unmappedAccounts(accounts, links, now).map((a) => `${a.accountName} (${accountLabel(a)})`),
    removed: [...removedClients.map((c) => c.name), ...removedDeals.map((d) => (d.channel ? `${nameOf(d.clientId)} ${CHANNEL_LABELS[d.channel]}` : d.dealName))],
    needsSetup: live.flatMap((x) => x.v.liveLines.filter((d) => !d.channel).map((d) => d.dealName)),
    nothingToPace: nothingToPace(clients, deals, linked, agencyToday(now)).map(({ client, deal }) => ({ clientId: client.id, text: `${client.name} ${CHANNEL_LABELS[deal.channel!]} ${money(deal.monthlyBudget ?? 0)}` })),
    budgetMissing: flights.missing,
    ams,
    winners: (am) => (scan ? winnersForThread(scan, am) : []),
    links: summaryLinks,
  };
  const m = summaryMessages(input);
  return { ...m, removals: { clientIds: removedClients.map((c) => c.id), dealIds: removedDeals.map((d) => d.id) }, extrasEnded: flights.ended.map((e) => e.id) };
}

/** The whole summary as one text (main message, then each thread). */
export async function summaryText(deps: Deps, day?: string): Promise<string> {
  const s = await buildSummary(deps, day);
  return [s.main, ...s.threads.map((t) => t.text)].join("\n\n");
}

export type PostOutcome =
  | { posted: true; day: string; channel: string; threads: number; ts: string | null }
  | { posted: false; day: string; why: "weekend" | "already_posted" | "failed"; message: string };

/**
 * Post the day's summary, then one thread reply per AM. Guarded by the date key: the day is
 * claimed first, so a re-run never posts twice; a post that fails gives the key back so the
 * next run tries again.
 */
export async function postDailySummary(deps: Deps, o: { day?: string; actorId: string | null }): Promise<PostOutcome> {
  const day = o.day ?? (await loadToday(deps));
  if (!isSummaryDay(day)) return { posted: false, day, why: "weekend", message: `No summary on ${dayLabel(day)}: it posts on weekdays. Immediate alerts still post at the weekend.` };
  const channel = await pacingChannel(deps);
  if (!(await deps.slackPosts.claim({ kind: "summary", day, channel }))) {
    return { posted: false, day, why: "already_posted", message: `The summary for ${dayLabel(day)} has already been posted, so it wasn't posted again.` };
  }
  try {
    const test = await deps.testMode();
    if (!test && !env.alertRouterConfigured()) throw new Error("the alert router isn't set up (ALERT_ROUTER_URL and ALERT_ROUTER_SECRET)");
    const s = await buildSummary(deps, day);
    const send = async (text: string, purpose: string, threadTs?: string) => {
      const res = await router.message(deps.outbound, { text, test, threadTs, purpose }, { actorId: o.actorId });
      const body = res.body as { ok?: boolean; ts?: string; error?: string } | null;
      if (res.status >= 300 || !body?.ok) throw new Error(`Slack said ${body?.error ?? res.status}`);
      return body.ts ?? null;
    };
    const ts = await send(s.main, `9:00 summary for ${dayLabel(day)} to Slack`);
    for (const t of s.threads) {
      // A thread that fails is in the HTTP log; the summary itself is already out, so it isn't posted again.
      await send(t.text, `9:00 summary: ${t.am}'s thread`, ts ?? undefined).catch((e) => deps.errors.report(e, { step: "9:00 summary thread", userId: o.actorId }));
    }
    const at = deps.now().toISOString();
    // Each "Removed in HubSpot" and "Extra ended" line is listed once.
    if (s.removals.clientIds.length || s.removals.dealIds.length) await deps.hubspotSync.markRemovalsReported({ ...s.removals, at });
    await deps.extras.markReported(s.extrasEnded, at);
    await deps.slackPosts.posted({ kind: "summary", day, ts });
    return { posted: true, day, channel, threads: s.threads.length, ts };
  } catch (e) {
    await deps.slackPosts.release({ kind: "summary", day });
    deps.errors.report(e, { step: "9:00 summary", userId: o.actorId });
    return { posted: false, day, why: "failed", message: `The summary didn't post: ${e instanceof Error ? e.message : String(e)}. The next run tries again.` };
  }
}

/** Melbourne's time now, in minutes after midnight. */
export function melbourneMinutes(now: Date): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Melbourne", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":").map(Number);
  return (h % 24) * 60 + m;
}

/** Vercel Cron, every 15 minutes: posts the summary once the summary time has come on a weekday (Melbourne). */
export async function cronSlackSummary(req: Request, deps: Deps): Promise<Response> {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return jsonResponse({ error: "Not allowed." }, 401);
  const at = resolveSetting(SLACK_KEYS.summaryTime, await deps.settingsStore.list()).value as number;
  const now = deps.now();
  if (!isSummaryDay(agencyToday(now))) return jsonResponse({ posted: false, why: "weekend" }, 200);
  if (melbourneMinutes(now) < at) return jsonResponse({ posted: false, why: "not_yet" }, 200);
  return jsonResponse(await postDailySummary(deps, { actorId: null }), 200);
}

/**
 * Post today's summary now (System health, live mode): for when the 9:00 run didn't post, or to
 * check Slack after setup. The same day key guards it, so it never posts a day's summary twice,
 * and the 9:00 run skips a day already posted this way.
 */
export const postSummaryNow = guarded("jobs.runTest", async (_req, { user, deps }) => {
  const out = await postDailySummary(deps, { actorId: user.id });
  if (out.posted) return jsonResponse({ ...out, message: `The summary for ${dayLabel(out.day)} posted to ${out.channel}, with ${out.threads} AM thread${out.threads === 1 ? "" : "s"}.` }, 201);
  return out.why === "failed" ? jsonResponse({ ...out, error: out.message }, 502) : jsonResponse(out, 200);
});
