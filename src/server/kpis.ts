import { agencyToday, isMuted, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import {
  DEFAULT_RULES,
  OVERALL,
  addFigures,
  alertDetail,
  emptySetup,
  figuresFor,
  formatKpi,
  historyDays,
  isKpiAlertType,
  kpiAlertType,
  kpiOfAlertType,
  kpisOn,
  KPIS,
  KPI_KEYS,
  kpiApplies,
  mainOf,
  readKpi,
  readScope,
  ruleWords,
  setupProgress,
  type ClientKpiSetup,
  type DayFigures,
  type KpiKey,
  type KpiReading,
  type KpiRules,
  type KpiScope,
} from "@/lib/kpis";
import type { KpiEditorClient } from "@/lib/kpi-view";
import { resolveSetting, type StoredSetting } from "@/lib/settings/resolve";
import { addDays, feedLabel } from "@/lib/windsor-load";
import type { Alert, Deps } from "./deps";
import { pacingWorld, type PacingWorld } from "./pacing";
import { routerClose } from "./windsor/no-data-alert";

// Ticket #17: KPI readings for every live client channel, worked out from the stored
// campaign figures and each client's KPI setup. The board, the client page, KPI targets and
// the KPI alerts all read them from here, so they always agree.

export type ChannelKpis = {
  channel: Channel;
  dealId: string;
  rules: KpiRules;
  /** One reading per KPI switched on. Empty: pacing only. */
  readings: KpiReading[];
  /** The latest window's value of every KPI that applies here, on or not (the pop-up's "Now"). */
  now: Partial<Record<KpiKey, number | null>>;
  main: KpiKey | null;
  /** The newest day with figures. */
  dataTo: string | null;
  /** Figures out of date: KPIs aren't judged (their alerts stay as they are). */
  stale: boolean;
  /** Paused in HubSpot or alerts muted: KPIs show, but raise nothing. */
  quiet: boolean;
};

export type ClientKpis = {
  client: Client;
  setup: ClientKpiSetup;
  channels: ChannelKpis[];
  /** Overall (all channels) readings: shown on the client page, never alerted. */
  overall: KpiReading[];
  overallNow: Partial<Record<KpiKey, number | null>>;
  /** The client's open and known KPI alerts. */
  alerts: Alert[];
};

export type KpiWorld = { clients: ClientKpis[]; dataTo: string | null; rules: KpiRules };

/** The rule's settings for a client channel (Settings → KPI alerts, most specific wins), or the normal ones. */
export function rulesFor(stored: readonly StoredSetting[], subject?: { clientId: string; sizeBand: Client["sizeBand"]; channel: Channel }): KpiRules {
  const n = (key: string) => resolveSetting(key, stored, subject).value as number;
  return {
    threshold: n("kpi.threshold"),
    daysInRow: n("kpi.daysInRow"),
    windowDays: n("kpi.windowDays"),
    baselineWeeks: n("kpi.baselineWeeks"),
    minConversions: n("kpi.minConversions"),
    minImpressions: n("kpi.minImpressions"),
  };
}

/** Every live client's KPI readings. Pass the pacing world when the caller already has it. */
export async function kpiWorld(deps: Deps, o: { world?: PacingWorld; clientId?: string } = {}): Promise<KpiWorld> {
  const world = o.world ?? (await pacingWorld(deps, o.clientId ? { clientId: o.clientId } : undefined));
  const stored = await deps.settingsStore.list();
  const normal = rulesFor(stored);
  const clients = world.clients.filter((c) => !o.clientId || c.client.id === o.clientId);
  // Enough days for the longest rule in use (custom rules can look further back).
  const perChannel = new Map<string, KpiRules>();
  for (const { client, channels } of clients)
    for (const { deal } of channels) perChannel.set(deal.id, rulesFor(stored, { clientId: client.id, sizeBand: client.sizeBand, channel: deal.channel! }));
  const longest = Math.max(historyDays(normal), ...[...perChannel.values()].map(historyDays));
  const [setups, figures, alerts] = await Promise.all([
    deps.kpis.list(),
    deps.metrics.kpiFigures(addDays(world.today, -(longest + 2)), o.clientId),
    deps.alerts.list({ status: ["open", "known"], ...(o.clientId ? { clientId: o.clientId } : {}) }),
  ]);
  const now = deps.now();
  const agency = agencyToday(now);
  const out: ClientKpis[] = [];
  for (const { client, channels } of clients) {
    const setup = setups.find((s) => s.clientId === client.id) ?? emptySetup(client.id);
    const figs: Map<string, DayFigures>[] = [];
    const chs: ChannelKpis[] = channels.map(({ deal }) => {
      const channel = deal.channel!;
      const feed = world.feeds.find((f) => f.clientId === client.id && f.channel === channel);
      const fig = figuresFor(figures, client.id, channel);
      figs.push(fig);
      const dataTo = feed?.lastGoodDate ?? null;
      const rules = perChannel.get(deal.id) ?? normal;
      const st = lineState(client, deal, { today: agency });
      return {
        channel,
        dealId: deal.id,
        rules,
        readings: readScope(setup, channel, fig, dataTo, rules),
        now: nowValues(channel, fig, dataTo, rules),
        main: mainOf(setup, channel),
        dataTo,
        stale: !feed || feedLabel(feed, now).outOfDate,
        quiet: st.status === "paused" || isMuted(client, agency),
      };
    });
    const overallFig = addFigures(...figs);
    out.push({
      client,
      setup,
      channels: chs,
      overall: readScope(setup, OVERALL, overallFig, world.dataTo, normal),
      overallNow: nowValues(OVERALL, overallFig, world.dataTo, normal),
      alerts: alerts.filter((a) => a.clientId === client.id && isKpiAlertType(a.type)),
    });
  }
  return { clients: out, dataTo: world.dataTo, rules: normal };
}

function nowValues(scope: KpiScope, fig: ReadonlyMap<string, DayFigures>, dataTo: string | null, rules: KpiRules) {
  const out: Partial<Record<KpiKey, number | null>> = {};
  for (const k of KPI_KEYS) if (kpiApplies(k, scope)) out[k] = readKpi(k, null, fig, dataTo, rules).value;
  return out;
}

/** "Cleared on the load to 14 Dec: CPA $78.20 is back within 20% of target $80.00." */
function clearedReason(r: KpiReading | undefined, rules: KpiRules, dataTo: string | null, label: string): string {
  const when = dataTo ? `on the load to ${new Date(`${dataTo}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" })}` : "on the latest load";
  if (!r) return `Closed: no longer watched on ${label}.`;
  if (r.state === "low") return `Cleared ${when}: not enough volume to judge (${KPIS[r.kpi].volume === "conv" ? `${formatKpi("conv", r.volume)} of ${r.minVolume} conversions` : `${Math.round(r.volume).toLocaleString("en-AU")} of ${r.minVolume.toLocaleString("en-AU")} impressions`}).`;
  const ref = r.target !== null ? `target ${formatKpi(r.kpi, r.target)}` : `its 4-week average ${formatKpi(r.kpi, r.baseline)}`;
  return `Cleared ${when}: ${KPIS[r.kpi].name} ${formatKpi(r.kpi, r.value)} is back within ${rules.threshold}% of ${ref}.`;
}

export type KpiAlertsRun = { opened: Alert[]; updated: Alert[]; closed: Alert[] };

/**
 * KPI alerts (F-17, AC-07): one per client + channel + KPI past its threshold for the days in a
 * row, in the AM's thread. Paused channels and muted clients raise none; a channel with
 * out-of-date figures keeps what it has. Alerts whose KPI is back in range, switched off or
 * now too thin to judge close with the reason. Runs after each morning load, and for one
 * client straight after its KPI setup is saved.
 */
export async function runKpiAlerts(deps: Deps, o: { runId: number | null; clientId?: string }): Promise<KpiAlertsRun> {
  const kw = await kpiWorld(deps, { clientId: o.clientId });
  const out: KpiAlertsRun = { opened: [], updated: [], closed: [] };
  const live = new Set(kw.clients.map((c) => c.client.id));
  for (const c of kw.clients) {
    const wanted = new Set<number>();
    for (const ch of c.channels) {
      if (ch.stale) {
        c.alerts.filter((a) => a.channel === ch.channel).forEach((a) => wanted.add(a.id));
        continue;
      }
      const label = CHANNEL_LABELS[ch.channel];
      for (const r of ch.readings) {
        if (ch.quiet || r.state !== "breach") continue;
        const { alert, created } = await deps.alerts.open({
          type: kpiAlertType(r.kpi),
          prefix: "KP",
          clientId: c.client.id,
          channel: ch.channel,
          accountManager: c.client.accountManager ?? null,
          title: `KPI alert: ${KPIS[r.kpi].name} on ${label}`,
          detail: alertDetail(r, ch.rules),
          route: "thread",
          severity: "warn",
          runId: o.runId,
        });
        wanted.add(alert.id);
        (created ? out.opened : out.updated).push(alert);
      }
      for (const a of c.alerts) {
        if (a.channel !== ch.channel || wanted.has(a.id)) continue;
        const k = kpiOfAlertType(a.type);
        const r = ch.readings.find((x) => x.kpi === k);
        const reason = ch.quiet ? `Closed: ${label} is Paused or the client's alerts are muted.` : clearedReason(r, ch.rules, ch.dataTo, label);
        const done = await deps.alerts.closeById(a.id, { reason, by: null });
        if (done) {
          out.closed.push(done);
          await routerClose(deps, done);
        }
      }
    }
    // A KPI alert on a channel the client no longer runs.
    for (const a of c.alerts) {
      if (wanted.has(a.id) || c.channels.some((ch) => ch.channel === a.channel)) continue;
      const done = await deps.alerts.closeById(a.id, { reason: "Closed: the channel isn't paced any more.", by: null });
      if (done) {
        out.closed.push(done);
        await routerClose(deps, done);
      }
    }
  }
  if (!o.clientId) {
    // Clients that aren't live any more.
    const rest = (await deps.alerts.list({ status: ["open", "known"] })).filter((a) => isKpiAlertType(a.type) && a.clientId && !live.has(a.clientId));
    for (const a of rest) {
      const done = await deps.alerts.closeById(a.id, { reason: "Closed: the client isn't active any more.", by: null });
      if (done) {
        out.closed.push(done);
        await routerClose(deps, done);
      }
    }
  }
  return out;
}

/** How many KPI alerts a client has (open or known): the same number on the board, the client page and the Alerts log. */
export const kpiAlertCount = (c: Pick<ClientKpis, "alerts">) => c.alerts.length;

/** Whether a client channel has any KPIs on. */
export const channelHasKpis = (s: ClientKpiSetup, ch: Channel) => kpisOn(s, ch).length > 0;

export { DEFAULT_RULES };

/** The KPI edit pop-up's data for one client (KPI targets and the client page). */
export function editorOf(c: ClientKpis, rules: KpiRules): KpiEditorClient {
  const channels = c.channels.map((x) => x.channel);
  const fmt = (now: Partial<Record<KpiKey, number | null>>) => Object.fromEntries(Object.entries(now).map(([k, v]) => [k, formatKpi(k as KpiKey, v)])) as Partial<Record<KpiKey, string>>;
  const now: KpiEditorClient["now"] = { [OVERALL]: fmt(c.overallNow) };
  const alerting: KpiEditorClient["alerting"] = {};
  for (const ch of c.channels) {
    now[ch.channel] = fmt(ch.now);
    alerting[ch.channel] = c.alerts.filter((a) => a.channel === ch.channel).map((a) => kpiOfAlertType(a.type)!).filter(Boolean);
  }
  return {
    id: c.client.id,
    name: c.client.name,
    channels,
    setup: c.setup,
    now,
    alerting,
    firstMissing: setupProgress(c.setup, channels).missing[0] ?? null,
    rule: ruleWords(rules),
  };
}
