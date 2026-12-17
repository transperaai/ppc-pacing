import { KPIS, type KpiKey } from "./kpis";
import { addDays } from "./windsor-load";
import { isRunning } from "./suggestions";
import { CHANNEL_LABELS, type Channel } from "./clients";
import { CAMPAIGN_ONLY_TYPES, LEVEL_NAMES, isProfiled } from "./windsor";
import type { MetricRow } from "./windsor-load";

// The Monday winners scan (ticket #18; F-19; AC-08). Plain functions, so every winner can be
// checked by hand and tested without a database:
//
// - The scan runs on Mondays over the 14 days before (Monday to Sunday, twice), from the
//   figures the Monday load stores. It is the same all week, until the next Monday.
// - Campaigns are compared with the client's channel average (all its campaigns' figures
//   added together), leaving brand campaigns out. A brand campaign is one whose name contains
//   a word from the brand list (any case). Its ad sets and ads are left out too.
// - Ad sets / ad groups are compared with the other ad sets in the same campaign, and ads with
//   the other ads in the same ad set. Peers are added together, so big ones count for more.
// - A winner is more than 30% better on the client channel's main KPI, with enough volume:
//   10 conversions or $500 spend (ads: 5 conversions or $250). Better but short of the
//   volume = an "almost winner".
// - The peer group needs the same volume, or nothing in it is flagged: no false winners
//   from thin data.
// - Performance Max (and TikTok Smart+) can only win as a campaign: their parts aren't compared.
// - Only running campaigns, ad sets and ads are candidates or peers.

export const LOOKBACK_DAYS = 14;

/** The scan's week: the latest Monday on or before today, and the 14 days to the Sunday before it. */
export function scanWindow(today: string): { scanDate: string; from: string; to: string } {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sunday … 1 Monday
  const scanDate = addDays(today, -((dow + 6) % 7));
  return { scanDate, from: addDays(scanDate, -LOOKBACK_DAYS), to: addDays(scanDate, -1) };
}

export type Level = "campaign" | "ad_group" | "ad";

/** One campaign, ad set / ad group or ad, its figures added up over the scan's 14 days. */
export type EntityTotals = {
  accountId: string;
  level: Level;
  entityId: string;
  campaignId: string;
  campaignName: string;
  campaignType: string | null;
  /** On the newest day in the window. */
  campaignStatus: string | null;
  adGroupId: string | null;
  adGroupName: string | null;
  adGroupStatus: string | null;
  adName: string | null;
  spend: number;
  conversions: number;
  /** null where the channel reports no conversion value (LinkedIn). */
  value: number | null;
  impressions: number;
  clicks: number;
};

export type Volume = { conversions: number; spend: number };

export type WinnerRules = {
  /** More than this much better, as a fraction (0.3 = 30%). */
  uplift: number;
  /** Campaigns and ad sets / ad groups. */
  min: Volume;
  /** Ads. */
  adMin: Volume;
  /** A campaign whose name contains one of these (any case) is a brand campaign. */
  brandKeywords: string[];
};

export const DEFAULT_WINNER_RULES: WinnerRules = { uplift: 0.3, min: { conversions: 10, spend: 500 }, adMin: { conversions: 5, spend: 250 }, brandKeywords: ["Brand"] };

/** The main KPIs a scan can compare on: rates. Totals (conversions, value) and platform measures aren't fair across peers of different sizes. */
export const SCANNABLE: readonly KpiKey[] = ["cpa", "roas", "cpm", "cpc", "ctr", "cvr"];

type Figures = Pick<EntityTotals, "spend" | "conversions" | "value" | "impressions" | "clicks">;

/** A KPI from added-up figures, or null when it can't be worked out (nothing to divide by). */
export function kpiValue(k: KpiKey, f: Figures): number | null {
  const div = (a: number | null, b: number) => (a === null || !(b > 0) ? null : a / b);
  switch (k) {
    case "cpa":
      return div(f.spend, f.conversions);
    case "roas":
      return div(f.value, f.spend);
    case "cpm":
      return f.impressions > 0 ? (f.spend / f.impressions) * 1000 : null;
    case "cpc":
      return div(f.spend, f.clicks);
    case "ctr":
      return div(f.clicks, f.impressions);
    case "cvr":
      return div(f.conversions, f.clicks);
    default:
      return null;
  }
}

