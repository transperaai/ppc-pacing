import { agencyToday, clientView, lineState } from "@/lib/client-state";
import type { ChannelDeal, Client } from "@/lib/clients";
import { monthOf, thresholdsFrom, type Thresholds } from "@/lib/pacing";
import { channelPace, clientPace, type ChannelLines, type ChannelPace, type ClientPace } from "@/lib/pacing-view";
import { resolveSetting } from "@/lib/settings/resolve";
import { addDays, feedLabel } from "@/lib/windsor-load";
import type { BudgetChange, ChannelFeed, Deps, Extra, StoredBudgetLine } from "./deps";
import { DAILY_LOAD_JOB, loadToday } from "./windsor/daily-load";

// Ticket #9: pacing for every live client channel, worked out in code from what's stored
// (HubSpot budgets and their changes, the Windsor figures of linked accounts, the
// thresholds in Settings). The board and the client page both read it from here, so they
// always agree.

export type DealPace = { deal: ChannelDeal; pace: ChannelPace; /** Dated lines this month (ticket #13), when the channel has them. */ lines?: ChannelLines | null };
export type ClientPacing = { client: Client; channels: DealPace[]; overall: ClientPace; /** The thresholds each deal is judged by (Settings, most specific wins). */ thresholds: Record<string, Thresholds>; /** Every live deal, including those that need setup (no channel). */ liveLines: ChannelDeal[] };

export type PacingWorld = {
  today: string;
  /** The day figures run to (yesterday after the morning load). */
  dataTo: string | null;
  /** When the last successful morning load finished. */
  loadedAt: string | null;
  clients: ClientPacing[];
  feeds: ChannelFeed[];
  changes: BudgetChange[];
  /** This month's Extras (ticket #16), every live deal's. */
  extras: Extra[];
};

/** A deal's dated lines this month (ticket #13), or null. */
export function linesOf(rows: StoredBudgetLine[], dealId: string): ChannelLines | null {
  const mine = rows.filter((l) => l.dealId === dealId);
  if (!mine.length) return null;
  return { lines: mine.map(({ start, end, amount, lockedAmount, lockedThrough, name }) => ({ start, end, amount, lockedAmount, lockedThrough, name })), savedAt: mine.map((l) => l.savedAt).sort().at(-1)! };
}

