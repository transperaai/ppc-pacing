import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, ChannelIcon, Notice, PageHeader, Pill, StatTile, SubText, Table, tableStyles, Tag } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, SIZE_BAND_LABELS, type ChannelDeal } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { addDays, feedLabel } from "@/lib/windsor-load";
import type { Alert, ChannelFeed, StoredMetric } from "@/server/deps";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { LOADED_CHANNELS, loadToday } from "@/server/windsor/daily-load";
import styles from "./client.module.css";

// The client page (F-14). Ticket #5 shows what the Windsor load brought in for Google Ads:
// yesterday's spend, month to date, and campaigns with their ad groups, each figure
// labelled "out of date" when the last load failed a check. Pacing arrives in ticket #9.

const money = (n: number | null | undefined, cents = true) =>
  n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
const count = (n: number) => n.toLocaleString("en-AU", { maximumFractionDigits: 2 });
const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const STATUS: Record<string, string> = { ENABLED: "Enabled", PAUSED: "Paused", REMOVED: "Removed" };
const TYPE: Record<string, string> = { SEARCH: "Search", PERFORMANCE_MAX: "Performance Max", SHOPPING: "Shopping", DISPLAY: "Display", VIDEO: "Video" };

function ChannelCard({ deal, feed, rows, alerts, yesterday, now }: { deal: ChannelDeal; feed: ChannelFeed | undefined; rows: StoredMetric[]; alerts: Alert[]; yesterday: string; now: Date }) {
  const channel = deal.channel!;
  const label = feedLabel(feed, now);
  const campaigns = rows.filter((r) => r.level === "campaign");
  const newest = campaigns.map((r) => r.date).sort().at(-1) ?? null;
  const onNewest = campaigns.filter((r) => r.date === newest);
  const loadedAt = campaigns.map((r) => r.loadedAt).sort().at(-1) ?? null;
  const stale = label.outOfDate;
  const reloaded = newest ? `${day(addDays(newest, -2))} to ${day(newest)}` : "—";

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
      {(stale || label.label === "Needs setup: currency") && (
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
            <StatTile label="Reloaded each morning" value={reloaded} note={`Yesterday plus the 2 days before${loadedAt ? ` · loaded ${formatWhen(loadedAt)}` : ""}`} />
          </div>
          <CampaignTable rows={rows} date={newest!} stale={stale} />
        </>
      )}
    </Card>
  );
}

function CampaignTable({ rows, date, stale }: { rows: StoredMetric[]; date: string; stale: boolean }) {
  const mtd = (pick: (r: StoredMetric) => boolean) => sum(rows.filter(pick).map((r) => r.spend));
  const camps = rows.filter((r) => r.level === "campaign" && r.date === date).sort((a, b) => b.spend - a.spend);
  const groups = rows.filter((r) => r.level === "ad_group" && r.date === date);
  return (
    <Table aria-label={`Campaigns and ad groups on ${day(date)}`}>
      <thead>
        <tr>
          <th>Campaign / ad group</th>
          <th>Status</th>
          <th className={tableStyles.num}>Daily budget</th>
          <th className={tableStyles.num}>Spend {day(date)}</th>
          <th className={tableStyles.num}>Month to date</th>
          <th className={tableStyles.num}>Impressions</th>
          <th className={tableStyles.num}>Clicks</th>
          <th className={tableStyles.num}>Conversions</th>
          <th className={tableStyles.num}>Conv. value</th>
          <th className={tableStyles.num}>Lost to budget</th>
        </tr>
      </thead>
      <tbody>
        {camps.flatMap((c) => [
          <tr key={c.entityId}>
            <td>
              <strong>{c.campaignName}</strong>
              <SubText>
                {TYPE[c.campaignType ?? ""] ?? c.campaignType ?? "Campaign"}
                {c.campaignType === "PERFORMANCE_MAX" ? " · no ad groups in Google's reports" : ""}
                {stale ? " · out of date" : ""}
              </SubText>
            </td>
            <td>{STATUS[c.campaignStatus ?? ""] ?? c.campaignStatus ?? "—"}</td>
            <td className={tableStyles.num}>{money(c.dailyBudget)}</td>
            <td className={tableStyles.num}>{money(c.spend)}</td>
            <td className={tableStyles.num}>{money(mtd((r) => r.level === "campaign" && r.entityId === c.entityId))}</td>
            <td className={tableStyles.num}>{count(c.impressions)}</td>
            <td className={tableStyles.num}>{count(c.clicks)}</td>
            <td className={tableStyles.num}>{count(c.conversions)}</td>
            <td className={tableStyles.num}>{money(c.conversionValue)}</td>
            <td className={tableStyles.num}>{pct(c.budgetLostImpressionShare)}</td>
          </tr>,
          ...groups
            .filter((g) => g.campaignId === c.campaignId)
            .sort((a, b) => b.spend - a.spend)
            .map((g) => (
              <tr key={g.entityId} className={styles.group}>
                <td>
                  <span className={styles.groupName}>{g.adGroupName}</span>
                  <SubText>Ad group</SubText>
                </td>
                <td />
                <td className={tableStyles.num} />
                <td className={tableStyles.num}>{money(g.spend)}</td>
                <td className={tableStyles.num}>{money(mtd((r) => r.level === "ad_group" && r.entityId === g.entityId))}</td>
                <td className={tableStyles.num}>{count(g.impressions)}</td>
                <td className={tableStyles.num}>{count(g.clicks)}</td>
                <td className={tableStyles.num}>{count(g.conversions)}</td>
                <td className={tableStyles.num}>{money(g.conversionValue)}</td>
                <td className={tableStyles.num} />
              </tr>
            )),
        ])}
      </tbody>
    </Table>
  );
}

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await pageUserWith("board.view");
  const { id } = await params;
  const deps = await supabaseDeps();
  const client = await deps.clients.get(id);
  if (!client) notFound();
  const today = await loadToday(deps);
  const yesterday = addDays(today, -1);
  const monthStart = `${yesterday.slice(0, 8)}01`;
  const [deals, feeds, rows, alerts] = await Promise.all([
    deps.deals.list(),
    deps.feeds.list(),
    deps.metrics.forClient(client.id, monthStart),
    deps.alerts.list({ status: "open", clientId: client.id }),
  ]);
  const own = deals.filter((d) => d.clientId === client.id && d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  const loaded = own.filter((d) => LOADED_CHANNELS.includes(d.channel!));
  const later = own.filter((d) => !LOADED_CHANNELS.includes(d.channel!));
  const now = deps.now();

  return (
    <div className={styles.stack}>
      <PageHeader
        eyebrow={
          <Link href="/" className={styles.back}>
            ← Pacing board
          </Link>
        }
        title={client.name}
        description={`AM ${client.accountManager ?? "not set"} · ${client.sizeBand ? SIZE_BAND_LABELS[client.sizeBand] : "No size band"} · ${money(client.totalBudget, false)} a month · billed in ${client.currency ?? "AUD"}`}
      />

      {alerts.map((a) => (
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
        />
      ))}

      {later.length > 0 && (
        <Card title="Other channels" description="Their Windsor figures load in a later update (Meta, Microsoft and LinkedIn next, then TikTok, Pinterest, Reddit and ChatGPT ads).">
          <div className={styles.otherList}>
            {later.map((d) => (
              <Tag key={d.id} icon={<ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />}>
                {CHANNEL_LABELS[d.channel!]} {money(d.monthlyBudget, false)}
              </Tag>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
