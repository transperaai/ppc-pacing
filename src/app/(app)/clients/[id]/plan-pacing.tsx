import Link from "next/link";
import type { ReactNode } from "react";
import { LineChart, Pencil } from "lucide-react";
import { Button, CHANNELS, Card, ChannelIcon, KpiChip, LinkTabs, Notice, Pending, Pill, ProgressBar, SplitBar, StatusDot, TrendChart, TrendExtrasKey, TrendLegend } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { LinePill } from "@/components/client-bits";
import { agencyToday, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { formatWhen } from "@/lib/format";
import { ALERT_TYPES, alertTypeName } from "@/lib/alerts";
import { noticeTone, worstTone } from "@/lib/alert-level";
import { addDays, budgetBasis, feedLabel, hubspotPacingLine } from "@/lib/windsor-load";
import { dailySuggestion, forecastReading } from "@/lib/pacing";
import type { BudgetChange, Deps } from "@/server/deps";
import type { ClientPacing } from "@/server/pacing";
import type { KpiChipView } from "@/lib/kpi-view";
import { loadToday } from "@/server/windsor/daily-load";
import styles from "./client.module.css";
import { PlanParts, type PlannerChannel } from "./flight-planner";
import { ownWords } from "@/lib/pacing-view";
import { extraDates, moneyWhole } from "@/lib/flights";

const SEVERITY_ORDER = { critical: 0, high: 1, warn: 2, info: 3 } as const;

/** "$7.6k" / "$940". */
const k = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : `$${Math.round(n).toLocaleString("en-AU")}`);
const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
const moneyCents = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The prototype's Plan & pacing tab: how the month's budget splits between channels, then
 * one block per channel with its pace, forecast, spend against the plan and the daily spend
 * that lands on budget, then the spend trend for the channel picked (ticket #9). Each block
 * ends with its KPI chips vs target (ticket #17).
 */
export async function PlanPacing({ deps, client, deals, linked, pacing, changes, trend, editBudget, kpis = {}, planner = [] }: { deps: Deps; client: Client; deals: ChannelDeal[]; linked: ReadonlySet<string>; pacing: ClientPacing | null; changes: BudgetChange[]; trend?: string; /** Ticket #13: the Edit budget button (null for Viewers). */ editBudget?: ReactNode; kpis?: Record<string, KpiChipView[] | null> ; planner?: PlannerChannel[] }) {
  const today = await loadToday(deps);
  const yesterday = addDays(today, -1);
  const [feeds, rows, alerts, links] = await Promise.all([deps.feeds.list(), deps.metrics.forClient(client.id, `${yesterday.slice(0, 8)}01`), deps.alerts.list({ status: "open", clientId: client.id }), deps.linkedAccounts.list()]);
  const lines = deals.filter((d) => d.clientId === client.id && d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
  const total = client.totalBudget ?? 0;
  const allocated = sum(lines.map((d) => d.monthlyBudget ?? 0));
  const left = Math.round((total - allocated) * 100) / 100;
  const now = deps.now();
  // The trend shows the channel asked for, else the worst paced channel, else the first with figures.
  const trendable = (pacing?.channels ?? []).filter((x) => x.pace.pacing && x.pace.pacing.points.some((pt) => pt.spent !== null));
  const trendDeal = trendable.find((x) => x.deal.id === trend) ?? (pacing?.overall.worst ? trendable.find((x) => x.deal.channel === pacing.overall.worst!.channel) : undefined) ?? trendable[0];

  const critical = alerts.filter((a) => a.severity === "critical").length;
  const names = [...alerts].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]).map((a) => (a.type in ALERT_TYPES ? `${alertTypeName(a.type)}${a.channel ? ` on ${CHANNEL_LABELS[a.channel as keyof typeof CHANNEL_LABELS] ?? a.channel}` : ""}` : a.title));
  const alertSummary = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");

  return (
    <>
      {/* One line for all of the client's open alerts; the alerts themselves live on Activity (Austin's QA, 17 Dec: a stack of banners here was overwhelming). */}
      {alerts.length > 0 && (
        <Notice tone={noticeTone(worstTone(alerts, now))} role="status">
          <strong>
            {alerts.length} open alert{alerts.length === 1 ? "" : "s"}
            {critical > 0 ? `, ${critical} critical` : ""}
          </strong>
          : {alertSummary}.{" "}
          <Link href={`/clients/${client.id}?tab=alerts`}>See them on the Alerts tab</Link>
        </Notice>
      )}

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
              <Pill status="over">{money(-left)} over-allocated</Pill>
            )}
            <span className={styles.spacer} />
            {editBudget ?? <Button size="sm" icon={<Pencil size={14} />} disabled title="Viewers can't change budgets">Edit budget</Button>}
          </div>
          <SplitBar
            label="Budget split by channel"
            total={total || allocated}
            parts={[...lines]
              .sort((a, b) => CHANNELS.indexOf(CHANNEL_ICON[a.channel!]) - CHANNELS.indexOf(CHANNEL_ICON[b.channel!]))
              .map((d) => {
                const share = pct((d.monthlyBudget ?? 0) / (total || allocated || 1));
                return {
                  key: d.id,
                  amount: d.monthlyBudget ?? 0,
                  label: <span className={styles.chName}><ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={16} label={CHANNEL_LABELS[d.channel!]} />{CHANNEL_LABELS[d.channel!]}</span>,
                  note: <><strong>{money(d.monthlyBudget ?? 0)}</strong> · {share}</>,
                  tip: `${CHANNEL_LABELS[d.channel!]}: ${money(d.monthlyBudget ?? 0)} · ${share} of ${money(total || allocated)}`,
                };
              })}
          />
        </Card>
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHead}>
          <h2>Channel pacing</h2>
          <p>Spend so far against each channel&apos;s plan. Select a channel to see its trend below.</p>
        </header>
        <div className={styles.blocks}>
          {lines.map((d) => {
            const own = rows.filter((r) => r.dealId === d.id && r.level === "campaign");
            const feed = feedLabel(feeds.find((f) => f.clientId === client.id && f.channel === d.channel), now);
            const state = lineState(client, d, { today: agencyToday(now), hasLinkedAccount: linked.has(d.id) });
            const nothing = state.nothingToPace;
            const cp = pacing?.channels.find((x) => x.deal.id === d.id)?.pace ?? null;
            const p = cp?.pacing ?? null;
            const spent = own.length ? sum(own.map((r) => r.spend)) : null;
            const budget = d.monthlyBudget ?? 0;
            const newest = own.map((r) => r.date).sort().at(-1);
            // Ticket #7: a channel with no budget set in the platform (ChatGPT ads with no spend limit) paces on HubSpot's budget alone.
            const hubspotOnly = newest !== undefined && budgetBasis(rows.filter((r) => r.dealId === d.id && r.date === newest)) === "hubspot_only";
            const line = hubspotOnly && spent !== null && newest ? hubspotPacingLine(budget, spent, newest) : null;
            const paced = !!p && cp!.kind !== "not_paced";
            const suggestion = paced && p ? dailySuggestion(p) : null;
            const change = changes.filter((c) => c.dealId === d.id).at(-1);
            // Ticket #13: a channel with dated lines says what each line is, rather than one budget change.
            const dated = pacing?.channels.find((x) => x.deal.id === d.id)?.lines?.lines ?? [];
            const selected = trendDeal?.deal.id === d.id;
            // Ticket #16: with an Extra this month the block shows Total plus one bar per part.
            const plan = planner.find((x) => x.dealId === d.id);
            const parts = paced && p && plan && plan.extras.length > 0 ? plan : null;
            return (
              <Card key={d.id} as="div" className={`${styles.block} ${selected ? styles.blockSelected : ""}`}>
                {selected && <span className={styles.showing}><LineChart size={12} aria-hidden="true" />Showing in trend</span>}
                <div className={styles.blockTop}>
                  <h3 className={styles.chName}>
                    <Link href={`/clients/${client.id}?trend=${d.id}#trend`} scroll={false} className={styles.blockLink}>
                      <ChannelIcon channel={CHANNEL_ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />
                      {CHANNEL_LABELS[d.channel!]}
                    </Link>
                  </h3>
                  <span className={styles.muted}>{money(p && paced ? p.budget : budget)} budget{parts ? ` (${money(parts.normalBudget)} normal + Extras)` : ""}</span>
                  {/* A paused channel (Paused deal stage in HubSpot) says so, whatever its data feed is doing (AC-18). */}
                  {state.status === "paused" ? (
                    <LinePill label="Paused" />
                  ) : nothing ? (
                    <Pill status="over">Budget but nothing to pace</Pill>
                  ) : cp ? (
                    <Pill status={cp.tone}>{cp.label}</Pill>
                  ) : (
                    <Pill status={feed.tone}>{feed.label}</Pill>
                  )}
                  {paced && p && <span className={styles.forecast}>Forecast <strong>{k(p.forecast)}</strong></span>}
                  <span className={styles.spacer} />
                  {paced && p && (
                    <span className={styles.doThis}>
                      {suggestion ? <strong>{suggestion.verb} ~{money(suggestion.amount)}/day</strong> : <strong>Month&apos;s plan complete</strong>}
                      <span className={styles.muted}>now ~{money(Math.round(p.perDayNow / 5) * 5)}/day</span>
                    </span>
                  )}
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
                    {parts && p ? (
                      <PlanParts
                        normal={{ amount: parts.normalBudget, planned: p.normalExpected, dates: parts.spread, spent: p.normalSpent }}
                        extras={parts.extras.map((x) => { const e = p.extras.find((y) => y.id === x.id); return { ...x, plannedToDate: e?.plannedToDate ?? 0, own: e?.own }; })}
                        total={{ spent: p.spent, budget: p.budget, expected: p.expected }}
                        status={cp!.tone === "brand" ? "neutral" : cp!.tone === "critical-strong" ? "critical" : cp!.tone}
                      />
                    ) : (
                    <ProgressBar
                      value={p?.spent ?? spent}
                      max={budget || spent}
                      plan={paced && p ? p.expected : undefined}
                      planLabel={paced && p ? `Plan for today ${k(p.expected)}` : undefined}
                      status={feed.outOfDate ? feed.tone : paced && cp ? cp.tone : "neutral"}
                      label={`${CHANNEL_LABELS[d.channel!]}: ${money(p?.spent ?? spent)} spent of ${money(budget)}${paced && p ? `, plan for today ${money(p.expected)}` : ""}`}
                    />
                    )}
                    <div className={styles.sumLine}>
                      <strong>{money(p?.spent ?? spent)}</strong> spent of {money(p && paced ? p.budget : budget)}
                      {newest && <span className={styles.muted}> · to {day(newest)}</span>}
                      {paced && p && (
                        <span className={styles.muted}>
                          {" "}· {p.aheadBy === 0 ? "on plan" : `${money(Math.abs(p.aheadBy))} ${p.aheadBy > 0 ? "ahead of" : "behind"} plan`}
                        </span>
                      )}
                    </div>
                    {dated.length > 1 && (
                      <p className={styles.muted}>
                        Dated budget: {dated.map((l) => `${Number(l.start.slice(8))}–${day(l.end)} ${l.amount % 1 ? moneyCents(l.amount) : money(l.amount)}`).join(" · ")}. Days before today keep their plan.
                      </p>
                    )}
                    {dated.length <= 1 && change && change.monthlyBudget !== null && (
                      <p className={styles.muted}>
                        Budget changed {money(change.previousBudget ?? 0)} → {money(change.monthlyBudget)} from {day(change.effectiveFrom)}.{" "}
                        {p && (() => {
                          const i = p.points.findIndex((x) => x.date === change.effectiveFrom);
                          if (i < 0) return null;
                          const kept = i === 0 ? 0 : (p.points[i - 1].spent ?? p.points[i - 1].plan);
                          return <>{moneyCents(kept)} spent before then is kept; the rest is planned at {moneyCents(Math.round((p.points[i].plan - kept) * 100) / 100)}/day.</>;
                        })()}
                      </p>
                    )}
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
                  {kpis[d.id] ? (
                    <span className={styles.blockChips}>
                      {kpis[d.id]!.map((c) => <KpiChip key={c.kpi} name={c.name} value={c.value} change={c.change} good={c.good} against={c.against} alert={c.alert} title={c.title} />)}
                    </span>
                  ) : (
                    <span className={styles.muted}>No KPIs set</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section className={styles.section} id="trend">
        <header className={styles.sectionHead}>
          <h2 className={styles.overline}>Spend trend</h2>
        </header>
        {trendable.length === 0 || !trendDeal || !trendDeal.pace.pacing ? (
          <p className={styles.muted}>The trend shows once a channel has spend loaded.</p>
        ) : (
          <>
            <LinkTabs
              label="Channel in the trend"
              tabs={trendable.map((x) => ({
                href: `/clients/${client.id}?trend=${x.deal.id}#trend`,
                current: x.deal.id === trendDeal.deal.id,
                label: (
                  <>
                    <ChannelIcon channel={CHANNEL_ICON[x.deal.channel!]} size={16} label={CHANNEL_LABELS[x.deal.channel!]} />
                    {CHANNEL_LABELS[x.deal.channel!]}
                    <StatusDot status={x.pace.tone} />
                  </>
                ),
              }))}
            />
            {(() => {
              const tp = trendDeal.pace.pacing!;
              const r = forecastReading(tp.forecast, tp.budget, pacing!.thresholds[trendDeal.deal.id]);
              const end = day(tp.points.at(-1)!.date);
              const name = CHANNEL_LABELS[trendDeal.deal.channel!];
              const finding =
                r.kind === "over" ? `${name} is heading ${money(r.by)} over budget by ${end}` : r.kind === "under" ? `${name} is heading ${money(r.by)} under budget by ${end}` : `${name} is on track to spend ${Math.round(r.share * 100)}% by ${end}`;
              const off = tp.offPaceSince;
              const tchange = changes.filter((c) => c.dealId === trendDeal.deal.id).at(-1);
              const through = tp.points.filter((x) => x.spent !== null).at(-1)?.date ?? "";
              const extras = (planner.find((x) => x.dealId === trendDeal.deal.id)?.extras ?? []).map((x) => {
                const o = tp.extras.find((e) => e.id === x.id)?.own;
                const pace = o && !o.upcoming && !x.ended ? ownWords(o, x.amount) : undefined;
                const now = o && !o.upcoming && !x.ended ? ` ${pace}: ${moneyWhole(o.spent)} spent of ${moneyWhole(o.expected)} planned so far, forecast ${moneyWhole(o.forecast)}${o.perDayNeeded !== null ? `, needs ~${moneyWhole(o.perDayNeeded)}/day on top of normal` : ""}.` : o?.upcoming && !x.ended ? " Not started yet." : "";
                return {
                  start: x.start,
                  end: x.end,
                  ended: x.ended,
                  name: x.name,
                  points: o?.points,
                  pace,
                  detail: `Extra: ${x.name}, +${moneyWhole(x.amount)}, ${extraDates(x.start, x.end)}${x.campaigns.length ? ` on ${x.campaigns.map((c) => c.name).join(", ")}` : ""}${x.ended ? `, ended with ${moneyCents(x.unspent ?? 0)} unspent` : ""}.${now}${o && !o.exact && !o.upcoming ? " (Estimated: no campaigns linked.)" : ""} ${x.reason}`,
                };
              });
              return (
                <>
                  <div className={styles.trendHead}>
                    <h3 className={styles.finding}>{finding}</h3>
                    <Pill status={trendDeal.pace.tone}>{trendDeal.pace.label}</Pill>
                    <span className={styles.spacer} />
                    <TrendLegend status={trendDeal.pace.tone} extras={extras.length > 0} extraLines={extras.some((x) => x.points?.some((p) => p.spent !== null))} />
                  </div>
                  <TrendChart
                    points={tp.points}
                    budget={tp.budget}
                    today={tp.points.some((x) => x.date === addDays(through, 1)) ? addDays(through, 1) : through}
                    status={trendDeal.pace.tone}
                    label={`${name}: plan, spend and forecast for the month`}
                    extras={extras}
                    markers={[
                      ...(off ? [{ date: off, on: "spent" as const, label: `${tp.status === "over" || tp.status === "critical_over" ? "Went over pace" : "Fell behind"} · ${day(off)}` }] : []),
                      ...(tchange ? [{ date: tchange.effectiveFrom, on: "plan" as const, label: `Budget changed · ${day(tchange.effectiveFrom)}` }] : []),
                    ]}
                  />
                  <TrendExtrasKey extras={extras} />
                </>
              );
            })()}
          </>
        )}
      </section>
    </>
  );
}
