import { ChevronRight, Folder } from "lucide-react";
import { Card, ChannelIcon, LinkTabs, Notice, Pending, Pill, ProgressBar, Tag } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { LEVEL_NAMES, isProfiled, type ProfiledChannel } from "@/lib/windsor";
import { addDays, channelDailyBudget, feedLabel, suggestionsAvailable } from "@/lib/windsor-load";
import type { Deps, StoredMetric } from "@/server/deps";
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
const SOON_NEEDED = "The spend per day this channel needs to land on plan comes with tickets #9 and #19";
const SOON_SUGGEST = "Suggested daily budgets come with ticket #19 (budget suggestions and Campaigns tab)";
const LIVE = new Set(["Enabled", "Active"]);

type Totals = { spend: number; impressions: number; clicks: number; conversions: number; value: number };
const totals = (rows: StoredMetric[]): Totals => ({
  spend: sum(rows.map((r) => r.spend)),
  impressions: rows.reduce((t, r) => t + r.impressions, 0),
  clicks: rows.reduce((t, r) => t + r.clicks, 0),
  conversions: sum(rows.map((r) => r.conversions)),
  value: sum(rows.map((r) => r.conversionValue ?? 0)),
});

/** The prototype's metric chips under a campaign: CPA first, then conversions, CTR, clicks and impressions, plus the platform's own last figure. */
function Chips({ t, extra }: { t: Totals; extra?: { label: string; value: string } }) {
  return (
    <span className={styles.chips}>
      <span className={`${styles.chip} ${styles.chipMain}`}>CPA <strong>{t.conversions > 0 ? money(t.spend / t.conversions, true) : "—"}</strong></span>
      <span className={styles.chip}>Conv. <strong>{num(t.conversions)}</strong></span>
      <span className={styles.chip}>CTR <strong>{t.impressions > 0 ? `${((t.clicks / t.impressions) * 100).toFixed(2)}%` : "—"}</strong></span>
      <span className={styles.chip}>Clicks <strong>{num(t.clicks)}</strong></span>
      <span className={styles.chip}>Impr. <strong>{num(t.impressions)}</strong></span>
      {t.value > 0 && <span className={styles.chip}>Conv. value <strong>{money(t.value, true)}</strong></span>}
      {extra && <span className={styles.chip}>{extra.label} <strong>{extra.value}</strong></span>}
    </span>
  );
}

/**
 * The prototype's Campaigns tab: one channel at a time (a tab per channel), its daily budgets
 * against what it needs, then a card per campaign with spend this month, the budget set in
 * the platform, the suggested daily budget and its figures, folding open to its ad groups or
 * ad sets. Spend, budgets and figures come from the Windsor load; the needed and suggested
 * budgets are placeholders until tickets #9 and #19.
 */
