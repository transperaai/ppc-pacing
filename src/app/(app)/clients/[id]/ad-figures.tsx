import { Card, ChannelIcon, Notice, Pill, StatTile, SubText, Table, tableStyles, Tag } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { LEVEL_NAMES, isProfiled, type ProfiledChannel } from "@/lib/windsor";
import { addDays, channelDailyBudget, feedLabel } from "@/lib/windsor-load";
import type { Alert, ChannelFeed, StoredMetric } from "@/server/deps";
import type { Deps } from "@/server/deps";
import { LOADED_CHANNELS, loadToday } from "@/server/windsor/daily-load";
import styles from "./client.module.css";

// The client page's ad figures (F-14): what the Windsor load brought in per channel (ticket #5:
// Google Ads; ticket #6: Meta, Microsoft, LinkedIn): yesterday's spend, month to date, and
// campaigns with their ad groups or ad sets, in each platform's own words. Every figure is
// labelled "out of date" when the last load failed a check. Pacing arrives in ticket #9.

const money = (n: number | null | undefined, cents = true) =>
  n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
const count = (n: number) => n.toLocaleString("en-AU", { maximumFractionDigits: 2 });
const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const STATUS: Record<string, string> = {
  ENABLED: "Enabled",
  ACTIVE: "Active",
  Active: "Active",
  PAUSED: "Paused",
  Paused: "Paused",
  REMOVED: "Removed",
  ARCHIVED: "Archived",
  DELETED: "Deleted",
  Deleted: "Deleted",
  BudgetPaused: "Paused (budget)",
};
const TYPE: Record<string, string> = {
  SEARCH: "Search",
  PERFORMANCE_MAX: "Performance Max",
  SHOPPING: "Shopping",
  DISPLAY: "Display",
  VIDEO: "Video",
  // Meta campaign objectives.
  OUTCOME_LEADS: "Leads",
  OUTCOME_SALES: "Sales",
  OUTCOME_TRAFFIC: "Traffic",
  OUTCOME_AWARENESS: "Awareness",
  OUTCOME_ENGAGEMENT: "Engagement",
  OUTCOME_APP_PROMOTION: "App promotion",
};
const status = (s: string | null) => (s ? (STATUS[s] ?? s) : "—");

/** Daily budget per day, or a lifetime budget, as the platform sets it. */
const budgetText = (r: StoredMetric) => (r.dailyBudget !== null ? `${money(r.dailyBudget)}/day` : r.lifetimeBudget !== null ? `${money(r.lifetimeBudget)} lifetime` : "—");

/** The last column: Google and Microsoft report impression share lost to budget; Meta and LinkedIn report frequency. */
const LAST_COLUMN: Record<ProfiledChannel, "lost" | "frequency"> = { google_ads: "lost", microsoft: "lost", meta: "frequency", linkedin: "frequency" };
const freq = (n: number | null) => (n === null ? "—" : n.toFixed(2));

/** "summary" is the Plan & pacing tab (state and headline figures); "campaigns" is the Campaigns tab (the table). */
export type FiguresPart = "summary" | "campaigns";

