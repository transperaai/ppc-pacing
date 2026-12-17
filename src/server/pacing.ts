import { agencyToday, clientView, lineState } from "@/lib/client-state";
import type { ChannelDeal, Client } from "@/lib/clients";
import { monthOf, thresholdsFrom, type Thresholds } from "@/lib/pacing";
import { channelPace, clientPace, type ChannelLines, type ChannelPace, type ClientPace } from "@/lib/pacing-view";
import { resolveSetting } from "@/lib/settings/resolve";
import { addDays, feedLabel } from "@/lib/windsor-load";
import type { BudgetChange, ChannelFeed, Deps, StoredBudgetLine } from "./deps";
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
};

/** A deal's dated lines this month (ticket #13), or null. */
export function linesOf(rows: StoredBudgetLine[], dealId: string): ChannelLines | null {
  const mine = rows.filter((l) => l.dealId === dealId);
  if (!mine.length) return null;
  return { lines: mine.map(({ start, end, amount, lockedAmount, lockedThrough, name }) => ({ start, end, amount, lockedAmount, lockedThrough, name })), savedAt: mine.map((l) => l.savedAt).sort().at(-1)! };
}

export async function pacingWorld(deps: Deps, only?: { clientId: string }): Promise<PacingWorld> {
  const today = await loadToday(deps);
  const m = monthOf(today);
  const [allClients, deals, feeds, links, stored, changes, spendRows, runs, monthLines] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.feeds.list(),
    deps.linkedAccounts.list(),
    deps.settingsStore.list(),
    deps.budgetChanges.list(m.start),
    deps.metrics.dailySpend(addDays(m.start, -7)),
    deps.runs.list(50),
    deps.budgetEdits.lines(m.start),
  ]);
  const now = deps.now();
  const linked = new Set(links.map((l) => l.dealId));
  const agency = agencyToday(now);
  const clients = allClients.filter((c) => !only || c.id === only.clientId);

  const out: ClientPacing[] = [];
  for (const c of clients) {
    const v = clientView(c, deals, agency, linked);
    if (!v.active) continue;
    const lines = v.liveLines.filter((d) => d.channel);
    const thresholds: Record<string, Thresholds> = {};
    const channels = lines.map((d): DealPace => {
      const feedRow = feeds.find((f) => f.clientId === c.id && f.channel === d.channel);
      const spend: Record<string, number> = {};
      for (const r of spendRows) if (r.clientId === c.id && r.channel === d.channel && r.date < today) spend[r.date] = r.spend;
      const num = (key: string) => resolveSetting(key, stored, { clientId: c.id, sizeBand: c.sizeBand, channel: d.channel }).value as number;
      thresholds[d.id] = thresholdsFrom(num);
      const dealLines = linesOf(monthLines, d.id);
      return {
        deal: d,
        lines: dealLines,
        pace: channelPace({
          today,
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
        }),
      };
    });
    out.push({ client: c, channels, overall: clientPace(channels.map((x) => ({ channel: x.deal.channel!, pace: x.pace }))), liveLines: v.liveLines, thresholds });
  }

  const ids = new Set(out.map((x) => x.client.id));
  const dataTo = feeds.filter((f) => ids.has(f.clientId)).map((f) => f.lastGoodDate).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const testMode = await deps.testMode();
  const loadedAt = runs.find((r) => r.job === DAILY_LOAD_JOB && r.isTest === testMode && r.result !== "running" && r.result !== "failed" && r.finishedAt)?.finishedAt ?? null;
  return { today, dataTo, loadedAt, clients: out, feeds, changes };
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