export async function Campaigns({ deps, client, deals, channel }: { deps: Deps; client: Client; deals: ChannelDeal[]; channel?: string }) {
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

  const tabs = (
    <LinkTabs
      label="Channel"
      tabs={lines.map((d) => ({
        href: `/clients/${client.id}?tab=campaigns&ch=${d.channel}`,
        label: <><ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={16} label={CHANNEL_LABELS[d.channel!]} />{CHANNEL_LABELS[d.channel!]}</>,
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
  const active = channelDailyBudget(onNewest);
  const latest = onNewest.filter((r) => r.level === "campaign");
  const mtdOf = (level: string, id: string) => own.filter((r) => r.level === level && r.entityId === id);
  const channelSpend = sum(camps.map((r) => r.spend));
  const list = latest.map((c) => ({ c, t: totals(mtdOf("campaign", c.entityId)) })).sort((a, b) => b.t.spend - a.t.spend);
  const top = Math.max(...list.map((x) => x.t.spend), 1);
  const groupsOf = (campaignId: string | null) => onNewest.filter((g) => g.level === "ad_group" && g.campaignId === campaignId).map((g) => ({ g, t: totals(mtdOf("ad_group", g.entityId)) })).sort((a, b) => b.t.spend - a.t.spend);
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
  const canSuggest = suggestionsAvailable(onNewest);
  const suggested = canSuggest ? <Pending title={SOON_SUGGEST}>Suggested</Pending> : <span className={styles.muted}>{NOT_AVAILABLE}</span>;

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

      {canSuggest ? (
        <Card title={`${label} daily budgets`} description={`Do the budgets set in ${label} add up to what this channel needs per day to land on plan?`}>
          <div className={styles.budgetHead}>
            <Pending title={SOON_NEEDED}>Too high / too low, and by how much</Pending>
          </div>
          <p className={styles.budgetLine}>
            To land on plan this channel needs about <Pending title={SOON_NEEDED}>$/day</Pending>. Active daily budgets total <strong>{active.daily > 0 ? `${money(active.daily, true)}/day` : "—"}</strong>
            {active.lifetimeCount ? `, plus ${active.lifetimeCount} lifetime budget${active.lifetimeCount === 1 ? "" : "s"}` : ""}.
          </p>
          <ProgressBar value={active.daily} max={Math.max(active.daily, 1) * 1.1} status="neutral" label={`Active daily budgets ${money(active.daily, true)} a day`} />
          <p className={styles.muted}>Active daily budgets now <strong>{money(active.daily, true)}/day</strong> · Needed to land on plan <Pending title={SOON_NEEDED}>$/day</Pending></p>
        </Card>
      ) : (
        <Card title={`${label} daily budgets`} description={`No budget or spend limit is set in ${label}, so there are no daily budgets to compare.`}>
          <p className={styles.budgetLine}>
            This channel paces on its HubSpot budget{deal.monthlyBudget !== null ? <> of <strong>{money(deal.monthlyBudget)} a month</strong></> : ""} against spend. Plan &amp; pacing shows the line.
          </p>
        </Card>
      )}

      <Card title="Campaigns" description={`Where ${label} spend is going this month and the budget set for each. Biggest spend first.`}>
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
            const kids = groupsOf(c.campaignId);
            const st = status(c.campaignStatus);
            return (
              <div key={c.entityId} className={styles.campaign}>
                <div className={styles.campaignTop}>
                  <div className={styles.campaignName}>
                    <Tag icon={<Folder size={14} />}>{names.campaign}</Tag>
                    <strong>{c.campaignName}</strong>
                    <span className={styles.tags}>
                      <Pill status={LIVE.has(st) ? "on-track" : "neutral"}>{st}</Pill>
                      {TYPE[c.campaignType ?? ""] && <Tag>{TYPE[c.campaignType ?? ""]}</Tag>}
                      {kids.length > 0 && <Tag>{kids.length} {names.ad_group.toLowerCase()}{kids.length === 1 ? "" : "s"}</Tag>}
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
                    <strong>{budgetText(c)}</strong>
                    <span className={styles.figLabel}>{c.dailyBudget !== null ? "Daily" : c.lifetimeBudget !== null ? "Lifetime" : ""} {where(c)}</span>
                    {c.dailyBudget === null && perDayText(c) && <span className={styles.figLabel}>{perDayText(c)}</span>}
                  </div>
                  <div className={styles.figure}>
                    <span className={styles.figLabel}>Suggested daily</span>
                    {suggested}
                  </div>
                </div>
                <div className={styles.campaignFoot}>
                  <Chips t={t} extra={lastFigure(c)} />
                </div>
                {kids.length > 0 && (
                  <details className={styles.kids}>
                    <summary><ChevronRight size={14} aria-hidden="true" />Show {kids.length} {names.ad_group.toLowerCase()}{kids.length === 1 ? "" : "s"}</summary>
                    {kids.map(({ g, t: gt }) => (
                      <div key={g.entityId} className={styles.kid}>
                        <div className={styles.campaignTop}>
                          <div className={styles.campaignName}>
                            <Tag>{names.ad_group}</Tag>
                            <span>{g.adGroupName}</span>
                            {g.adGroupStatus && <span className={styles.tags}><Pill status={LIVE.has(status(g.adGroupStatus)) ? "on-track" : "neutral"}>{status(g.adGroupStatus)}</Pill></span>}
                          </div>
                          <div className={styles.figure}><span className={styles.figLabel}>Spent this month</span><strong>{money(gt.spend)}</strong></div>
                          <div className={styles.figure}><span className={styles.figLabel}>Budget in platform</span><strong>{g.dailyBudget !== null || g.lifetimeBudget !== null ? budgetText(g) : "—"}</strong></div>
                          <div className={styles.figure}><span className={styles.figLabel}>Suggested daily</span>{suggested}</div>
                        </div>
                        <Chips t={gt} extra={LAST_COLUMN[pch] === "frequency" ? lastFigure(g) : undefined} />
                      </div>
                    ))}
                  </details>
                )}
              </div>
            );
          })}
          <div className={styles.campaignTotal}>
            <div className={styles.campaignTop}>
              <strong>{label} total</strong>
              <div className={styles.figure}><span className={styles.figLabel}>Spent this month</span><strong>{money(channelSpend)}</strong></div>
              <div className={styles.figure}><span className={styles.figLabel}>Active daily budgets</span><strong>{canSuggest ? `${money(active.daily, true)}/day` : "None set"}</strong></div>
              <div className={styles.figure}><span className={styles.figLabel}>Needed daily</span><Pending title={SOON_NEEDED}>$/day</Pending></div>
            </div>
            <Chips t={totals(camps)} />
          </div>
        </ExpandAll>
      </Card>
    </>
  );
}