export async function pacingWorld(deps: Deps, only?: { clientId?: string; /** Pace an earlier month instead (ticket #16: closing last month's Extras on the 1st). */ month?: string }): Promise<PacingWorld> {
  const today = await loadToday(deps);
  const m = monthOf(only?.month ?? today);
  const lastMonth = monthOf(addDays(m.start, -1));
  // One client's page reads only that client's spend (speed, 17 Dec).
  const dealList = deps.deals.list();
  const clientId = only?.clientId;
  const [allClients, deals, feeds, links, stored, changes, spendRows, runs, monthLines, extras, campaignRows] = await Promise.all([
    deps.clients.list(),
    dealList,
    deps.feeds.list(),
    deps.linkedAccounts.list(),
    deps.settingsStore.list(),
    deps.budgetChanges.list(m.start),
    // Last month too: the 7-day average early in a month, and "Budget missing" on the 1st (ticket #16).
    deps.metrics.dailySpend(lastMonth.start, clientId),
    deps.runs.list(50),
    deps.budgetEdits.lines(m.start),
    deps.extras.list(m.start),
    // A flight's spend is its linked campaigns' spend on its dates (Austin, 17 Dec).
    clientId ? dealList.then((ds) => deps.metrics.campaignSpend(m.start, ds.filter((d) => d.clientId === clientId).map((d) => d.id))) : deps.metrics.campaignSpend(m.start),
  ]);
  /** A linked flight's spend by day: its campaigns' spend on its dates, to the day before today. */
  const flightSpend = (x: Extra): Record<string, number> | undefined => {
    if (!x.campaigns.length) return undefined;
    const ids = new Set(x.campaigns.map((c) => c.id));
    const out: Record<string, number> = {};
    for (const r of campaignRows) {
      if (r.dealId !== x.dealId || !ids.has(r.campaignId) || r.date < x.start || r.date > x.end || r.date >= today) continue;
      out[r.date] = Math.round(((out[r.date] ?? 0) + r.spend) * 100) / 100;
    }
    return out;
  };
  const now = deps.now();
  const linked = new Set(links.map((l) => l.dealId));
  const agency = agencyToday(now);
  const clients = allClients.filter((c) => !only?.clientId || c.id === only.clientId);

  const out: ClientPacing[] = [];
  for (const c of clients) {
    const v = clientView(c, deals, agency, linked);
    if (!v.active) continue;
    const lines = v.liveLines.filter((d) => d.channel);
    const thresholds: Record<string, Thresholds> = {};
    const channels = lines.map((d): DealPace => {
      const feedRow = feeds.find((f) => f.clientId === c.id && f.channel === d.channel);
      const spend: Record<string, number> = {};
      let spentLastMonth = 0;
      for (const r of spendRows) {
        if (r.clientId !== c.id || r.channel !== d.channel || r.date >= today) continue;
        if (r.date >= addDays(m.start, -7)) spend[r.date] = r.spend;
        if (r.date >= lastMonth.start && r.date <= lastMonth.end) spentLastMonth += r.spend;
      }
      const num = (key: string) => resolveSetting(key, stored, { clientId: c.id, sizeBand: c.sizeBand, channel: d.channel }).value as number;
      thresholds[d.id] = thresholdsFrom(num);
      const dealLines = linesOf(monthLines, d.id);
      return {
        deal: d,
        lines: dealLines,
        pace: channelPace({
          today,
          monthDay: m.start,
          budget: d.monthlyBudget ?? null,
          changes: changes.filter((x) => x.dealId === d.id),
          lines: dealLines,
          spend,
          feed: feedLabel(feedRow, now),
          lastGoodDate: feedRow?.lastGoodDate ?? null,
          ...(() => {
            const st = lineState(c, d, { today: agency, hasLinkedAccount: linked.has(d.id) });
            return { nothingToPace: st.nothingToPace, paused: st.status === "paused" };
          })(),
          thresholds: thresholds[d.id],
          extras: extras.filter((x) => x.dealId === d.id && x.start <= m.end).map((x) => ({ id: x.id, start: x.start, end: x.end, amount: x.amount, spend: flightSpend(x) })),
          spentLastMonth,
        }),
      };
    });
    out.push({ client: c, channels, overall: clientPace(channels.map((x) => ({ channel: x.deal.channel!, pace: x.pace }))), liveLines: v.liveLines, thresholds });
  }

  const ids = new Set(out.map((x) => x.client.id));
  const dataTo = feeds.filter((f) => ids.has(f.clientId)).map((f) => f.lastGoodDate).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const testMode = await deps.testMode();
  const loadedAt = runs.find((r) => r.job === DAILY_LOAD_JOB && r.isTest === testMode && r.result !== "running" && r.result !== "failed" && r.finishedAt)?.finishedAt ?? null;
  return { today, dataTo, loadedAt, clients: out, feeds, changes, extras: extras.filter((x) => x.start <= m.end) };
}

/** The thresholds a client uses (Settings, most specific wins), for its Overall pace tile. */
export async function clientThresholds(deps: Deps, c: Client) {
  const stored = await deps.settingsStore.list();
  return thresholdsFrom((key) => resolveSetting(key, stored, { clientId: c.id, sizeBand: c.sizeBand }).value as number);
}

/** The normal (global) thresholds, for the board's "?" legend. */
export async function globalThresholds(deps: Deps) {
  const stored = await deps.settingsStore.list();
  return thresholdsFrom((key) => resolveSetting(key, stored).value as number);
}
