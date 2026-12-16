import Link from "next/link";
import { BarChart3, Pencil } from "lucide-react";
import { Button, Card, ChannelIcon, Notice, Pending, Pill, ProgressBar, SplitBar } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { LinePill } from "@/components/client-bits";
import { agencyToday, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { addDays, budgetBasis, feedLabel, hubspotPacingLine } from "@/lib/windsor-load";
import type { Deps } from "@/server/deps";
import { loadToday } from "@/server/windsor/daily-load";
import styles from "./client.module.css";

const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
const moneyCents = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/* Which ticket brings each figure the prototype shows that the build can't work out yet. */
export const SOON = {
  pace: "Pace comes with ticket #9 (pacing engine)",
  forecast: "Forecast comes with ticket #9 (pacing engine)",
  plan: "Plan for today and ahead / behind plan come with ticket #9 (pacing engine)",
  doThis: "The suggested daily spend comes with ticket #9 (pacing engine)",
  trend: "The spend trend chart (plan, spend and forecast) comes with ticket #9 (pacing engine)",
  kpis: "KPIs come with ticket #17 (KPI alerts and targets)",
  editBudget: "Edit budget comes with ticket #13 (edit budget in the app)",
};

/**
 * The prototype's Plan & pacing tab: how the month's budget splits between channels, then
 * one block per channel with its spend so far against budget, then the spend trend. Budget,
 * split and spend are real; pace, forecast, plan-for-today, the daily suggestion, KPIs and
 * the trend chart are placeholders until tickets #9 and #17.
 */
export async function PlanPacing({ deps, client, deals, linked }: { deps: Deps; client: Client; deals: ChannelDeal[]; linked: ReadonlySet<string> }) {
  const today = await loadToday(deps);
  const yesterday = addDays(today, -1);
  const [feeds, rows, alerts, links] = await Promise.all([deps.feeds.list(), deps.metrics.forClient(client.id, `${yesterday.slice(0, 8)}01`), deps.alerts.list({ status: "open", clientId: client.id }), deps.linkedAccounts.list()]);
  const lines = deals.filter((d) => d.clientId === client.id && d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  const total = client.totalBudget ?? 0;
  const allocated = sum(lines.map((d) => d.monthlyBudget ?? 0));
  const left = Math.round((total - allocated) * 100) / 100;
  const now = deps.now();

  return (
    <>
      {alerts.map((a) => (
        <Notice key={a.ref} tone="critical" role="alert">
          <strong>{a.ref} · {a.title}</strong> · opened {formatWhen(a.openedAt)}{a.accountManager ? ` · ${a.accountManager} tagged` : ""}. {a.detail}
        </Notice>
      ))}

      <section className={styles.section}>
        <header className={styles.sectionHead}>
          <h2>Budget split</h2>
          <p>How this month&apos;s {money(total)} is divided between channels</p>
        </header>
        <Card as="div">
          <div className={styles.splitTop}>
            <span>Monthly budget <strong>{money(total)}</strong></span>
            {Math.abs(left) < 0.5 ? (
              <Pill status="on-track">Fully allocated</Pill>
            ) : left > 0 ? (
              <Pill status="over">{money(left)} left to allocate</Pill>
            ) : (
              <Pill status="critical">{money(-left)} over-allocated</Pill>
            )}
            <span className={styles.spacer} />
            <Button size="sm" icon={<Pencil size={14} />} disabled title={SOON.editBudget}>Edit budget</Button>
          </div>
          <SplitBar
            label="Budget split by channel"
            total={total || allocated}
            parts={lines.map((d) => ({
              key: d.id,
              amount: d.monthlyBudget ?? 0,
              label: <span className={styles.chName}><ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={16} label={CHANNEL_LABELS[d.channel!]} />{CHANNEL_LABELS[d.channel!]}</span>,
              note: `${money(d.monthlyBudget ?? 0)} · ${pct((d.monthlyBudget ?? 0) / (total || allocated || 1))}`,
            }))}
          />
        </Card>
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHead}>
          <h2>Channel pacing</h2>
          <p>Spend so far against each channel&apos;s plan.</p>
        </header>
        <div className={styles.blocks}>
          {lines.map((d) => {
            const own = rows.filter((r) => r.dealId === d.id && r.level === "campaign");
            const feed = feedLabel(feeds.find((f) => f.clientId === client.id && f.channel === d.channel), now);
            // F-03 (ticket #8): a budget and no linked Windsor account, so nothing to pace.
            const state = lineState(client, d, { today: agencyToday(now), hasLinkedAccount: linked.has(d.id) });
            const nothing = state.nothingToPace;
            const spent = own.length ? sum(own.map((r) => r.spend)) : null;
            const budget = d.monthlyBudget ?? 0;
            const last7 = [...new Set(own.map((r) => r.date))].sort().slice(-7);
            const perDay = last7.length ? sum(own.filter((r) => last7.includes(r.date)).map((r) => r.spend)) / last7.length : null;
            const newest = own.map((r) => r.date).sort().at(-1);
            // Ticket #7: a channel with no budget set in the platform (ChatGPT ads with no spend limit) paces on HubSpot's budget alone.
            const hubspotOnly = newest !== undefined && budgetBasis(rows.filter((r) => r.dealId === d.id && r.date === newest)) === "hubspot_only";
            const line = hubspotOnly && spent !== null && newest ? hubspotPacingLine(budget, spent, newest) : null;
            return (
              <Card key={d.id} as="div" className={styles.block}>
                <div className={styles.blockTop}>
                  <h3 className={styles.chName}>
                    <ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />
                    {CHANNEL_LABELS[d.channel!]}
                  </h3>
                  <span className={styles.muted}>{money(budget)} budget</span>
                  {/* A paused channel (Paused deal stage in HubSpot) says so, whatever its data feed is doing (AC-18). */}
                  {state.status === "paused" ? (
                    <LinePill label="Paused" />
                  ) : nothing ? (
                    <Pill status="over">Budget but nothing to pace</Pill>
                  ) : feed.label === "Up to date" ? (
                    <Pending title={SOON.pace}>Pace</Pending>
                  ) : (
                    <Pill status={feed.tone}>{feed.label}</Pill>
                  )}
                  <Pending title={SOON.forecast}>Forecast</Pending>
                  <span className={styles.spacer} />
                  <span className={styles.doThis}>
                    <Pending title={SOON.doThis}>Daily spend to land on budget</Pending>
                    {perDay !== null && <span className={styles.muted}>now ~{money(Math.round(perDay / 5) * 5)}/day</span>}
                  </span>
                </div>
                {nothing && (
                  <p className={styles.muted}>
                    No Windsor account is linked, so this channel&apos;s spend isn&apos;t tracked. <Link href="/clients/accounts">Link one on Ad accounts</Link>.
                  </p>
                )}
                {spent === null ? (
                  nothing ? null : <p className={styles.muted}>
                    {state.status === "paused"
                      ? "Paused in HubSpot: shown here with no alerts until the deal is back to Closed won."
                      : feed.label === "Waiting for data"
                      ? links.some((l) => l.dealId === d.id)
                        ? "Waiting for data: the Windsor account is linked, and spend shows here after the next 6:00 load."
                        : "Waiting for data: spend shows here after the first 6:00 load once the Windsor account is linked."
                      : "No spend has loaded for this channel yet."}
                  </p>
                ) : (
                  <>
                    <ProgressBar value={spent} max={budget || spent} status={feed.outOfDate ? "critical" : "neutral"} label={`${CHANNEL_LABELS[d.channel!]}: ${money(spent)} spent of ${money(budget)}`} />
                    <div className={styles.sumLine}>
                      <strong>{money(spent)}</strong> spent of {money(budget)}
                      {newest && <span className={styles.muted}> · to {day(newest)}</span>}
                      <span className={styles.muted}> · </span>
                      <Pending title={SOON.plan}>Ahead / behind plan</Pending>
                    </div>
                    {line && newest && (
                      <Notice tone="info">
                        <strong>Paced on the HubSpot budget only.</strong> {CHANNEL_LABELS[d.channel!]} has no budget or spend limit set in the platform, so this line compares
                        HubSpot&apos;s {money(budget)} a month with spend: {moneyCents(line.expected)} expected by {day(newest)} ({line.daysElapsed} of {line.daysInMonth} days), {moneyCents(line.spent)} spent.
                        Budget suggestions are not available for this channel.
                      </Notice>
                    )}
                  </>
                )}
                <div className={styles.blockKpis}>
                  <Pending title={SOON.kpis}>KPIs vs target</Pending>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHead}>
          <h2 className={styles.overline}>Spend trend</h2>
        </header>
        <Card as="div" className={styles.trend}>
          <BarChart3 size={22} aria-hidden="true" />
          <Pending title={SOON.trend}>Plan, spend and forecast chart for each channel</Pending>
        </Card>
      </section>
    </>
  );
}
