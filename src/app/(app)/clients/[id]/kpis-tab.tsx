import { Info, LayoutGrid, Target } from "lucide-react";
import { alertLevel } from "@/lib/alert-level";
import { ChannelIcon, EmptyState, KpiCard, KpiCardGrid, LinkTabs, Pill, StatusDot, Tooltip, buttonClass, type Status } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { KpiEditButton } from "@/components/kpi-editor";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import type { KpiEditorClient } from "@/lib/kpi-view";
import { changeWords, formatKpi, KPIS, KPI_KEYS, OVERALL, ruleWords, TEMPLATES, type KpiReading, type KpiRules, type KpiScope } from "@/lib/kpis";
import type { ClientKpis } from "@/server/kpis";
import Link from "next/link";
import styles from "./client.module.css";

const RANK: Record<KpiReading["state"], number> = { breach: 0, watch: 1, ok: 2, low: 3, nodata: 4 };
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }) : null);
const lc = (t: string) => (/^[0-9]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

/** How a scope's KPIs stand, for the tab dot and the heading. */
function standing(rs: readonly KpiReading[], alerting: number, overall = false, escalated = 0): { status: Status; text: string } {
  if (!rs.length) return { status: "neutral", text: "Pacing only, no KPIs" };
  const b = Math.max(alerting, rs.filter((r) => r.state === "breach").length);
  const w = rs.filter((r) => r.state === "watch").length;
  if (b && overall) return { status: "over", text: `${b} KPI${b === 1 ? "" : "s"} off target` };
  // KPI alerts are warnings (amber); red once one has escalated (alert colours, 17 Dec).
  if (b) return { status: escalated ? "critical" : "over", text: `${b} KPI${b === 1 ? "" : "s"} on alert${escalated ? `, ${escalated} escalated` : ""}` };
  if (w) return { status: "over", text: `${w} KPI${w === 1 ? "" : "s"} being watched` };
  return { status: "on-track", text: "All KPIs within threshold" };
}

function Pills({ r, rules, alerting, escalated, overall }: { r: KpiReading; rules: KpiRules; alerting: boolean; escalated?: boolean; overall?: boolean }) {
  const c = changeWords(r, "word");
  // Overall KPIs never alert: past the threshold they read "Off target".
  const st = alerting ? "breach" : overall && (r.state === "breach" || r.state === "watch") ? "off" : r.state;
  return (
    <>
      {c && st !== "low" && <Pill status={st === "breach" || st === "watch" || st === "off" ? "over" : c.good ? "on-track" : "neutral"}>{c.text}</Pill>}
      {st === "off" ? (
        <Pill status="over">Off target</Pill>
      ) : st === "breach" ? (
        <Pill status={escalated ? "critical" : "over"}>{escalated ? "Escalated" : `On alert ${rules.daysInRow} days`}</Pill>
      ) : st === "watch" ? (
        <Pill status="over">Watching 1 of {rules.daysInRow} days</Pill>
      ) : st === "low" ? (
        <Pill status="neutral">Low volume</Pill>
      ) : st === "nodata" ? (
        <Pill status="neutral">No figures yet</Pill>
      ) : (
        <Pill status="on-track">Within threshold</Pill>
      )}
    </>
  );
}

function Card({ r, rules, main, alerting, escalated, overall }: { r: KpiReading; rules: KpiRules; main: boolean; alerting: boolean; escalated?: boolean; overall?: boolean }) {
  const noTarget = r.target === null;
  const low =
    r.state === "low"
      ? KPIS[r.kpi].volume === "conv"
        ? `Not enough volume yet: ${formatKpi("conv", r.volume)} of ${r.minVolume} conversions`
        : `Not enough volume yet: ${Math.round(r.volume).toLocaleString("en-AU")} of ${r.minVolume.toLocaleString("en-AU")} impressions`
      : null;
  return (
    <KpiCard
      name={KPIS[r.kpi].name}
      main={main}
      value={formatKpi(r.kpi, r.value)}
      state={alerting ? (escalated ? "escalated" : "breach") : r.state === "watch" && !overall ? "watch" : null}
      lines={[noTarget ? `vs 4-wk avg ${formatKpi(r.kpi, r.baseline)}` : `Target ${formatKpi(r.kpi, r.target)}`]}
      muted={[
        noTarget ? "No target set" : `4-wk avg ${formatKpi(r.kpi, r.baseline)}`,
        ...(!noTarget && r.shownAgainst === "baseline" ? ["Change shown vs 4-wk avg"] : []),
        KPIS[r.kpi].worse === "higher" ? "Lower is better" : "Higher is better",
        ...(low ? [low] : []),
      ]}
      pills={<Pills r={r} rules={rules} alerting={alerting} escalated={escalated} overall={overall} />}
    />
  );
}

/**
 * The client page's KPIs tab (F-17, F-18), laid out as the prototype's: Overall and each
 * channel along the top with a status dot and Edit targets on the right, then the chosen
 * scope's KPIs as cards (main first, then those on alert), and the rule under them. Overall
 * KPIs show how the money works across channels and don't raise alerts.
 */
export function KpisTab({ ck, rules, editor, canEdit, scope: asked, now }: { ck: ClientKpis; rules: KpiRules; editor: KpiEditorClient; canEdit: boolean; scope?: string; now: Date }) {
  const id = ck.client.id;
  const channels = ck.channels.map((c) => c.channel);
  const scope: KpiScope = asked && (channels as string[]).includes(asked) ? (asked as Channel) : OVERALL;
  const hasAny = ck.overall.length > 0 || ck.channels.some((c) => c.readings.length > 0);
  const alertsOn = (ch: Channel) => ck.alerts.filter((a) => a.channel === ch).map((a) => a.type.slice(4));
  const escalatedOn = (ch: Channel) => ck.alerts.filter((a) => a.channel === ch && alertLevel(a, now).level === "critical").map((a) => a.type.slice(4));

  if (!hasAny) {
    const t = ck.setup.clientType ? TEMPLATES[ck.setup.clientType] : null;
    return (
      <EmptyState icon={<Target size={22} />} title="No KPI targets yet" action={<span className={styles.kpiActions}><KpiEditButton client={editor} canEdit={canEdit} label="Set targets" primary startOn={editor.firstMissing ?? OVERALL} /><Link href="/kpi-targets" className={buttonClass("ghost", "sm")}>See all clients&apos; KPI targets</Link></span>}>
        {t && t.main ? `${ck.client.name} is a ${t.name} client, so its main KPI defaults to ${KPIS[t.main].name}. ` : ""}
        Set targets for the client overall and for each channel to see which KPIs are on target. Until then, only pacing alerts apply.
      </EmptyState>
    );
  }

  const ov = standing(ck.overall.filter((r) => r.target !== null), 0, true);
  const overallStanding = ck.overall.some((r) => r.target !== null) ? ov : { status: "neutral" as Status, text: "No overall targets" };
  const tabs = [
    { href: `/clients/${id}?tab=kpis`, label: <><LayoutGrid size={16} aria-hidden="true" />Overall<span title={overallStanding.text} aria-label={overallStanding.text}><StatusDot status={overallStanding.status} /></span></>, current: scope === OVERALL },
    ...ck.channels.map((c) => {
      const s = standing(c.readings, alertsOn(c.channel).length, false, escalatedOn(c.channel).length);
      return {
        href: `/clients/${id}?tab=kpis&scope=${c.channel}`,
        label: <><ChannelIcon channel={CHANNEL_ICON[c.channel]} size={18} label={CHANNEL_LABELS[c.channel]} />{CHANNEL_LABELS[c.channel]}<span title={s.text} aria-label={s.text}><StatusDot status={s.status} /></span></>,
        current: scope === c.channel,
      };
    }),
  ];

  return (
    <div className={styles.kpis}>
      <div className={styles.kpiBar}>
        <LinkTabs label="KPI scope" tabs={tabs} />
        <KpiEditButton client={editor} canEdit={canEdit} startOn={scope} />
      </div>
      {scope === OVERALL ? <Overall ck={ck} rules={rules} text={overallStanding.text} /> : <ChannelScope ck={ck} channel={scope} alerting={alertsOn(scope)} escalated={escalatedOn(scope)} />}
    </div>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className={styles.kpiNote}>
      <Info size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function Overall({ ck, rules, text }: { ck: ClientKpis; rules: KpiRules; text: string }) {
  const main = ck.setup.scopes[OVERALL]?.main ?? null;
  const rs = [...ck.overall].sort((a, b) => (a.kpi === main ? -1 : b.kpi === main ? 1 : RANK[a.state] - RANK[b.state] || KPI_KEYS.indexOf(a.kpi) - KPI_KEYS.indexOf(b.kpi)));
  const to = day(ck.channels.map((c) => c.dataTo).filter(Boolean).sort().at(-1) ?? null);
  return (
    <section className={styles.kpiScope}>
      <header>
        <h2 className={styles.kpiHead}>
          Overall: {lc(text)}{" "}
          <Tooltip content="All channels added together, as reported by each platform. Conversions add up each platform's own reported conversions, so a conversion credited by two platforms can count twice.">
            <button type="button" className={styles.kpiHelp} aria-label="How overall KPIs are worked out">?</button>
          </Tooltip>
        </h2>
        <p className={styles.kpiSub}>Is the money working across all channels? Last {rules.windowDays} days{to ? ` to ${to}` : ""}, compared with the client&apos;s overall targets.</p>
      </header>
      {rs.length ? (
        <KpiCardGrid>{rs.map((r) => <Card key={r.kpi} r={r} rules={rules} main={r.kpi === main} alerting={false} overall />)}</KpiCardGrid>
      ) : null}
      {!rs.length && <Note>No overall KPIs set, so only each channel&apos;s own KPIs are checked. Pick a channel above to see them.</Note>}
      <Note>{ruleWords(rules, true)}</Note>
    </section>
  );
}

function ChannelScope({ ck, channel, alerting, escalated }: { ck: ClientKpis; channel: Channel; alerting: string[]; escalated: string[] }) {
  const ch = ck.channels.find((c) => c.channel === channel)!;
  const name = CHANNEL_LABELS[channel];
  const s = standing(ch.readings, alerting.length, false, escalated.length);
  const to = day(ch.dataTo);
  if (!ch.readings.length)
    return (
      <section className={styles.kpiScope}>
        <header>
          <h2 className={styles.kpiHead}>{name}: pacing only</h2>
          <p className={styles.kpiSub}>Only pacing alerts apply to this channel.</p>
        </header>
        <Note>{`No KPIs tracked on ${name}, so it's pacing only. Use Edit targets to add some.`}</Note>
      </section>
    );
  const rs = [...ch.readings].sort((a, b) => (a.kpi === ch.main ? -1 : b.kpi === ch.main ? 1 : RANK[a.state] - RANK[b.state] || KPI_KEYS.indexOf(a.kpi) - KPI_KEYS.indexOf(b.kpi)));
  const anyTarget = ch.readings.some((r) => r.target !== null);
  return (
    <section className={styles.kpiScope}>
      <header>
        <h2 className={styles.kpiHead}>{name}: {lc(s.text)}</h2>
        <p className={styles.kpiSub}>
          Last {ch.rules.windowDays} days{to ? ` to ${to}` : ""} on {name}, {anyTarget ? "compared with its targets, or its 4-week average where there is no target" : "compared with each KPI's own 4-week average, as no targets are set"}.
          {ch.quiet ? " Paused or muted: KPIs show, but raise no alerts." : ""}
          {ch.stale ? " Figures are out of date, so alerts wait for fresh data." : ""}
        </p>
      </header>
      <KpiCardGrid>{rs.map((r) => <Card key={r.kpi} r={r} rules={ch.rules} main={r.kpi === ch.main} alerting={alerting.includes(r.kpi)} escalated={escalated.includes(r.kpi)} />)}</KpiCardGrid>
      <Note>{`${ruleWords(ch.rules)} Figures are as reported by ${name}.`}</Note>
    </section>
  );
}
