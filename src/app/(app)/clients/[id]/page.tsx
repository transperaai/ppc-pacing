import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Bell, CalendarRange, Check, History, LayoutGrid, Pencil, Settings2, Target } from "lucide-react";
import { Button, Card, Collapsible, DetailList, EmptyState, Notice, PageHeader, PanelTabs, Skeleton, Pending, Pill, StatTile, SubText, Table, TabCount, Tag, tableStyles } from "@/components/ui";
import { ChannelMark, ClientPill, LinePill, money, shortDate } from "@/components/client-bits";
import { can } from "@/lib/auth/permissions";
import { agencyToday, clientView, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, PPC_STATUS_LABELS, REMOVED_REASON_LABELS, SIZE_BAND_LABELS, type ChannelDeal, type Client } from "@/lib/clients";
import { pageUserWith } from "@/server/page-access";
import { pageDeps } from "@/server/supabase-deps";
import styles from "../clients.module.css";
import clientStyles from "./client.module.css";
import { budgetMismatch, RECONCILE_DRIFT } from "@/lib/budget-check";
import { monthToDate } from "./ad-figures";
import { Activity, ClientAlerts } from "./activity";
import { Campaigns } from "./campaigns";
import { PlanPacing } from "./plan-pacing";
import { MuteDialog } from "./mute-dialog";
import { EditBudget, type EditBudgetProps } from "./edit-budget";
import { RetryWrite } from "./retry-write";
import { ConfirmHeld } from "../../budget-changes/confirm-held";
import { heldView } from "@/lib/hubspot-changes";
import { editWorld } from "@/server/budget/edit";
import { FlightPlanner, type PlannerChannel } from "./flight-planner";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { ClientSettings } from "./client-settings";
import { settingsFor } from "@/lib/settings/view";
import { clientThresholds, pacingWorld } from "@/server/pacing";
import { forecastReading, formatVariance, monthOf } from "@/lib/pacing";
import { overallPace, PACE_TONE, paceWords } from "@/lib/pacing-view";
import { editorOf, kpiWorld, type ClientKpis } from "@/server/kpis";
import { chipsOf } from "@/lib/kpi-view";
import { changeWords, formatKpi, KPIS, OVERALL, overallMain } from "@/lib/kpis";
import { KpisTab } from "./kpis-tab";
import { worstTone } from "@/lib/alert-level";
import { hubspotLink } from "@/lib/slack-messages";
import { env } from "@/lib/env";

/** The Main KPI tile: the client's overall main KPI (or its type's), its value, target and change. */
function mainKpiTile(ck: ClientKpis) {
  const m = overallMain(ck.setup);
  if (!m.kpi) return null;
  const r = ck.overall.find((x) => x.kpi === m.kpi);
  const value = r ? r.value : (ck.overallNow[m.kpi] ?? null);
  const c = r ? changeWords(r, "word") : null;
  return {
    label: `Main KPI · ${KPIS[m.kpi].name}`,
    value: formatKpi(m.kpi, value),
    target: r?.target != null ? `Target ${formatKpi(m.kpi, r.target)}` : r ? "vs 4-wk avg" : "No overall target",
    change: c && r && r.state !== "low" ? c : null,
  };
}

/** "$11.9k" / "$940". */
const k = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : `$${Math.round(n).toLocaleString("en-AU")}`);