function ChannelCard({ deal, feed, rows, alerts, yesterday, now, part }: { deal: ChannelDeal; feed: ChannelFeed | undefined; rows: StoredMetric[]; alerts: Alert[]; yesterday: string; now: Date; part: FiguresPart }) {
  const channel = deal.channel as ProfiledChannel;
  const label = feedLabel(feed, now);
  const campaigns = rows.filter((r) => r.level === "campaign");
  const newest = campaigns.map((r) => r.date).sort().at(-1) ?? null;
  const onNewest = campaigns.filter((r) => r.date === newest);
  const loadedAt = campaigns.map((r) => r.loadedAt).sort().at(-1) ?? null;
  const stale = label.outOfDate;
  const reloaded = newest ? `${day(addDays(newest, -2))} to ${day(newest)}` : "—";
  const budgets = channelDailyBudget(rows.filter((r) => r.date === newest));
  const pools = new Set(onNewest.filter((r) => r.sharedBudgetId).map((r) => r.sharedBudgetId)).size;

  return (
    <Card
      padded={false}
      title={
        <span className={styles.channelTitle}>
          <ChannelIcon channel={CHANNEL_ICON[channel]} size={22} label={CHANNEL_LABELS[channel]} />
          {CHANNEL_LABELS[channel]}
          <Pill status={label.tone}>{label.label}</Pill>
        </span>
      }
      description={
        <>
          {money(deal.monthlyBudget, false)} a month
          {feed?.lastGoodDate ? ` · Figures to ${day(feed.lastGoodDate)}, loaded ${formatWhen(feed.lastGoodAt)}` : ""}
          {feed ? ` · Last checked ${formatWhen(feed.checkedAt)}` : ""}
        </>
      }
    >
      {part === "summary" && (stale || label.label === "Needs setup: currency") && (
        <div className={styles.notice}>
          {stale ? (
            <Notice tone="critical" role="alert">
              <strong>These figures are out of date.</strong> {feed?.reason ?? `The last good load was more than 30 hours ago.`}{" "}
              {alerts.map((a) => (
                <span key={a.ref}>
                  No data alert {a.ref} is open{a.accountManager ? ` for ${a.accountManager}` : ""}.
                </span>
              ))}
            </Notice>
          ) : (
            <Notice tone="info">
              <strong>Needs setup: currency.</strong> {feed?.reason}
            </Notice>
          )}
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className={styles.notice}>
          <Notice tone="neutral">
            {feed ? "No figures have loaded yet." : "Waiting for data: the figures arrive with the next 6:00 load once a Windsor account is linked."}
          </Notice>
        </div>
      ) : (
        <>
          {part === "summary" && (
          <div className={styles.tiles}>
            <StatTile
              label={newest === yesterday ? `Yesterday (${day(newest)})` : `Spend on ${day(newest!)}`}
              value={money(sum(onNewest.map((r) => r.spend)))}
              status={stale ? "critical" : undefined}
              note={stale ? `Out of date: nothing newer than ${day(newest!)}` : `${count(sum(onNewest.map((r) => r.clicks)))} clicks · ${count(sum(onNewest.map((r) => r.conversions)))} conversions`}
            />
            <StatTile
              label={`Month to date (to ${day(newest!)})`}
              value={money(sum(campaigns.map((r) => r.spend)))}
              status={stale ? "critical" : undefined}
              note={stale ? "Out of date" : `of ${money(deal.monthlyBudget, false)} this month`}
            />
            <StatTile
              label="Daily budgets set in the platform"
              value={budgets.daily > 0 ? `${money(budgets.daily)}/day` : "—"}
              note={[
                pools ? `Shared budget counted once` : null,
                budgets.lifetimeCount ? `plus ${budgets.lifetimeCount} lifetime budget${budgets.lifetimeCount === 1 ? "" : "s"}` : null,
              ]
                .filter(Boolean)
                .join(" · ") || `On ${day(newest!)}`}
            />
            <StatTile label="Reloaded each morning" value={reloaded} note={`Yesterday plus the 2 days before${loadedAt ? ` · loaded ${formatWhen(loadedAt)}` : ""}`} />
          </div>
          )}
          {part === "campaigns" && channel === "linkedin" && (
            <div className={styles.notice}>
              <Notice tone="info">
                Named as in LinkedIn Campaign Manager: <strong>Campaign</strong> (Windsor calls it a campaign group), then <strong>Ad set</strong> (Windsor calls it a campaign), then
                Ad.
              </Notice>
            </div>
          )}
          {part === "campaigns" && <CampaignTable channel={channel} rows={rows} date={newest!} stale={stale} />}
        </>
      )}
    </Card>
  );
}

