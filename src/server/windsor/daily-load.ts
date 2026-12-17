import { CHANNEL_LABELS, type Channel, type ChannelDeal, type Client } from "@/lib/clients";
import { resolveSetting } from "@/lib/settings/resolve";
import { WINDSOR_WRITE_ACTIONS_KEY } from "@/lib/settings/catalogue";
import { SEED_TODAY } from "@/lib/test-mode/seed";
import { CHANNEL_FIELDS, LOAD_LEVELS, PROFILED_CHANNELS, WINDSOR_CONNECTORS, type ProfiledChannel } from "@/lib/windsor";
import {
  accountCurrency,
  checkAccount,
  checkResponse,
  daysBetween,
  fillCampaignFlights,
  isRetryLater,
  loadWindow,
  campaignFrom,
  lowerFrom,
  melbourneToday,
  toCommonRow,
  toMetricRows,
  type CheckFailure,
  type MetricRow,
} from "@/lib/windsor-load";
import { windsor } from "../connectors";
import type { Deps, LinkedAccount, Run } from "../deps";
import { recordRun } from "../runs/record-run";
import { postNoDataAlert, routerClose } from "./no-data-alert";
import { runAlerts, type AlertsRun } from "../alerts";
import { agencyToday, lineState } from "@/lib/client-state";
import { checkWindsorAccounts } from "./accounts";

// The 6:00 Windsor load (F-14, AC-01 to AC-03). Ticket #5 built it for Google Ads;
// ticket #6 adds Meta, Microsoft and LinkedIn with their own fields (src/lib/windsor.ts),
// and ticket #7 adds TikTok, Pinterest, Reddit and ChatGPT ads, so all eight channels load. Each channel is loaded on its own, so one failing
// leaves the others running.
//
// For each channel: one Windsor call per level (campaign, ad group, ad) for all the
// linked accounts at once, never the `all` endpoint. Every response is checked before
// anything is stored. A failed check stops that client channel only: its old figures
// stay but are labelled "out of date", and one No data alert opens (tagging the AM).

export const DAILY_LOAD_JOB = "Windsor daily load";

export const LOADED_CHANNELS: ProfiledChannel[] = [...PROFILED_CHANNELS];

/**
 * Test mode only: a saved answer can be aimed at one connector ("only:facebook:empty"),
 * so one channel breaks while the others get normal figures.
 */
export function variantFor(variant: string | undefined, connector: string): string | undefined {
  if (!variant?.startsWith("only:")) return variant;
  const [, target, ...rest] = variant.split(":");
  return target === connector ? rest.join(":") : "normal";
}

/** Retries on 429 / retry_later and on connection errors, waiting longer each time. */
const RETRY_WAITS_MS = [2_000, 8_000, 30_000];

export type LoadOptions = {
  userId: string | null;
  /** Test mode only: which saved Windsor answer to use (see variantFor). */
  fakeVariant?: string;
  /** Test mode only: read the whole month again, not just the last 3 days (ticket #9's pacing scenarios). */
  wholeMonth?: boolean;
  /** Test mode only: read from this day (ticket #16's time travel loads just the days it skips, keeping earlier test figures). */
  from?: string;
};

type Target = { client: Client; deal: ChannelDeal; links: LinkedAccount[] };

export type ChannelResult = {
  clientId: string;
  clientName: string;
  channel: Channel;
  state: "ok" | "no_data" | "needs_setup_currency";
  reason: string | null;
  rows: number;
  alertRef?: string;
};

/** Call Windsor, retrying with growing waits when it asks us to slow down or the connection drops. */
async function fetchWithRetry(deps: Deps, q: Parameters<typeof windsor.fetch>[1], actorId: string | null) {
  let last: { status: number; body: unknown } | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    if (attempt > 0) await deps.sleep(RETRY_WAITS_MS[attempt - 1]);
    try {
      const res = await windsor.fetch(deps.outbound, q, { actorId });
      last = { status: res.status, body: res.body };
      lastError = null;
      if (!isRetryLater(res.status, res.body) && res.status < 500) return last;
    } catch (e) {
      lastError = e;
    }
  }
  if (last) return last;
  return { status: 0, body: { error: lastError instanceof Error ? lastError.message : String(lastError) } };
}