/** How much better a value is than its peers': for CPA, how much lower; for ROAS, how much higher. */
export function upliftOf(k: KpiKey, value: number, peer: number): number {
  return KPIS[k].worse === "higher" ? (peer - value) / peer : value / peer - 1;
}

const add = (xs: Figures[]): Figures => ({
  spend: Math.round(xs.reduce((s, x) => s + x.spend * 100, 0)) / 100,
  conversions: Math.round(xs.reduce((s, x) => s + x.conversions * 100, 0)) / 100,
  value: xs.some((x) => x.value === null) ? null : Math.round(xs.reduce((s, x) => s + (x.value ?? 0) * 100, 0)) / 100,
  impressions: xs.reduce((s, x) => s + x.impressions, 0),
  clicks: xs.reduce((s, x) => s + x.clicks, 0),
});

export const enough = (f: Volume, min: Volume) => f.conversions >= min.conversions || f.spend >= min.spend;

export const isBrand = (campaignName: string, keywords: readonly string[]) =>
  keywords.some((k) => k.trim() !== "" && campaignName.toLowerCase().includes(k.trim().toLowerCase()));

/** What a winner was compared with: the channel's non-brand campaigns, or its siblings in a campaign or ad set. */
export type Peer = { kind: "channel"; count: number } | { kind: "siblings"; count: number; parent: string };

export type Finding = {
  accountId: string;
  level: Level;
  entityId: string;
  name: string;
  /** Campaign, then ad set / ad group, above it. */
  path: string[];
  kpi: KpiKey;
  value: number;
  peerValue: number;
  peer: Peer;
  /** As a fraction: 0.4 = 40% better. */
  uplift: number;
  conversions: number;
  spend: number;
  /** The volume it needed. */
  min: Volume;
};

export type ChannelScan = {
  winners: Finding[];
  /** Better by enough, but short of the volume: "almost winners". */
  near: Finding[];
  /** Brand campaigns left out, by name. */
  brand: string[];
};

const campaignOnly = (type: string | null) => (CAMPAIGN_ONLY_TYPES as readonly (string | null)[]).includes(type);

/** Scan one client channel. `rows` are its campaigns, ad sets / ad groups and ads, added up over the window. */
export function scanChannel(rows: readonly EntityTotals[], kpi: KpiKey | null, rules: WinnerRules): ChannelScan {
  const out: ChannelScan = { winners: [], near: [], brand: [] };
  if (!kpi || !SCANNABLE.includes(kpi)) return out;
  const live = rows.filter((r) => isRunning(r.campaignStatus) && (r.level === "campaign" || isRunning(r.adGroupStatus)));
  const campaigns = live.filter((r) => r.level === "campaign");
  out.brand = [...new Set(rows.filter((r) => r.level === "campaign" && isBrand(r.campaignName, rules.brandKeywords)).map((r) => r.campaignName))];
  const pool = campaigns.filter((c) => !isBrand(c.campaignName, rules.brandKeywords));

  const test = (r: EntityTotals, peers: EntityTotals[], peer: Peer, path: string[], name: string) => {
    if (peers.length === 0) return;
    const min = r.level === "ad" ? rules.adMin : rules.min;
    const together = add(peers);
    // Too little volume in the peer group: no winner rather than a false one.
    if (!enough(together, min)) return;
    const peerValue = kpiValue(kpi, together);
    const value = kpiValue(kpi, r);
    if (peerValue === null || peerValue <= 0 || value === null) return;
    const uplift = upliftOf(kpi, value, peerValue);
    if (!(uplift > rules.uplift)) return;
    const f: Finding = { accountId: r.accountId, level: r.level, entityId: r.entityId, name, path, kpi, value, peerValue, peer, uplift, conversions: r.conversions, spend: r.spend, min };
    (enough(r, min) ? out.winners : out.near).push(f);
  };

  for (const c of pool) {
    test(c, pool, { kind: "channel", count: pool.length }, [], c.campaignName);
    if (campaignOnly(c.campaignType)) continue;
    const sets = live.filter((r) => r.level === "ad_group" && r.accountId === c.accountId && r.campaignId === c.campaignId);
    for (const s of sets) {
      const name = s.adGroupName ?? s.entityId;
      test(s, sets.filter((x) => x !== s), { kind: "siblings", count: sets.length - 1, parent: c.campaignName }, [c.campaignName], name);
      const ads = live.filter((r) => r.level === "ad" && r.accountId === s.accountId && r.adGroupId === s.adGroupId);
      for (const a of ads) test(a, ads.filter((x) => x !== a), { kind: "siblings", count: ads.length - 1, parent: name }, [c.campaignName, name], a.adName ?? a.entityId);
    }
  }
  const byUplift = (a: Finding, b: Finding) => b.uplift - a.uplift;
  out.winners.sort(byUplift);
  out.near.sort(byUplift);
  return out;
}

