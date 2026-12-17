import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, Folder, Image as ImageIcon, Layers, Trophy } from "lucide-react";
import { Card, ChannelIcon, LinkTabs, Notice, Pill, ProgressBar, StatusDot, Tag, TreeTable, type Status, type TreeColumn, type TreeRow } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { LEVEL_NAMES, isProfiled, type ProfiledChannel } from "@/lib/windsor";
import { addDays, feedLabel } from "@/lib/windsor-load";
import { verdict, type BudgetHolder, type HolderSuggestion, type Suggestions } from "@/lib/suggestions";
import type { Deps, StoredMetric } from "@/server/deps";
import type { ClientPacing } from "@/server/pacing";
import { channelSuggestions } from "@/server/suggestions";
import { winnersScan, type WinnerItem } from "@/server/winners";
import { formatKpi, KPIS } from "@/lib/kpis";
import { peerText } from "@/lib/winners";
import { LOADED_CHANNELS, loadToday } from "@/server/windsor/daily-load";
import { budgetText, freq, LAST_COLUMN, perDayText, status, TYPE } from "./ad-figures";
import { ExpandAll } from "./expand-all";
import styles from "./client.module.css";

const money = (n: number, cents = false) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
const num = (n: number) => n.toLocaleString("en-AU", { maximumFractionDigits: 2 });
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const PLATFORM: Record<ProfiledChannel, string> = {
  google_ads: "Google Ads",
  meta: "Meta Ads Manager",
  microsoft: "Microsoft Advertising",
  linkedin: "LinkedIn Campaign Manager",
  tiktok: "TikTok Ads Manager",
  pinterest: "Pinterest Ads Manager",
  reddit: "Reddit Ads Manager",
  chatgpt: "ChatGPT Ads Manager",
};
const NOT_AVAILABLE = "Not available for this channel";
const LIVE = new Set(["Enabled", "Active"]);
/** Whole dollars when there are no cents ("$450"), cents when there are ("$529.41"). */
const dollars = (n: number) => money(n, Math.round(n * 100) % 100 !== 0);
const perDay = (n: number) => `${dollars(n)}/day`;
const signed = (n: number) => `${n > 0 ? "+" : "−"}${dollars(Math.abs(n))} a day`;

/** The prototype's Suggested daily figure: "$60 → $50/day, −$10 a day", or a lifetime budget's "$X/day to finish lifetime". */
function SuggestedDaily({ s }: { s: HolderSuggestion }) {
  if (s.lifetime) {
    return (
      <>
        <strong>{perDay(s.suggested)}</strong>
        <span className={styles.figLabel} title={`${money(s.lifetime.remaining, true)} left over ${s.lifetime.daysLeft} day${s.lifetime.daysLeft === 1 ? "" : "s"}`}>to finish lifetime</span>
      </>
    );
  }
  const cur = s.holder.amount;
  const big = cur > 0 && Math.abs(s.change) / cur > 0.1;
  return (
    <>
      <strong>
        {big && <span className={styles.from}>{dollars(cur)}<ArrowRight size={14} aria-label="to" /></span>}
        {perDay(s.suggested)}
      </strong>
      <span className={s.change > 0 ? styles.up : s.change < 0 ? styles.down : styles.figLabel}>{s.change === 0 ? "No change" : signed(s.change)}</span>
    </>
  );
}

/** Why a channel has no suggestions, in plain words. */
function heldBack(s: Extract<Suggestions, { available: false }>, label: string, pace: ClientPacing["channels"][number]["pace"] | null, names: { ad_group: string }): string {
  if (s.why === "lifetime_no_end") {
    const who = s.unknownFlights.map((h) => `"${h.name}"`).join(", ");
    return `${who} ${s.unknownFlights.length === 1 ? "has a lifetime budget" : "have lifetime budgets"}, and ${label} doesn't report when ${s.unknownFlights.length === 1 ? "it ends" : "they end"}, so ${s.unknownFlights.length === 1 ? "its" : "their"} share per day can't be worked out. Suggestions are held back rather than guessed.`;
  }
  if (s.why === "none_active") return `None of the budgets set in ${label} are running, so there's nothing to adjust.`;
  if (pace?.kind === "no_data") return "These figures are out of date, so there are no suggestions until the next good load.";
  if (pace?.kind === "no_budget") return "There's no budget in HubSpot for this channel, so there's nothing to land on.";
  if (pace?.pacing && pace.pacing.daysLeft === 0) return "No budgeted days are left this month, so there's nothing to spread.";
  return `No suggestions for this channel yet: pacing has no daily figure to aim for. Budgets set on each ${names.ad_group.toLowerCase()} still show below.`;
}