/** The targets for one channel: active or paused channel deals with at least one linked account. */
async function targetsFor(deps: Deps, channel: Channel): Promise<Target[]> {
  const [clients, deals, links] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.linkedAccounts.list()]);
  const connector = WINDSOR_CONNECTORS[channel];
  return deals
    .filter((d) => d.channel === channel && d.ppcStatus !== "ended")
    .map((deal) => ({ deal, client: clients.find((c) => c.id === deal.clientId), links: links.filter((l) => l.dealId === deal.id && l.connector === connector) }))
    .filter((t): t is Target => !!t.client && t.links.length > 0);
}

async function loadChannel(deps: Deps, channel: ProfiledChannel, run: Run, o: LoadOptions, today: string): Promise<ChannelResult[]> {
  const targets = await targetsFor(deps, channel);
  if (targets.length === 0) return [];
  const connector = WINDSOR_CONNECTORS[channel];
  const accounts = targets.flatMap((t) => t.links.map((l) => l.accountId));
  const newest = await deps.metrics.newestDates(accounts);
  const newestLoaded = accounts.map((a) => (o.wholeMonth ? null : (newest[a] ?? null)));
  const usual = loadWindow(today, newestLoaded);
  // Ticket #16's time travel reads from the old today, so figures loaded earlier stay as they were.
  const window = o.from && o.from <= usual.to ? { ...usual, from: o.from } : usual;
  // Ticket #17: the first load of an account also reads its earlier weeks at campaign level, for KPI baselines.
  // Ticket #18: and its ad groups and ads back far enough for the Monday winners scan.
  const fromFor = (level: string) => (level === "campaign" ? campaignFrom(window, newestLoaded) : lowerFrom(window, newestLoaded));

  // Per client channel: the first failure wins; rows wait until every level passed.
  const failed = new Map<string, CheckFailure>();
  const currencyIssue = new Map<string, string>();
  const wrongCurrency = new Set<string>();
  const rows = new Map<string, MetricRow[]>();

  for (const level of LOAD_LEVELS) {
    const res = await fetchWithRetry(
      deps,
      { connector, accounts, dateFrom: fromFor(level), dateTo: window.to, fields: CHANNEL_FIELDS[channel][level], fakeVariant: variantFor(o.fakeVariant, connector), level },
      o.userId,
    );
    const rangeDays = daysBetween(fromFor(level), window.to);
    const checked = checkResponse(res.status, res.body, level, channel);
    const common = checked.ok ? checked.rows.map((r) => toCommonRow(channel, r, level, rangeDays)) : [];
    for (const t of targets) {
      if (failed.has(t.deal.id)) continue;
      if (!checked.ok) {
        failed.set(t.deal.id, checked);
        continue;
      }
      for (const link of t.links) {
        if (wrongCurrency.has(link.accountId)) continue;
        const currency = accountCurrency(common, link.accountId);
        const clientCurrency = t.client.currency ?? "AUD";
        if (currency && currency !== clientCurrency) {
          // No silent conversion: the channel needs setup and this account's figures aren't stored.
          wrongCurrency.add(link.accountId);
          currencyIssue.set(
            t.deal.id,
            `Account ${link.accountId} reports in ${currency}, but ${t.client.name} is billed in ${clientCurrency}. Its figures aren't loaded or converted.`,
          );
          continue;
        }
        // Campaign level carries the per-account checks; lower levels may be empty for, say, a PMax-only account.
        if (level === "campaign") {
          const problem = checkAccount(common, link.accountId, window.yesterday);
          if (problem) {
            failed.set(t.deal.id, problem);
            break;
          }
        }
        const levelRows = toMetricRows(common, { level, dealId: t.deal.id, clientId: t.client.id, channel, accountId: link.accountId });
        rows.set(t.deal.id, [...(rows.get(t.deal.id) ?? []), ...levelRows]);
      }
    }
  }

  const feeds = await deps.feeds.list();
  const now = deps.now().toISOString();
  const results: ChannelResult[] = [];
  for (const t of targets) {
    const previous = feeds.find((f) => f.clientId === t.client.id && f.channel === channel);
    const base = { clientId: t.client.id, clientName: t.client.name, channel };
    const failure = failed.get(t.deal.id);
    const currency = currencyIssue.get(t.deal.id);
    let goodRows = 0;

    if (!failure) {
      // Store only accounts whose currency matches; the rest of the channel waits for setup.
      goodRows = await deps.metrics.upsert(fillCampaignFlights(rows.get(t.deal.id) ?? []), run.id);
    }

    if (failure) {
      await deps.feeds.save(
        {
          clientId: t.client.id,
          channel,
          state: "no_data",
          reason: failure.reason,
          lastGoodDate: previous?.lastGoodDate ?? null,
          lastGoodAt: previous?.lastGoodAt ?? null,
          checkedAt: now,
        },
        run.id,
      );
      // AC-18: a Paused channel or a muted client is still loaded, but raises no alert.
      const quiet = !lineState(t.client, t.deal, { today: agencyToday(deps.now()) }).alerted;
      const ref = quiet ? undefined : await postNoDataAlert(deps, { client: t.client, channel, reason: failure.reason, lastGoodDate: previous?.lastGoodDate ?? null, runId: run.id, actorId: o.userId });
      results.push({ ...base, state: "no_data", reason: failure.reason, rows: 0, alertRef: ref });
      continue;
    }

    const closed = await deps.alerts.close({ clientId: t.client.id, channel, type: "no_data", reason: `Figures loaded again for ${window.yesterday}.` });
    if (closed) await routerClose(deps, closed, o.userId);
    await deps.feeds.save(
      {
        clientId: t.client.id,
        channel,
        state: currency ? "needs_setup_currency" : "ok",
        reason: currency ?? null,
        lastGoodDate: window.yesterday,
        lastGoodAt: now,
        checkedAt: now,
      },
      run.id,
    );
    results.push({ ...base, state: currency ? "needs_setup_currency" : "ok", reason: currency ?? null, rows: goodRows });
  }
  return results;
}