function Lines({ client, lines, today, linked }: { client: Client; lines: ChannelDeal[]; today: string; linked: Set<string> }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Channel</th>
          <th>HubSpot deal</th>
          <th>Account manager</th>
          <th>Status</th>
          <th className={tableStyles.num}>Budget a month</th>
          <th>Pacing</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((d) => {
          const s = lineState(client, d, { today, hasLinkedAccount: linked.has(d.id) });
          return (
            <tr key={d.id}>
              <td>
                <span className={styles.channel}>
                  {d.channel && <ChannelMark channel={d.channel} />}
                  <strong>{d.channel ? CHANNEL_LABELS[d.channel] : "No channel"}</strong>
                </span>
                {!d.channel && <SubText>Performance Channel is {d.performanceChannel ? `"${d.performanceChannel}"` : "empty"} in HubSpot</SubText>}
              </td>
              <td>
                {d.dealName}
                <SubText>#{d.hubspotDealId}</SubText>
              </td>
              <td>{d.accountManager ?? "—"}</td>
              <td>{PPC_STATUS_LABELS[d.ppcStatus]}</td>
              <td className={tableStyles.num}>{money(d.monthlyBudget)}</td>
              <td>
                <LinePill label={s.label} />
                <SubText>
                  {s.removed && d.removedReason
                    ? REMOVED_REASON_LABELS[d.removedReason]
                    : s.needsSetup
                      ? "Not paced until a channel is set in HubSpot"
                      : s.status === "paused"
                        ? client.ppcStatus === "paused" ? "Client is Paused: shown, no alerts" : "Shown, no alerts"
                        : s.status === "ended"
                          ? "Not paced, history kept"
                          : s.nothingToPace
                            ? "No Windsor account linked, so spend isn't tracked"
                          : s.waitingForData
                            ? s.alerted ? "Paced and alerted once data arrives" : "Paced once data arrives; alerts muted"
                            : s.alerted ? "Paced and alerted" : "Paced, alerts muted"}
                </SubText>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

/** One client (F-01, F-04, F-05): what HubSpot holds for it, how each channel is treated, and its history. */
const TABS = [
  { id: "plan", label: "Plan & pacing", icon: CalendarRange },
  { id: "campaigns", label: "Campaigns", icon: LayoutGrid },
  { id: "kpis", label: "KPIs", icon: Target },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "activity", label: "Activity", icon: History },
  { id: "settings", label: "Settings", icon: Settings2 },
] as const;

/**
 * Laid out as the prototype's client page: breadcrumb and title with its status, pace and open
 * alerts; the AM, band and HubSpot record under it; Mute alerts, Flight planner and Edit budget
 * on the right; the four headline figures; then the five tabs in one card. Figures and tabs a
 * later ticket builds show a dashed placeholder naming it.
 */
export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; ch?: string; trend?: string; alert?: string; scope?: string; only?: string; focus?: string }> }) {
  const user = await pageUserWith("board.view");
  const { id } = await params;
  const sp = await searchParams;
  const { tab: asked, ch, trend, alert: focusRef, scope, only, focus } = sp;
  // Links to one alert sent before alerts had their own tab (Slack, 16-17 Dec) said tab=activity.
  const tab = TABS.find((t) => t.id === (asked === "activity" && focusRef ? "alerts" : asked))?.id ?? "plan";
  const deps = await pageDeps();
  const [client, all, deals, links] = await Promise.all([deps.clients.get(id), deps.clients.list(), deps.deals.list(), deps.linkedAccounts.list()]);
  const linked = new Set(links.map((l) => l.dealId));
  if (!client) notFound();
  const today = agencyToday();
  const v = clientView(client, deals, today, linked);
  const mergedFrom = all.filter((c) => c.mergedInto === client.id);
  const mergedInto = client.mergedInto ? all.find((c) => c.id === client.mergedInto) : null;
  // Speed (17 Dec): everything below needs only the client, so it is asked for at the same time, not one after another.
  // Ticket #9: the pacing engine's figures for this client (the same ones the board shows).
  // Ticket #17: the client's KPI readings (the same ones the board and KPI targets show).
  const worldAndKpis = pacingWorld(deps, { clientId: client.id }).then(async (world) => ({ world, kw: world.clients[0] ? await kpiWorld(deps, { world, clientId: client.id }) : null }));
  const [history, mtd, openAlerts, { world, kw }, t, ew, failedWrites, [heldHere, scheduledEdits, people], stored] = await Promise.all([
    deps.changeLog.list({ clientIds: [client.id, ...mergedFrom.map((c) => c.id)], limit: 100 }),
    monthToDate(deps, client.id),
    deps.alerts.list({ status: ["open", "known"], clientId: client.id }),
    worldAndKpis,
    clientThresholds(deps, client),
    // Ticket #13: Edit budget, the split badge and any HubSpot write that failed.
    v.active ? editWorld(deps, client) : Promise.resolve(null),
    deps.budgetEdits.list({ clientId: client.id, statuses: ["failed"] }),
    // Ticket #14: a big HubSpot change (or one that clashes with a scheduled change) waiting, with Confirm.
    Promise.all([
      deps.budgetEdits.held({ status: "waiting" }).then((hs) => hs.filter((h) => h.clientId === client.id)),
      deps.budgetEdits.list({ clientId: client.id, statuses: ["scheduled"] }),
      deps.users.list(),
    ]),
    // The Settings tab's values (every tab comes with the page).
    deps.settingsStore.list(),
  ]);
  const waiting = v.liveLines.filter((d) => lineState(client, d, { today, hasLinkedAccount: linked.has(d.id) }).waitingForData);
  const pacing = world.clients[0] ?? null;
  const ck = kw?.clients[0] ?? null;
  const editor = ck && kw ? editorOf(ck, kw.rules) : null;
  const mainTile = ck ? mainKpiTile(ck) : null;
  const overall = pacing ? overallPace(pacing.channels.map((x) => x.pace), t) : null;
  const reading = overall ? forecastReading(overall.forecast, overall.budget, t) : null;
  const monthEnd = new Date(`${monthOf(world.today).end}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

  const canEdit = can(user.role, "budgets.write");
  const contacts = people.filter((u) => u.active && u.isEscalationContact).map((u) => u.name ?? u.email);
  const heldViews = heldHere.map((h) => heldView(h, client, deals, scheduledEdits));
  // Ticket #15: the client total against its active channels (F-08), and what last night's reconcile found (F-09).
  const mismatch = v.active ? budgetMismatch(client, deals) : null;
  const drift = openAlerts.filter((a) => a.type === RECONCILE_DRIFT);
  const hubspot = hubspotLink(env.hubspotPortalId(), { companyId: client.hubspotCompanyId ?? null });
  const attention = failedWrites.length > 0 || mismatch !== null || drift.length > 0 || heldViews.length > 0;
  const editProps: Omit<EditBudgetProps, "place"> | null =
    ew && ew.ctx.deals.length
      ? {
          clientId: client.id,
          clientName: client.name,
          monthLabel: ew.monthLabel,
          ctx: ew.ctx,
          writeBackOff: ew.writeBackOff,
          deals: ew.deals.map((d) => {
            const h = ew.held.find((x) => x.dealId === d.id);
            return { id: d.id, label: d.label, channel: CHANNEL_ICON[d.channel!], held: h ? { oldValue: h.oldValue, newValue: h.newValue } : null };
          }),
        }
      : null;
  // Ticket #16: the Flight planner's channels, this month's Extras on each, and what the engine made of them.
  const month = monthOf(world.today);
  // A flight is tied to the campaigns that run it (Austin, 17 Dec): each channel's campaigns this month, with their spend by day for the preview.
  // Only this client's channels' campaigns (speed, 17 Dec); the same request pacingWorld made, so it is shared.
  const campaignRows = await deps.metrics.campaignSpend(month.start, deals.filter((d) => d.clientId === client.id).map((d) => d.id));
  const campaignsOf = (dealId: string) => {
    const byId = new Map<string, { id: string; name: string; spend: Record<string, number> }>();
    for (const r of campaignRows) {
      if (r.dealId !== dealId || r.date >= world.today) continue;
      const c = byId.get(r.campaignId) ?? { id: r.campaignId, name: r.campaignName, spend: {} };
      c.spend[r.date] = Math.round(((c.spend[r.date] ?? 0) + r.spend) * 100) / 100;
      byId.set(r.campaignId, c);
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  };
  const planner: PlannerChannel[] = (pacing?.channels ?? []).map(({ deal, pace }) => ({
    dealId: deal.id,
    label: CHANNEL_LABELS[deal.channel!],
    icon: CHANNEL_ICON[deal.channel!],
    normalBudget: pace.pacing?.normalBudget ?? deal.monthlyBudget ?? 0,
    spread: world.changes.some((c) => c.dealId === deal.id && c.effectiveFrom > month.start) ? "changed mid-month" : "spread evenly all month",
    extras: world.extras
      .filter((x) => x.dealId === deal.id)
      .map((x) => {
        const e = pace.pacing?.extras.find((p) => p.id === x.id);
        const ended = !!x.endedAt || !!e?.ended;
        return { id: x.id, name: x.name, amount: x.amount, start: x.start, end: x.end, reason: x.reason, campaigns: x.campaigns, ended, spent: x.endedSpent ?? e?.spent ?? null, unspent: x.endedUnspent ?? e?.unspent ?? null };
      }),
    input: pace.input ?? null,
    campaigns: campaignsOf(deal.id),
  }));
  const plannerFirst = pacing?.channels.find((x) => x.deal.id === trend)?.deal.id ?? (pacing?.overall.worst ? pacing.channels.find((x) => x.deal.channel === pacing.overall.worst!.channel)?.deal.id : undefined);

  const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <>
      <PageHeader
        eyebrow={<><Link href="/">Pacing board</Link> / {client.name}</>}
        title={
          <span className={styles.headerPills}>
            {client.name} <ClientPill view={v} />
            {v.active && pacing && pacing.overall.worst && <Pill status={pacing.overall.tone}>{pacing.overall.label}</Pill>}
            {openAlerts.length > 0 && (
              <Link href={`/clients/${client.id}?tab=alerts`} className={styles.alertLink}>
                <Pill status={worstTone(openAlerts, deps.now())}>{openAlerts.length} open alert{openAlerts.length === 1 ? "" : "s"}</Pill>
              </Link>
            )}
          </span>
        }
        description={
          <span className={styles.headerPills}>
            {`${client.accountManager ?? "No AM in HubSpot"} · ${client.sizeBand ? `${SIZE_BAND_LABELS[client.sizeBand]} band` : "No size band"} · HubSpot #${client.hubspotCompanyId ?? "—"}`}
            {ew && (
              <Tag title={ew.ctx.splitLocked ? "Locked: any change to a channel's budget needs the client's approval tick." : "Flexible: money can move between channels as long as the total stays the same."}>
                {ew.ctx.splitLocked ? "Locked split" : "Flexible split"}
              </Tag>
            )}
          </span>
        }
        actions={
          v.active ? (
            <>
              {can(user.role, "clients.write") && <MuteDialog clientId={client.id} name={client.name} current={client.muteUntil ?? null} today={today} />}
              <FlightPlanner clientName={client.name} channels={planner} initialDealId={plannerFirst ?? undefined} today={world.today} monthStart={month.start} monthEnd={month.end} canEdit={can(user.role, "flights.write")} />
              {canEdit && editProps ? <EditBudget {...editProps} place="header" /> : <Button variant="primary" icon={<Pencil size={16} />} disabled title={canEdit ? "No channels to budget yet" : "Viewers can't change budgets"}>Edit budget</Button>}
            </>
          ) : undefined
        }
      />
      <div className={styles.stack}>
        {attention && (
          <Card title="Things need attention">
            <ul className={clientStyles.attention}>
              {heldViews.map((h) => (
                <li key={`held-${h.id}`} className={clientStyles.attentionItem}>
                  <div>
                    <strong>{h.conflict ? "HubSpot change conflicts with a scheduled change" : "Big HubSpot change waiting"}</strong>
                    <p className={clientStyles.attentionDetail}>
                      HubSpot changed {h.label === "Monthly budget" ? "the monthly budget" : h.label} {money(h.oldValue)} → {money(h.newValue)} ({h.words}){h.changedBy ? `, by ${h.changedBy}` : ""}.{" "}
                      {h.conflict ? `${h.conflict.by} has ${h.label} at ${money(h.conflict.amount)} scheduled for ${shortDay(h.conflict.day)}: pick which one stands.` : `Pacing stays on ${money(h.oldValue)} until it's confirmed or the old value kept.`}
                    </p>
                    <span className={clientStyles.tags}>
                      <Pill status={h.escalatedAt ? "critical" : "over"}>{h.escalatedAt ? `Escalated${h.reminders ? `, reminded ${h.reminders}×` : ""}` : "Waiting"}</Pill>
                    </span>
                  </div>
                  <span className={clientStyles.attentionActions}>
                    <ConfirmHeld held={h} icon={h.channel ? CHANNEL_ICON[h.channel] : null} writeBackOff={ew?.writeBackOff ?? true} contacts={contacts} canEdit={canEdit} size="md" />
                  </span>
                </li>
              ))}
              {mismatch && (
                <li className={`${clientStyles.attentionItem} ${clientStyles.attentionStrong}`}>
                  <div>
                    <strong>Client total and channels don&apos;t add up</strong>
                    <p className={clientStyles.attentionDetail}>
                      Client Total Budget {money(mismatch.total)} vs channels {money(mismatch.channels)}: {money(Math.abs(mismatch.gap))} {mismatch.gap > 0 ? "not given to any channel" : "more than the total"}. Pacing uses the channel budgets. Fix either side, in HubSpot or with Edit budget.
                    </p>
                    <span className={clientStyles.tags}>
                      <Pill status="critical-strong">Budget mismatch</Pill>
                    </span>
                  </div>
                </li>
              )}
              {drift.map((a) => (
                <li key={a.ref} className={clientStyles.attentionItem}>
                  <div>
                    <strong>{a.title}</strong>
                    <p className={clientStyles.attentionDetail}>{a.detail}</p>
                  </div>
                </li>
              ))}
              {failedWrites.map((e) => (
                <li key={e.id} className={clientStyles.attentionItem}>
                  <div>
                    <strong>HubSpot didn&apos;t save the last budget change</strong>
                    <p className={clientStyles.attentionDetail}>
                      {[...(e.totalAfter !== null ? [`Monthly budget ${money(e.totalBefore)} → ${money(e.totalAfter)}`] : []), ...e.channels.map((c) => `${c.label} ${money(c.before)} → ${money(c.after)}`)].join(", ")}, by {e.actorName}. {e.error} Pacing uses the app&apos;s last confirmed amount meanwhile.
                    </p>
                  </div>
                  {canEdit && <span className={clientStyles.attentionActions}><RetryWrite editId={e.id} /></span>}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {!v.active && (
          <Notice tone="info">
            {client.removedReason
              ? `${REMOVED_REASON_LABELS[client.removedReason]}${mergedInto ? ` (${mergedInto.name})` : ""}. `
              : client.ppcStatus === "ended"
                ? "Every deal is lost, cancelled or complete in HubSpot. "
                : "Every channel is Ended in HubSpot. "}
            Not paced and no alerts. Everything below is kept; move a deal back to Closed won in HubSpot and it returns as it was.
          </Notice>
        )}
        {v.muted && client.muteUntil && <Notice tone="info">Alerts are muted until {shortDate(client.muteUntil)} (set in the app). Pacing carries on.</Notice>}

        <div className={styles.summaryTiles}>
          <StatTile
            label="Spent / budget"
            value={<>{mtd.spent !== null ? money(Math.round(mtd.spent)) : "—"} <span className={styles.of}>/ {money(mismatch ? mismatch.channels : client.totalBudget)}</span></>}
            note={mismatch ? `Channel budgets; client total is ${money(mismatch.total)}` : mtd.to ? `Month to date, to ${shortDay(mtd.to)}` : "Waiting for data"}
          />
          <StatTile
            label="Overall pace"
            value={overall ? <Pill status={PACE_TONE[overall.status]}>{overall.status === "on_track" ? `On track ${formatVariance(overall.variance)}` : paceWords(overall)}</Pill> : "—"}
            note={overall ? `Expected by today ${money(Math.round(overall.expected))}` : "Waiting for data"}
          />
          <StatTile
            label="Month-end forecast"
            value={overall ? <>{k(overall.forecast)} <span className={styles.of}>of {money(overall.budget)}</span></> : "—"}
            note={
              overall && reading
                ? reading.kind === "over"
                  ? `Heading ${money(Math.round(reading.by))} over by ${monthEnd}`
                  : reading.kind === "under"
                    ? `Heading ${money(Math.round(reading.by))} under by ${monthEnd}`
                    : `On track to spend ${Math.round(reading.share * 100)}% by ${monthEnd}`
                : `of ${money(client.totalBudget)}`
            }
          />
          <StatTile
            label={mainTile?.label ?? "Main KPI"}
            value={mainTile?.value ?? "—"}
            note={mainTile ? <>{mainTile.target}{mainTile.change && <> · <span className={mainTile.change.good ? styles.good : styles.bad}>{mainTile.change.text}</span></>}</> : v.active ? "No KPIs set" : "Not active"}
          />
        </div>

        <Card padded={false} className={styles.tabCard}>
        {/* Client page (17 Dec): every tab comes with the page, so switching is instant in the browser.
            Campaigns, the one tab with its own reads, streams in behind the rest. */}
        <PanelTabs
          label="Client sections"
          initial={tab}
          initialSearch={new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString()}
          panelClassName={styles.tabBody}
          tabs={TABS.map((t) => {
            const Icon = t.icon;
            return {
              id: t.id,
              href: t.id === "plan" ? `/clients/${client.id}` : `/clients/${client.id}?tab=${t.id}`,
              label: <><Icon size={16} aria-hidden="true" />{t.label}{t.id === "alerts" && openAlerts.length > 0 && <TabCount tone="warn">{openAlerts.length}</TabCount>}</>,
            };
          })}
          panels={{
            campaigns: v.active ? (
              <Suspense fallback={<Skeleton height={240} />}>
                <Campaigns deps={deps} client={client} deals={v.liveLines} channel={ch} pacing={pacing} focus={focus} />
              </Suspense>
            ) : <Notice tone="neutral">Not active, so no figures load.</Notice>,
            kpis: ck && editor && kw ? <KpisTab now={deps.now()} ck={ck} rules={kw.rules} editor={editor} canEdit={can(user.role, "kpiTargets.write")} scope={scope} /> : <Notice tone="neutral">Not active, so no KPIs are checked.</Notice>,
            alerts: <ClientAlerts name={client.name} alerts={openAlerts} now={deps.now()} canEdit={can(user.role, "alerts.write")} focusRef={focusRef} />,
            settings: <ClientSettings client={client} stored={settingsFor(stored, client.id)} role={user.role} only={only === "1"} />,
            activity: <Activity name={client.name} history={history} today={today} />,
            plan: <>
        {v.active && <PlanPacing deps={deps} client={client} deals={v.liveLines} linked={linked} pacing={pacing} changes={world.changes} trend={trend} planner={planner} editBudget={canEdit && editProps ? <EditBudget {...editProps} place="split" /> : null} kpis={ck ? Object.fromEntries(ck.channels.map((c) => [c.dealId, c.readings.length ? chipsOf(c.readings, ck.alerts.filter((a) => a.channel === c.channel).map((a) => a.type)) : null])) : {}} />}

        <Collapsible title="From HubSpot" count={v.liveLines.length} description="Each channel deal as HubSpot holds it, how the app treats it, and the company record.">
        <div className={`${styles.grid} ${styles.inCollapsible}`}>
          <Card title="Channels" description="One line per Performance Pipeline deal in HubSpot." padded={false}>
            {v.liveLines.length ? (
              <Lines client={client} lines={v.liveLines} today={today} linked={linked} />
            ) : (
              <EmptyState title="No live channels">Ended and removed channels are in Not active below.</EmptyState>
            )}
          </Card>
          <div className={styles.stack}>
            <Card title="From HubSpot">
              <DetailList
                items={[
                  {
                    label: "Company",
                    value: hubspot ? (
                      <>
                        #{client.hubspotCompanyId} ·{" "}
                        <a href={hubspot.url} target="_blank" rel="noreferrer">
                          {hubspot.text}
                        </a>
                      </>
                    ) : (
                      `#${client.hubspotCompanyId ?? "—"}`
                    ),
                  },
                  { label: "Status (from deal stages)", value: PPC_STATUS_LABELS[client.ppcStatus ?? "active"] },
                  { label: "Account manager", value: client.accountManager ?? "None" },
                  { label: "Client Total Budget", value: `${money(client.totalBudget)} a month` },
                  { label: "Size band", value: client.sizeBand ? SIZE_BAND_LABELS[client.sizeBand] : "Not set" },
                  { label: "Mute alerts", value: v.muted && client.muteUntil ? `Until ${shortDate(client.muteUntil)}` : "Off" },
                  ...(mergedFrom.length ? [{ label: "Merged in", value: mergedFrom.map((c) => c.name).join(", ") }] : []),
                ]}
              />
            </Card>
            {v.active && waiting.length > 0 && (
              <Card title="Waiting for data" description="Pacing starts once each channel's ad account is linked and the next daily load brings in its spend.">
                <ol className={styles.steps}>
                  <li>
                    <span className={`${styles.stepDot} ${styles.stepDone}`}><Check size={12} /></span>
                    <span>Client and {v.liveLines.length} channel deal{v.liveLines.length === 1 ? "" : "s"} in from HubSpot</span>
                  </li>
                  <li>
                    <span className={styles.stepDot}>2</span>
                    <span><Link href="/clients/accounts">Link the Windsor ad accounts</Link><SubText>{waiting.map((d) => CHANNEL_LABELS[d.channel!]).join(", ")}, on Clients &amp; accounts → Ad accounts</SubText></span>
                  </li>
                  <li>
                    <span className={styles.stepDot}>3</span>
                    <span>First daily load at 6:00 am</span>
                  </li>
                </ol>
              </Card>
            )}
          </div>
        </div>
        </Collapsible>

        {v.endedLines.length > 0 && v.active && (
          <Collapsible title="Not active" count={v.endedLines.length} description="Ended or removed in HubSpot. Not paced, history kept.">
            <Lines client={client} lines={v.endedLines} today={today} linked={linked} />
          </Collapsible>
        )}
        {!v.active && v.endedLines.length > 0 && (
          <Card title="Channels (not active)" padded={false}>
            <Lines client={client} lines={v.endedLines} today={today} linked={linked} />
          </Card>
        )}

            </>,
          }}
        />
        </Card>
      </div>
    </>
  );
}