/** The gold Winner tag from the Monday scan, saying what it beat and by how much. */
function WinnerTag({ w, scanDate }: { w: WinnerItem | undefined; scanDate: string }) {
  if (!w) return null;
  const title = `Winner in the Monday ${day(scanDate)} scan: ${KPIS[w.kpi].name} ${formatKpi(w.kpi, w.value)}, ${Math.round(w.uplift * 100)}% better than ${formatKpi(w.kpi, w.peerValue)}, ${peerText(w, w.channel)}`;
  return <Tag tone="winner" icon={<Trophy size={14} aria-hidden="true" />} title={title}>Winner +{Math.round(w.uplift * 100)}%</Tag>;
}

/** The Winners page's link target for a row: level, account and entity. */
export const focusKey = (r: { level: string; accountId: string; entityId: string }) => `${r.level}:${r.accountId}:${r.entityId}`;

const VERDICT_TONE: Record<"about_right" | "too_high" | "too_low", Status> = { about_right: "on-track", too_high: "over", too_low: "under" };

type Totals = { spend: number; impressions: number; clicks: number; conversions: number; value: number };
const totals = (rows: StoredMetric[]): Totals => ({
  spend: sum(rows.map((r) => r.spend)),
  impressions: rows.reduce((t, r) => t + r.impressions, 0),
  clicks: rows.reduce((t, r) => t + r.clicks, 0),
  conversions: sum(rows.map((r) => r.conversions)),
  value: sum(rows.map((r) => r.conversionValue ?? 0)),
});

/** The prototype's metric chips under a campaign: CPA first, then conversions, CTR, clicks and impressions, plus the platform's own last figure. */
function Chips({ t, extra, short }: { t: Totals; extra?: { label: string; value: string }; short?: boolean }) {
  return (
    <span className={styles.chips}>
      <span className={`${styles.chip} ${styles.chipMain}`}>CPA <strong>{t.conversions > 0 ? money(t.spend / t.conversions, true) : "—"}</strong></span>
      <span className={styles.chip}>Conv. <strong>{num(t.conversions)}</strong></span>
      <span className={styles.chip}>CTR <strong>{t.impressions > 0 ? `${((t.clicks / t.impressions) * 100).toFixed(2)}%` : "—"}</strong></span>
      {!short && <>
      <span className={styles.chip}>Clicks <strong>{num(t.clicks)}</strong></span>
      <span className={styles.chip}>Impr. <strong>{num(t.impressions)}</strong></span>
      {t.value > 0 && <span className={styles.chip}>Conv. value <strong>{money(t.value, true)}</strong></span>}
      {extra && <span className={styles.chip}>{extra.label} <strong>{extra.value}</strong></span>}
      </>}
    </span>
  );
}

/**
 * The prototype's Campaigns tab: one channel at a time (a tab per channel), its daily budgets
 * against what it needs, then a card per campaign with spend this month, the budget set in
 * the platform, the suggested daily budget and its figures, folding open to its ad groups or
 * ad sets and their ads. Spend, budgets and figures come from the Windsor load; the needed
 * and suggested daily budgets from the pacing engine and ticket #19's suggestions. Read only:
 * staff make the changes in the ad platform.
 */