/** The day the load treats as today: Melbourne's date, or the seed's "today" (15 Dec 2026) in test mode. */
export async function loadToday(deps: Deps): Promise<string> {
  // Ticket #16: test mode's clock can be moved on (System health, time travel) to show an Extra ending or the 1st of a month.
  return (await deps.testMode()) ? ((await deps.testClock.get()) ?? SEED_TODAY) : melbourneToday(deps.now());
}

/** Run the daily load for every loaded channel, recorded in the runs table. */
export async function runDailyLoad(deps: Deps, o: LoadOptions): Promise<{ run: Run; results: ChannelResult[]; alerts: AlertsRun | null }> {
  const testMode = await deps.testMode();
  const results: ChannelResult[] = [];
  let alerts: AlertsRun | null = null;
  const expected = (await Promise.all(LOADED_CHANNELS.map((c) => targetsFor(deps, c)))).flat().length > 0;
  const run = await recordRun(
    deps,
    { name: DAILY_LOAD_JOB, expectsRecords: expected, isTest: testMode, userId: o.userId },
    async (run) => {
      // Windsor write actions must stay off: this app only ever reads ad data (SOW D1).
      if (resolveSetting(WINDSOR_WRITE_ACTIONS_KEY, await deps.settingsStore.list()).value === true) {
        throw new Error("Windsor write actions are switched on, so the load refused to run. Switch them off in Windsor and on Settings, then run it again.");
      }
      // Ticket #8: Windsor's account list is read at every load, so new accounts show in Needs linking.
      // It has its own run; a failure there doesn't stop the figures loading.
      await checkWindsorAccounts(deps, { userId: o.userId });
      const today = await loadToday(deps);
      for (const channel of LOADED_CHANNELS) results.push(...(await loadChannel(deps, channel, run, o, today)));
      // Ticket #16: Extras that have ended get their line, and on the 1st Budget missing is raised.
      // Loaded here (not imported at the top) because flights reads pacing, which reads this file.
      const { settleFlights } = await import("../flights");
      await settleFlights(deps, { runId: run.id });
      const recordCount = results.reduce((s, r) => s + r.rows, 0);
      const stopped = results.filter((r) => r.state === "no_data");
      const problems = stopped.length
        ? [`No data for ${stopped.map((r) => `${r.clientName} ${CHANNEL_LABELS[r.channel]}`).join(", ")}: ${stopped[0].reason}${stopped.length > 1 ? " (and others)" : ""}`]
        : [];
      // Ticket #10: alerts are judged on the figures just stored. A failure here is reported
      // and named on the run, but the figures stay loaded.
      try {
        alerts = await runAlerts(deps, { runId: run.id, actorId: o.userId });
      } catch (e) {
        deps.errors.report(e, { step: "alerts engine", userId: o.userId });
        problems.push(`Alerts weren't checked: ${e instanceof Error ? e.message : String(e)}`);
      }
      return { recordCount, problem: problems.length ? problems.join(" ") : null };
    },
  );
  return { run, results, alerts };
}
