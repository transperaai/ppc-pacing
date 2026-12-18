import { agencyToday, clientView } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import { formatKpi, KPIS, mainOf, type KpiKey } from "@/lib/kpis";
import { WINNER_KEYS } from "@/lib/settings/catalogue";
import { resolveSetting, type StoredSetting } from "@/lib/settings/resolve";
import { levelName, peerText, scanChannel, scanWindow, SCANNABLE, type Finding, type WinnerRules } from "@/lib/winners";
import type { Deps } from "./deps";
import { loadToday } from "./windsor/daily-load";

// Ticket #18 (F-19, AC-08): the Monday winners scan over what the Monday load stored. It is
// worked out from the stored figures for the scan's fixed 14 days, so it is the same all
// week and is rebuilt when the next Monday's figures arrive. No history is kept. Read only.

/** The scan's rules for a client channel (Settings → Winners and suggestions, most specific wins). */
export function winnerRulesFor(stored: readonly StoredSetting[], subject?: { clientId: string; sizeBand: Client["sizeBand"]; channel?: Channel }): WinnerRules {
  const v = (key: string) => resolveSetting(key, stored, subject).value;
  return {
    uplift: (v(WINNER_KEYS.uplift) as number) / 100,
    min: { conversions: v(WINNER_KEYS.minConversions) as number, spend: v(WINNER_KEYS.minSpend) as number },
    adMin: { conversions: v(WINNER_KEYS.adMinConversions) as number, spend: v(WINNER_KEYS.adMinSpend) as number },
    brandKeywords: v(WINNER_KEYS.brandKeywords) as string[],
  };
}

export type WinnerItem = Finding & { clientId: string; clientName: string; am: string | null; channel: Channel; dealId: string };

/** Why a live channel wasn't scanned. */
export type NotScanned = { clientId: string; clientName: string; channel: Channel; why: "no_main_kpi" | "kpi_not_comparable" | "figures_not_in" };

export type WinnersScan = {
  scanDate: string;
  from: string;
  to: string;
  winners: WinnerItem[];
  near: WinnerItem[];
  notScanned: NotScanned[];
  /** The normal rules (Settings), for the page's description. */
  rules: WinnerRules;
};

/** This week's scan for every live client (or one). */
export async function winnersScan(deps: Deps, o: { clientId?: string; today?: string } = {}): Promise<WinnersScan> {
  const today = o.today ?? (await loadToday(deps));
  const { scanDate, from, to } = scanWindow(today);
  const [clients, deals, links, feeds, setups, stored, totals] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.linkedAccounts.list(),
    deps.feeds.list(),
    deps.kpis.list(),
    deps.settingsStore.list(),
    deps.metrics.windowTotals(from, to, o.clientId),
  ]);
  const linked = new Set(links.map((l) => l.dealId));
  const agency = agencyToday(deps.now());
  const out: WinnersScan = { scanDate, from, to, winners: [], near: [], notScanned: [], rules: winnerRulesFor(stored) };
  for (const c of clients.filter((x) => !o.clientId || x.id === o.clientId)) {
    const v = clientView(c, deals, agency, linked);
    if (!v.active) continue;
    const setup = setups.find((s) => s.clientId === c.id);
    for (const deal of v.liveLines.filter((d) => d.channel && linked.has(d.id))) {
      const channel = deal.channel!;
      const base = { clientId: c.id, clientName: c.name, channel };
      const kpi: KpiKey | null = setup ? mainOf(setup, channel) : null;
      if (!kpi) {
        out.notScanned.push({ ...base, why: "no_main_kpi" });
        continue;
      }
      if (!SCANNABLE.includes(kpi)) {
        out.notScanned.push({ ...base, why: "kpi_not_comparable" });
        continue;
      }
      // The scan needs Sunday's figures: until the Monday load has them, the channel waits.
      const feed = feeds.find((f) => f.clientId === c.id && f.channel === channel);
      if (!feed?.lastGoodDate || feed.lastGoodDate < to) {
        out.notScanned.push({ ...base, why: "figures_not_in" });
        continue;
      }
      const rules = winnerRulesFor(stored, { clientId: c.id, sizeBand: c.sizeBand, channel });
      const scan = scanChannel(totals.filter((t) => t.dealId === deal.id), kpi, rules);
      const tag = (f: Finding): WinnerItem => ({ ...f, ...base, am: c.accountManager ?? null, dealId: deal.id });
      out.winners.push(...scan.winners.map(tag));
      out.near.push(...scan.near.map(tag));
    }
  }
  const byUplift = (a: WinnerItem, b: WinnerItem) => b.uplift - a.uplift || a.clientName.localeCompare(b.clientName);
  out.winners.sort(byUplift);
  out.near.sort(byUplift);
  return out;
}

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** One winner as a line in an AM's Monday thread. */
export function winnerLine(w: WinnerItem): string {
  return `• ${w.clientName} · ${CHANNEL_LABELS[w.channel]} · ${levelName(w.channel, w.level)} "${w.name}": ${KPIS[w.kpi].name} ${formatKpi(w.kpi, w.value)}, +${Math.round(w.uplift * 100)}% vs ${formatKpi(w.kpi, w.peerValue)}, ${peerText(w, w.channel)} · ${formatCount(w.conversions)} conv`;
}

const formatCount = (n: number) => n.toLocaleString("en-AU", { maximumFractionDigits: 1 });

/** The winners part of an AM's Monday thread, or nothing when they have none. Up to 6 lines; the rest are on the Winners page. */
export function winnersForThread(scan: WinnersScan, am: string): string[] {
  const mine = scan.winners.filter((w) => (w.am ?? "No AM") === am);
  if (mine.length === 0) return [];
  const more = mine.length - 6;
  return [
    `★ Winners this week (${day(scan.scanDate)} scan, ${day(scan.from)} to ${day(scan.to)}): ${mine.length} beating their peers by more than ${Math.round(scan.rules.uplift * 100)}% on the main KPI`,
    ...mine.slice(0, 6).map(winnerLine),
    ...(more > 0 ? [`…and ${more} more on the Winners page`] : []),
  ];
}