export async function Campaigns({ deps, client, deals, channel, pacing, focus }: { deps: Deps; client: Client; deals: ChannelDeal[]; channel?: string; pacing: ClientPacing | null; focus?: string }) {
  const today = await loadToday(deps);
  const monthStart = `${addDays(today, -1).slice(0, 8)}01`;
  const [feeds, rows, links] = await Promise.all([deps.feeds.list(), deps.metrics.forClient(client.id, monthStart), deps.linkedAccounts.list()]);
  const lines = deals.filter((d) => d.clientId === client.id && d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  if (lines.length === 0) return <Notice tone="neutral">No channels to show yet.</Notice>;
  const deal = lines.find((d) => d.channel === channel) ?? lines[0];
  const ch = deal.channel!;
  const label = CHANNEL_LABELS[ch];
  const feed = feeds.find((f) => f.clientId === client.id && f.channel === ch);
  const fl = feedLabel(feed, deps.now());
  const own = rows.filter((r) => r.dealId === deal.id);
  const loaded = isProfiled(ch) && LOADED_CHANNELS.includes(ch as ProfiledChannel);
  const paceOf = (dealId: string) => pacing?.channels.find((x) => x.deal.id === dealId)?.pace ?? null;
  const pace = paceOf(deal.id);

  const tabs = (
    <LinkTabs
      label="Channel"
      tabs={lines.map((d) => ({
        href: `/clients/${client.id}?tab=campaigns&ch=${d.channel}`,
        label: (
          <>
            <ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={16} label={CHANNEL_LABELS[d.channel!]} />
            {CHANNEL_LABELS[d.channel!]}
            {paceOf(d.id) && <span title={paceOf(d.id)!.label}><StatusDot status={paceOf(d.id)!.tone} /></span>}
          </>
        ),
        current: d.id === deal.id,
      }))}
    />
  );

  const camps = own.filter((r) => r.level === "campaign");
  if (!loaded || camps.length === 0) {
    return (
      <>
        {tabs}
        <Notice tone="neutral">
          {!loaded
            ? `${label}'s Windsor figures aren't loaded by the 6:00 load.`
            : feed
              ? "No figures have loaded yet."
              : links.some((l) => l.dealId === deal.id)
                ? "Waiting for data: the Windsor account is linked, and its figures arrive with the next 6:00 load."
                : "Waiting for data: the figures arrive with the next 6:00 load once a Windsor account is linked."}
        </Notice>
      </>
    );
  }

  const pch = ch as ProfiledChannel;
  const names = LEVEL_NAMES[pch];
  const newest = camps.map((r) => r.date).sort().at(-1)!;
  const onNewest = own.filter((r) => r.date === newest);
  const loadedAt = camps.map((r) => r.loadedAt).sort().at(-1) ?? null;
  const [{ suggestions: sg }, scan] = await Promise.all([channelSuggestions(deps, { client, deal, pace, rows: own }), winnersScan(deps, { clientId: client.id })]);
  // Ticket #18: this week's winners on this channel, by account + level + entity.
  const wins = new Map(scan.winners.filter((w) => w.dealId === deal.id).map((w) => [`${w.accountId}:${w.level}:${w.entityId}`, w]));
  const winOf = (r: StoredMetric) => wins.get(`${r.accountId}:${r.level}:${r.entityId}`);
  // Ticket #18: "Show" on the Winners page opens the tab at one campaign, ad set or ad (focus=level:account:entity), unfolded and in view.
  const isFocus = (r: StoredMetric) => focus === focusKey(r);
  const holds = (r: StoredMetric, level: "campaign" | "ad_group") =>
    !!focus && own.some((x) => focus === focusKey(x) && x.accountId === r.accountId && (level === "campaign" ? x.campaignId === r.campaignId && x.level !== "campaign" : x.adGroupId === r.adGroupId && x.level === "ad"));
  const focusProps = (r: StoredMetric, base: string) => (isFocus(r) ? { id: "focus", className: `${base} ${styles.focused}` } : { className: base });
  const ok = sg.available ? sg : null;
  const holderOf = (r: StoredMetric): BudgetHolder | undefined =>
    sg.holders.find((h) => (h.kind === "shared" ? h.entityId === r.entityId && r.level === "campaign" : h.key === `${r.accountId}:${r.entityId}` && h.level === r.level));
  const sharedWith = (r: StoredMetric) => (r.level === "campaign" && r.sharedBudgetId && !holderOf(r) ? sg.holders.find((h) => h.kind === "shared" && h.sharedId === r.sharedBudgetId) : undefined);
  const latest = onNewest.filter((r) => r.level === "campaign");
  const mtdOf = (level: string, id: string) => own.filter((r) => r.level === level && r.entityId === id);
  const channelSpend = sum(camps.map((r) => r.spend));
  /** The suggested change inside a campaign, all its budgets added (for "biggest suggested change first"). */
  const changeIn = (c: StoredMetric) =>
    ok ? Object.values(ok.byKey).filter((x) => x.holder.campaignId === c.campaignId && x.holder.key.startsWith(`${c.accountId}:`)).reduce((t, x) => t + Math.abs(x.change), 0) : 0;
  const list = latest.map((c) => ({ c, t: totals(mtdOf("campaign", c.entityId)), change: changeIn(c) })).sort((a, b) => b.change - a.change || b.t.spend - a.t.spend);
  const top = Math.max(...list.map((x) => x.t.spend), 1);
  const groupsOf = (c: StoredMetric) => onNewest.filter((g) => g.level === "ad_group" && g.accountId === c.accountId && g.campaignId === c.campaignId).map((g) => ({ g, t: totals(mtdOf("ad_group", g.entityId)) })).sort((a, b) => b.t.spend - a.t.spend);
  const adsOf = (g: StoredMetric) => onNewest.filter((a) => a.level === "ad" && a.accountId === g.accountId && a.adGroupId === g.adGroupId).map((a) => ({ a, t: totals(mtdOf("ad", a.entityId)) })).sort((x, y) => y.t.spend - x.t.spend);
  const lastFigure = (r: StoredMetric) =>
    LAST_COLUMN[pch] === "none" ? undefined : LAST_COLUMN[pch] === "lost" ? (r.budgetLostImpressionShare !== null ? { label: "Lost to budget", value: `${(r.budgetLostImpressionShare * 100).toFixed(1)}%` } : undefined) : r.frequency !== null ? { label: "Frequency", value: freq(r.frequency) } : undefined;
  const where = (c: StoredMetric) => {
    if (pch === "meta") return c.dailyBudget !== null || c.lifetimeBudget !== null ? "Campaign budget (Advantage+)" : "Set on each ad set";
    if (pch === "linkedin") return "Set on each ad set";
    if (pch === "chatgpt") return c.dailyBudget !== null || c.lifetimeBudget !== null ? "Campaign spend limit" : "No spend limit set";
    if (pch === "tiktok" || pch === "pinterest" || pch === "reddit") return c.dailyBudget !== null || c.lifetimeBudget !== null ? "Campaign budget (CBO)" : "Set on each ad group";
    return c.sharedBudgetId ? "Shared budget" : "Campaign budget";
  };
  const yest = totals(onNewest.filter((r) => r.level === "campaign"));
  // Ticket #7: with no budget set in the platform (ChatGPT ads with no spend limit), pacing uses the HubSpot budget and suggestions are off.
  const canSuggest = !(!sg.available && sg.why === "no_budget_field");
  /** The Suggested daily cell for a row that holds a budget. */
  const suggestedFor = (r: StoredMetric) => {
    if (!canSuggest) return <span className={styles.muted}>{NOT_AVAILABLE}</span>;
    const h = holderOf(r);
    if (!h) return null;
    if (!h.active) return <span className={styles.muted}>Not running, so not counted</span>;
    const x = ok?.byKey[h.key];
    return x ? <SuggestedDaily s={x} /> : <span className={styles.muted}>Held back</span>;
  };
  const budgetType = (r: StoredMetric) => (holderOf(r)?.kind === "shared" ? "Daily" : r.dailyBudget !== null ? "Daily" : r.lifetimeBudget !== null ? "Lifetime" : "");
  const v = ok ? verdict(ok) : null;
  const tone: Status = v ? (v.kind !== "about_right" && pace?.tone === "critical" ? "critical" : VERDICT_TONE[v.kind]) : "neutral";
  const diff = ok && ok.currentTotal > 0 ? Math.abs(ok.needed / ok.currentTotal - 1) : 0;

  /**
   * A campaign's ad sets (or ad groups) and their ads as one table: names indented under
   * their parent, and spend, budget, suggestion and figures in aligned columns, so they read
   * straight down. Budget and suggestion columns appear only where budgets are set on the ad
   * sets; the last-figure column only where the platform reports it.
   */
  const AdSetTable = ({ c, kids }: { c: StoredMetric; kids: { g: StoredMetric; t: Totals }[] }) => {
    const budgets = kids.some(({ g }) => holderOf(g));
    const extraLabel = LAST_COLUMN[pch] === "frequency" ? "Frequency" : null;
    const anyValue = kids.some(({ t }) => t.value > 0);
    const columns: TreeColumn[] = [
      { key: "name", label: `${names.ad_group} / ${names.ad.toLowerCase()}` },
      { key: "spend", label: "Spent this month", num: true },
      ...(budgets ? [{ key: "budget", label: "Budget in platform", num: true }, { key: "suggested", label: "Suggested daily", num: true }] : []),
      { key: "cpa", label: "CPA", num: true },
      { key: "conv", label: "Conv.", num: true },
      { key: "ctr", label: "CTR", num: true },
      ...(anyValue ? [{ key: "value", label: "Conv. value", num: true }] : []),
      ...(extraLabel ? [{ key: "extra", label: extraLabel, num: true }] : []),
    ];
    const figures = (r: StoredMetric, t: Totals, withExtra: boolean): ReactNode[] => [
      t.conversions > 0 ? money(t.spend / t.conversions, true) : "—",
      num(t.conversions),
      t.impressions > 0 ? `${((t.clicks / t.impressions) * 100).toFixed(2)}%` : "—",
      ...(anyValue ? [t.value > 0 ? money(t.value, true) : "—"] : []),
      ...(extraLabel ? [withExtra ? (lastFigure(r)?.value ?? "—") : ""] : []),
    ];
    const name = (text: string | null, r: StoredMetric, icon: ReactNode, st?: string | null) => {
      const shown = st ? status(st) : null;
      return (
        <>
          <span className={styles.treeName}>{icon}{text}</span>
          <WinnerTag w={winOf(r)} scanDate={scan.scanDate} />
          {shown && !LIVE.has(shown) && <Tag>{shown}</Tag>}
        </>
      );
    };
    const rowsOf: TreeRow[] = kids.map(({ g, t: gt }) => {
      const h = holderOf(g);
      return {
        key: g.entityId,
        id: isFocus(g) ? "focus" : `row-ad_group-${g.entityId}`,
        focused: isFocus(g),
        open: holds(g, "ad_group"),
        name: g.adGroupName ?? names.ad_group,
        cells: [
          name(g.adGroupName, g, <Layers size={14} aria-label={names.ad_group} />, g.adGroupStatus),
          <strong key="s">{money(gt.spend)}</strong>,
          ...(budgets
            ? [
                h ? (
                  <span key="b" className={styles.cellStack}>
                    <strong>{budgetText(g)}</strong>
                    <span className={styles.figLabel}>{budgetType(g)}{g.dailyBudget === null && perDayText(g) ? ` · ${perDayText(g)}` : ""}</span>
                  </span>
                ) : (
                  <span key="b" className={styles.figLabel}>—</span>
                ),
                <span key="g" className={styles.cellStack}>{suggestedFor(g) ?? <span className={styles.figLabel}>—</span>}</span>,
              ]
            : []),
          ...figures(g, gt, true),
        ],
        children: adsOf(g).map(({ a, t: at }) => ({
          key: a.entityId,
          id: isFocus(a) ? "focus" : `row-ad-${a.entityId}`,
          focused: isFocus(a),
          name: a.adName ?? names.ad,
          cells: [name(a.adName, a, <ImageIcon size={14} aria-label={names.ad} />), money(at.spend), ...(budgets ? ["", ""] : []), ...figures(a, at, false)],
        })),
      };
    });
    return <TreeTable label={`${c.campaignName}: ${names.ad_group.toLowerCase()}s and ${names.ad.toLowerCase()}s`} columns={columns} rows={rowsOf} />;
  };

  return (
    <>
      {tabs}
      <p className={styles.muted}>
        <Pill status={fl.tone}>{fl.label}</Pill> Figures to {day(newest)}{loadedAt ? `, loaded ${formatWhen(loadedAt)}` : ""} · {day(addDays(newest, -2))} to {day(newest)} reloaded each morning ·{" "}
        {day(newest)}: {money(yest.spend, true)}, {num(yest.clicks)} clicks, {num(yest.conversions)} conversions
      </p>
      {fl.outOfDate && (
        <Notice tone={fl.escalated ? "critical" : "warn"} role="alert">
          <strong>These figures are out of date.</strong> {feed?.reason ?? "The last good load was more than 30 hours ago."}
        </Notice>
      )}

      {ok && v ? (
        <Card title={`${label} daily budgets`} description={`Do the budgets set in ${label} add up to what this channel needs per day to land on plan?`}>
          <div className={styles.verdict} data-tone={tone}>
            {v.kind === "about_right" ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
            <strong>
              {v.kind === "about_right"
                ? "Budgets are about right. Keep the campaigns below as they are."
                : v.kind === "too_high"
                  ? `Budgets are ${perDay(v.by)} too high. Lower the campaigns below.`
                  : `Budgets are ${perDay(v.by)} too low. Raise the campaigns below.`}
            </strong>
            {pace && <Pill status={pace.tone}>{pace.label}</Pill>}
          </div>
          <p className={styles.budgetLine}>
            To land on plan this channel needs about <strong>{perDay(ok.needed)}</strong>. Active daily budgets total <strong>{perDay(ok.currentTotal)}</strong>
            {diff >= 0.005 && <span className={styles.mutedInline}> ({Math.round(diff * 100)}% {ok.needed < ok.currentTotal ? "less" : "more"} than now)</span>}
            {ok.lifetimeTotal > 0 && <span className={styles.mutedInline}>, including {perDay(ok.lifetimeTotal)} to finish lifetime budgets</span>}.
          </p>
          <ProgressBar
            value={ok.currentTotal}
            max={Math.max(ok.needed, ok.currentTotal) * 1.12 || 1}
            plan={ok.needed}
            planLabel={`Needed ${perDay(ok.needed)}`}
            status={tone}
            label={`Active daily budgets ${perDay(ok.currentTotal)}, needed ${perDay(ok.needed)}`}
          />
          <p className={styles.muted}>
            Active daily budgets now <strong>{perDay(ok.currentTotal)}</strong> · Needed to land on plan <strong>{perDay(ok.needed)}</strong>
          </p>
        </Card>
      ) : canSuggest && !sg.available ? (
        <Card title={`${label} daily budgets`} description={`Do the budgets set in ${label} add up to what this channel needs per day to land on plan?`}>
          <Notice tone="neutral">{heldBack(sg, label, pace, names)}</Notice>
        </Card>
      ) : (
        <Card title={`${label} daily budgets`} description={`No budget or spend limit is set in ${label}, so there are no daily budgets to compare.`}>
          <p className={styles.budgetLine}>
            This channel paces on its HubSpot budget{deal.monthlyBudget !== null ? <> of <strong>{money(deal.monthlyBudget)} a month</strong></> : ""} against spend. Plan &amp; pacing shows the line.
          </p>
        </Card>
      )}

      <Card title="Campaigns" description={ok ? `Where ${label} spend is going and the suggested daily budget for each. Biggest suggested change first.` : `Where ${label} spend is going this month and the budget set for each. Biggest spend first.`}>
        <ExpandAll className={styles.campaignList}>
          <Notice tone="info">Make changes in {PLATFORM[pch]}. This tool is read-only and never edits campaigns or budgets.</Notice>
          {!canSuggest && (
            <Notice tone="info">
              <strong>Suggestions not available for this channel.</strong> No budget or spend limit is set in {label}, so this channel paces on its HubSpot budget
              {deal.monthlyBudget !== null ? ` (${money(deal.monthlyBudget)} a month)` : ""} against spend, and the tool can&apos;t suggest daily budgets for it.
            </Notice>
          )}
          {pch === "chatgpt" && (
            <Notice tone="neutral">Windsor doesn&apos;t send ChatGPT ads&apos; account currency, so spend is taken to be in {client.currency ?? "AUD"}, the client&apos;s currency.</Notice>
          )}
          {pch === "linkedin" && (
            <Notice tone="info">
              Named as in LinkedIn Campaign Manager: <strong>Campaign</strong> (Windsor calls it a campaign group), then <strong>Ad set</strong> (Windsor calls it a campaign), then Ad.
            </Notice>
          )}
          {list.map(({ c, t }) => {
            const kids = groupsOf(c);
            const pool = sharedWith(c);
            // Budgets set on each ad set / ad group: the campaign shows only where they live (the prototype's "Set on each ad set").
            const setLevel = !holderOf(c) && !pool && kids.some((k) => holderOf(k.g));
            const nAds = kids.reduce((n, k) => n + adsOf(k.g).length, 0);
            const st = status(c.campaignStatus);
            return (
              <div key={c.entityId} {...focusProps(c, styles.campaign)}>
                <div className={styles.campaignTop}>
                  <div className={styles.campaignName}>
                    <Tag icon={<Folder size={14} />}>{names.campaign}</Tag>
                    <strong>{c.campaignName}</strong>
                    <span className={styles.tags}>
                      <WinnerTag w={winOf(c)} scanDate={scan.scanDate} />
                      <Pill status={LIVE.has(st) ? "on-track" : "neutral"}>{st}</Pill>
                      {TYPE[c.campaignType ?? ""] && <Tag>{TYPE[c.campaignType ?? ""]}</Tag>}
                      {kids.length > 0 && <Tag>{kids.length} {names.ad_group.toLowerCase()}{kids.length === 1 ? "" : "s"}</Tag>}
                      {nAds > 0 && <Tag>{nAds} {names.ad.toLowerCase()}{nAds === 1 ? "" : "s"}</Tag>}
                      {c.campaignType === "PERFORMANCE_MAX" && <Tag>No ad groups in Google&apos;s reports</Tag>}
                      {c.campaignType === "UPGRADED_SMART_PLUS" && <Tag>Read as one campaign: TikTok automates its ad groups</Tag>}
                    </span>
                  </div>
                  <div className={styles.figure}>
                    <span className={styles.figLabel}>Spent this month</span>
                    <strong>{money(t.spend)}</strong>
                    <ProgressBar value={t.spend} max={top} status="neutral" label={`${money(t.spend)} of ${money(channelSpend)} channel spend`} />
                  </div>
                  <div className={styles.figure}>
                    <span className={styles.figLabel}>Budget in platform</span>
                    {setLevel ? (
                      <span className={styles.figLabel}>Set on each {names.ad_group.toLowerCase()}</span>
                    ) : pool ? (
                      <>
                        <strong>Uses shared budget</strong>
                        <span className={styles.figLabel}>Shared with &ldquo;{pool.name}&rdquo;</span>
                      </>
                    ) : (
                      <>
                        {(c.dailyBudget !== null || c.lifetimeBudget !== null || !/^Set on each/.test(where(c))) && <strong>{budgetText(c)}</strong>}
                        <span className={styles.figLabel}>{budgetType(c)} {where(c)}</span>
                        {c.dailyBudget === null && perDayText(c) && <span className={styles.figLabel}>{perDayText(c)}</span>}
                      </>
                    )}
                  </div>
                  <div className={styles.figure}>
                    {(suggestedFor(c) || !canSuggest) && <span className={styles.figLabel}>Suggested daily</span>}
                    {suggestedFor(c)}
                  </div>
                </div>
                <div className={styles.campaignFoot}>
                  <Chips t={t} extra={lastFigure(c)} />
                </div>
                {kids.length > 0 && (
                  <details className={styles.kids} open={holds(c, "campaign") || undefined}>
                    <summary><ChevronRight size={14} aria-hidden="true" />Show {kids.length} {names.ad_group.toLowerCase()}{kids.length === 1 ? "" : "s"}</summary>
                    <div className={styles.tree}>
                      <AdSetTable c={c} kids={kids} />
                    </div>
                  </details>
                )}
              </div>
            );
          })}
          <div className={styles.campaignTotal}>
            <div className={styles.campaignTop}>
              <strong>{label} total</strong>
              <div className={styles.figure}><span className={styles.figLabel}>Spent this month</span><strong>{money(channelSpend)}</strong></div>
              <div className={styles.figure}>
                <span className={styles.figLabel}>Active daily budgets</span>
                <strong>{!canSuggest ? "None set" : sg.currentTotal !== null ? perDay(sg.currentTotal) : "—"}</strong>
                {ok && ok.lifetimeTotal > 0 && <span className={styles.figLabel}>incl. {perDay(ok.lifetimeTotal)} lifetime</span>}
              </div>
              <div className={styles.figure}>
                <span className={styles.figLabel}>Needed daily</span>
                <strong>{ok ? perDay(ok.needed) : <span className={styles.muted}>No suggestion</span>}</strong>
              </div>
            </div>
            <Chips t={totals(camps)} />
            {ok && <p className={styles.muted}>Active budgets <strong>{perDay(ok.currentTotal)}</strong> vs <strong>{perDay(ok.needed)}</strong> needed</p>}
          </div>
        </ExpandAll>
      </Card>
    </>
  );
}