function CampaignTable({ channel, rows, date, stale }: { channel: ProfiledChannel; rows: StoredMetric[]; date: string; stale: boolean }) {
  const names = LEVEL_NAMES[channel];
  const last = LAST_COLUMN[channel];
  const mtd = (pick: (r: StoredMetric) => boolean) => sum(rows.filter(pick).map((r) => r.spend));
  const camps = rows.filter((r) => r.level === "campaign" && r.date === date).sort((a, b) => b.spend - a.spend);
  const groups = rows.filter((r) => r.level === "ad_group" && r.date === date);
  const sharing = (id: string | null) => (id ? camps.filter((c) => c.sharedBudgetId === id).length : 0);
  const campaignNote = (c: StoredMetric, children: StoredMetric[]) => {
    const bits: string[] = [];
    if (channel === "linkedin") bits.push(`${names.campaign} · ${children.length} ad set${children.length === 1 ? "" : "s"}`);
    else bits.push(TYPE[c.campaignType ?? ""] ?? c.campaignType ?? names.campaign);
    if (c.campaignType === "PERFORMANCE_MAX") bits.push("no ad groups in Google's reports");
    if (channel === "meta" && (c.dailyBudget !== null || c.lifetimeBudget !== null)) bits.push("Advantage campaign budget");
    if (channel === "meta" && c.dailyBudget === null && c.lifetimeBudget === null) bits.push("budgets set on each ad set");
    if (c.sharedBudgetId) bits.push(`shared budget with ${sharing(c.sharedBudgetId) - 1} other campaign${sharing(c.sharedBudgetId) === 2 ? "" : "s"}`);
    if (stale) bits.push("out of date");
    return bits.join(" · ");
  };
  return (
    <Table aria-label={`Campaigns and ${names.ad_group.toLowerCase()}s on ${day(date)}`}>
      <thead>
        <tr>
          <th>
            {names.campaign} / {names.ad_group.toLowerCase()}
          </th>
          <th>Status</th>
          <th className={tableStyles.num}>Budget</th>
          <th className={tableStyles.num}>Spend {day(date)}</th>
          <th className={tableStyles.num}>Month to date</th>
          <th className={tableStyles.num}>Impressions</th>
          <th className={tableStyles.num}>Clicks</th>
          <th className={tableStyles.num}>Conversions</th>
          <th className={tableStyles.num}>Conv. value</th>
          <th className={tableStyles.num}>{last === "lost" ? "Lost to budget" : "Frequency"}</th>
        </tr>
      </thead>
      <tbody>
        {camps.flatMap((c) => {
          const children = groups.filter((g) => g.campaignId === c.campaignId).sort((a, b) => b.spend - a.spend);
          return [
            <tr key={c.entityId}>
              <td>
                <strong>{c.campaignName}</strong>
                <SubText>{campaignNote(c, children)}</SubText>
              </td>
              <td>{status(c.campaignStatus)}</td>
              <td className={tableStyles.num}>{budgetText(c)}</td>
              <td className={tableStyles.num}>{money(c.spend)}</td>
              <td className={tableStyles.num}>{money(mtd((r) => r.level === "campaign" && r.entityId === c.entityId))}</td>
              <td className={tableStyles.num}>{count(c.impressions)}</td>
              <td className={tableStyles.num}>{count(c.clicks)}</td>
              <td className={tableStyles.num}>{count(c.conversions)}</td>
              <td className={tableStyles.num}>{money(c.conversionValue)}</td>
              <td className={tableStyles.num}>{last === "lost" ? pct(c.budgetLostImpressionShare) : freq(c.frequency)}</td>
            </tr>,
            ...children.map((g) => (
              <tr key={g.entityId} className={styles.group}>
                <td>
                  <span className={styles.groupName}>{g.adGroupName}</span>
                  <SubText>{names.ad_group}</SubText>
                </td>
                <td>{g.adGroupStatus ? status(g.adGroupStatus) : ""}</td>
                <td className={tableStyles.num}>{g.dailyBudget !== null || g.lifetimeBudget !== null ? budgetText(g) : ""}</td>
                <td className={tableStyles.num}>{money(g.spend)}</td>
                <td className={tableStyles.num}>{money(mtd((r) => r.level === "ad_group" && r.entityId === g.entityId))}</td>
                <td className={tableStyles.num}>{count(g.impressions)}</td>
                <td className={tableStyles.num}>{count(g.clicks)}</td>
                <td className={tableStyles.num}>{count(g.conversions)}</td>
                <td className={tableStyles.num}>{money(g.conversionValue)}</td>
                <td className={tableStyles.num}>{last === "frequency" ? freq(g.frequency) : ""}</td>
              </tr>
            )),
          ];
        })}
      </tbody>
    </Table>
  );
}