type DayRow = Pick<
  MetricRow,
  | "dealId"
  | "clientId"
  | "channel"
  | "accountId"
  | "date"
  | "level"
  | "entityId"
  | "campaignId"
  | "campaignName"
  | "campaignType"
  | "campaignStatus"
  | "adGroupId"
  | "adGroupName"
  | "adGroupStatus"
  | "adName"
  | "spend"
  | "conversions"
  | "conversionValue"
  | "impressions"
  | "clicks"
>;

/**
 * Daily rows added up per channel deal and entity, names and statuses from the newest day.
 * The database does the same in winner_totals (supabase/migrations/…_winners_scan.sql).
 */
export function addUpEntities(rows: readonly DayRow[]): (EntityTotals & { dealId: string; clientId: string; channel: string })[] {
  const out = new Map<string, EntityTotals & { dealId: string; clientId: string; channel: string; newest: string }>();
  for (const r of rows) {
    const k = `${r.dealId}|${r.accountId}|${r.level}|${r.entityId}`;
    const p = out.get(k);
    if (!p) {
      out.set(k, {
        dealId: r.dealId,
        clientId: r.clientId,
        channel: r.channel,
        accountId: r.accountId,
        level: r.level,
        entityId: r.entityId,
        campaignId: r.campaignId,
        campaignName: r.campaignName,
        campaignType: r.campaignType,
        campaignStatus: r.campaignStatus,
        adGroupId: r.adGroupId,
        adGroupName: r.adGroupName,
        adGroupStatus: r.adGroupStatus,
        adName: r.adName,
        spend: r.spend,
        conversions: r.conversions,
        value: r.conversionValue,
        impressions: r.impressions,
        clicks: r.clicks,
        newest: r.date,
      });
      continue;
    }
    p.spend = Math.round((p.spend + r.spend) * 100) / 100;
    p.conversions = Math.round((p.conversions + r.conversions) * 100) / 100;
    p.value = p.value === null || r.conversionValue === null ? null : Math.round((p.value + r.conversionValue) * 100) / 100;
    p.impressions += r.impressions;
    p.clicks += r.clicks;
    if (r.date > p.newest) Object.assign(p, { newest: r.date, campaignName: r.campaignName, campaignStatus: r.campaignStatus, adGroupName: r.adGroupName, adGroupStatus: r.adGroupStatus, adName: r.adName, campaignType: r.campaignType });
  }
  return [...out.values()].map(({ newest: _, ...x }) => x);
}

/** "Campaign", "Ad set", "Ad group", "Ad": the channel's own name for a level. */
export function levelName(channel: string, level: Level): string {
  return isProfiled(channel) ? LEVEL_NAMES[channel][level] : level === "campaign" ? "Campaign" : level === "ad_group" ? "Ad group" : "Ad";
}

/** What it was compared with, in words: "Google Ads average (2 non-brand campaigns)", "1 other ad group in "Search - Generic"". */
export function peerText(f: Pick<Finding, "peer" | "level">, channel: string): string {
  if (f.peer.kind === "channel") return `${CHANNEL_LABELS[channel as Channel] ?? channel} average (${f.peer.count} non-brand campaign${f.peer.count === 1 ? "" : "s"})`;
  const what = levelName(channel, f.level).toLowerCase();
  return `${f.peer.count} other ${what}${f.peer.count === 1 ? "" : "s"} in “${f.peer.parent}”`;
}