/** The loaded channels' figures and any open No data alerts, for the client page. */
export async function monthToDate(deps: Deps, clientId: string): Promise<{ spent: number | null; to: string | null }> {
  const yesterday = addDays(await loadToday(deps), -1);
  const rows = (await deps.metrics.forClient(clientId, `${yesterday.slice(0, 8)}01`)).filter((r) => r.level === "campaign");
  return { spent: rows.length ? sum(rows.map((r) => r.spend)) : null, to: rows.map((r) => r.date).sort().at(-1) ?? null };
}

export async function AdFigures({ deps, client, deals, part = "summary" }: { deps: Deps; client: Client; deals: ChannelDeal[]; part?: FiguresPart }) {
  const today = await loadToday(deps);
  const yesterday = addDays(today, -1);
  const monthStart = `${yesterday.slice(0, 8)}01`;
  const [feeds, rows, alerts] = await Promise.all([deps.feeds.list(), deps.metrics.forClient(client.id, monthStart), deps.alerts.list({ status: "open", clientId: client.id })]);
  const own = deals.filter((d) => d.clientId === client.id && d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  const isLoaded = (d: ChannelDeal) => isProfiled(d.channel!) && LOADED_CHANNELS.includes(d.channel as ProfiledChannel);
  const loaded = own.filter((d) => isLoaded(d) && (rows.some((r) => r.dealId === d.id) || feeds.some((f) => f.clientId === client.id && f.channel === d.channel)));
  const later = own.filter((d) => !isLoaded(d));
  const now = deps.now();
  if (part === "campaigns" && loaded.length === 0) {
    return <Notice tone="neutral">No campaign figures yet. They arrive with the first 6:00 load once a channel&apos;s Windsor account is linked.</Notice>;
  }
  return (
    <>
      {part === "summary" && alerts.map((a) => (
        <Notice key={a.ref} tone="critical" role="alert">
          <strong>
            {a.ref} · {a.title}
          </strong>{" "}
          · opened {formatWhen(a.openedAt)}
          {a.accountManager ? ` · ${a.accountManager} tagged` : ""}. {a.detail}
        </Notice>
      ))}
      {loaded.map((d) => (
        <ChannelCard
          key={d.id}
          deal={d}
          feed={feeds.find((f) => f.clientId === client.id && f.channel === d.channel)}
          rows={rows.filter((r) => r.dealId === d.id)}
          alerts={alerts.filter((a) => a.channel === d.channel)}
          yesterday={yesterday}
          now={now}
          part={part}
        />
      ))}
      {part === "summary" && loaded.length > 0 && later.length > 0 && (
        <Card title="Other channels" description="Their Windsor figures load in a later update (TikTok, Pinterest, Reddit and ChatGPT ads).">
          <div className={styles.otherList}>
            {later.map((d) => (
              <Tag key={d.id} icon={<ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />}>
                {CHANNEL_LABELS[d.channel!]} {money(d.monthlyBudget, false)}
              </Tag>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
