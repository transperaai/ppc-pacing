import type { Channel } from "./clients";
import { CHANNEL_LABELS } from "./clients";
import { formatVariance, type PaceStatus } from "./pacing";
import type { ChannelPace } from "./pacing-view";
import { addDays } from "./windsor-load";
import { KPIS, kpiOfAlertType } from "./kpis";
import { ALERT_TYPE_LABELS } from "./budget-check";

// The alerts engine (ticket #10; F-15, F-04; AC-06, AC-18). Plain functions: given one
// client channel after the morning load, which alerts should be open for it. The server
// side (src/server/alerts.ts) opens what's wanted, leaves what's already open alone (one
// alert per issue: client + channel + type) and closes what no longer applies.
//
// - Pacing alerts follow the channel's status: critical overspend, critical underpacing,
//   overpacing, underpacing. On track raises nothing.
// - Spend stopped: nothing spent yesterday, budget left, and spend in any of the 3 days before.
// - Spend with no budget: spend this month on a channel with no budget in HubSpot, or spend
//   yesterday on a Paused channel.
// - Paused channels and muted clients raise nothing else.
// - No data is raised by the load itself (src/server/windsor/no-data-alert.ts); unmapped
//   accounts by the server side; budget missing on day 1 by the month rollover (ticket #16).
// - A channel whose figures are out of date isn't judged: its alerts stay as they are.

export type AlertType =
  | "critical_overspend"
  | "spend_stopped"
  | "no_data"
  | "no_budget"
  | "critical_underpacing"
  | "overpacing"
  | "underpacing"
  | "unmapped"
  | "budget_missing";

export type AlertRouteKey = "immediate" | "summary" | "thread";
export type AlertSeverityKey = "critical" | "high" | "warn" | "info";

/** Each type's name, reference prefix and default routing (Annex A3). */
export const ALERT_TYPES: Record<AlertType, { name: string; prefix: string; route: AlertRouteKey; severity: AlertSeverityKey }> = {
  critical_overspend: { name: "Critical overspend", prefix: "PA", route: "immediate", severity: "critical" },
  spend_stopped: { name: "Spend stopped", prefix: "PA", route: "immediate", severity: "critical" },
  no_data: { name: "No data", prefix: "ND", route: "immediate", severity: "high" },
  no_budget: { name: "Spend with no budget", prefix: "PA", route: "immediate", severity: "high" },
  critical_underpacing: { name: "Critical underpacing", prefix: "PA", route: "thread", severity: "high" },
  overpacing: { name: "Overpacing", prefix: "PA", route: "summary", severity: "warn" },
  underpacing: { name: "Underpacing", prefix: "PA", route: "summary", severity: "warn" },
  unmapped: { name: "Unmapped account", prefix: "UM", route: "summary", severity: "info" },
  budget_missing: { name: "Budget missing", prefix: "BM", route: "summary", severity: "info" },
};

export const ROUTE_LABELS: Record<AlertRouteKey, string> = {
  immediate: "Sent straight away",
  summary: "In the 9:00 summary",
  thread: "In the AM's thread",
};

export const SEVERITY_LABELS: Record<AlertSeverityKey, string> = { critical: "Critical", high: "High", warn: "Medium", info: "Low" };

/** "Critical overspend"; a KPI alert (ticket #17, type kpi_<kpi>) reads "KPI alert · CPA". */
export const alertTypeName = (t: string) => {
  const k = kpiOfAlertType(t);
  if (k) return `KPI alert · ${KPIS[k].name}`;
  return (ALERT_TYPES as Record<string, { name: string }>)[t]?.name ?? ALERT_TYPE_LABELS[t] ?? t;
};

/** The types the engine raises and closes for a client channel on each load. */
export const CHANNEL_TYPES: AlertType[] = ["critical_overspend", "critical_underpacing", "overpacing", "underpacing", "spend_stopped", "no_budget"];

/** The types that repeat in the AM's thread each morning while open (not Known): the immediate ones and critical underpacing. No escalation. */
export const REPEATING_TYPES: ReadonlySet<string> = new Set(["critical_overspend", "spend_stopped", "no_data", "no_budget", "critical_underpacing"]);

/** Mark known asks when to remind again: in 1, 3 or 7 days (Austin's QA of PR 44, 17 Dec). Known never silences an alert for good. */
export const REMIND_DAYS = [1, 3, 7] as const;
export type RemindDays = (typeof REMIND_DAYS)[number];
/** From this reminder on, the escalation contacts (Team) are tagged as well as the AM. */
export const ESCALATE_FROM_REMINDER = 2;

/** "1st", "2nd", "3rd", "4th". */
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** Whether an alert is repeated in the AM's thread tomorrow morning: open (not Known, not closed) and critical. */
export const repeatsEachMorning = (a: { status: string; type: string }) => a.status === "open" && REPEATING_TYPES.has(a.type);

const PACING_TYPE: Partial<Record<PaceStatus, AlertType>> = {
  critical_over: "critical_overspend",
  critical_under: "critical_underpacing",
  over: "overpacing",
  under: "underpacing",
};

/** "$2,709.68", or "$3,200" when it's whole dollars. */
export function dollars(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-AU", whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

export type ChannelAlertInput = {
  channel: Channel;
  /** The deal's monthly budget in HubSpot. */
  budget: number | null;
  /** The pacing engine's reading for the channel (src/lib/pacing-view.ts). */
  pace: ChannelPace;
  /** Daily spend, all linked accounts added together. */
  spend: Record<string, number>;
  /** The newest day with figures ("yesterday" after the morning load). */
  dataTo: string | null;
  /** The feed is out of date: don't judge the channel. */
  stale: boolean;
  /** Paused in HubSpot (client or deal). */
  paused: boolean;
  /** The client's alerts are muted today. */
  muted: boolean;
};

export type WantedAlert = { type: AlertType; title: string; detail: string };

export type ChannelVerdict =
  /** Judged: exactly these alerts should be open; every other engine type closes with `situation`. */
  | { judged: true; wanted: WantedAlert[]; situation: string }
  /** Not judged (figures out of date): leave its alerts as they are. */
  | { judged: false };

const titleFor = (type: AlertType, channel: Channel) => `${ALERT_TYPES[type].name} on ${CHANNEL_LABELS[channel]}`;

/** Which alerts one client channel should have open after a load. */
export function channelAlerts(i: ChannelAlertInput): ChannelVerdict {
  if (i.stale) return { judged: false };
  const label = CHANNEL_LABELS[i.channel];
  if (i.muted) return { judged: true, wanted: [], situation: "the client's alerts are muted" };
  const want = (type: AlertType, detail: string): WantedAlert => ({ type, title: titleFor(type, i.channel), detail });
  const yesterday = i.dataTo;
  const spentYesterday = yesterday ? (i.spend[yesterday] ?? 0) : 0;

  if (i.paused) {
    // AC-18: a Paused channel raises nothing, except spend, which raises "spend with no budget".
    if (spentYesterday > 0 && yesterday) {
      return { judged: true, wanted: [want("no_budget", `${dollars(spentYesterday)} spent on ${shortDate(yesterday)} while ${label} is Paused in HubSpot.`)], situation: "it's Paused with no spend" };
    }
    return { judged: true, wanted: [], situation: `${label} is Paused in HubSpot` };
  }

  const p = i.pace.pacing;
  const wanted: WantedAlert[] = [];
  if (i.pace.kind === "no_budget" && p) {
    wanted.push(want("no_budget", `${dollars(p.spent)} spent this month with no budget in HubSpot.`));
    return { judged: true, wanted, situation: "" };
  }
  if (i.pace.kind !== "paced" || !p) {
    return { judged: true, wanted, situation: i.pace.label === "No budget" ? "there's no budget and no spend" : `it's ${i.pace.label.toLowerCase()}` };
  }

  const type = PACING_TYPE[p.status];
  if (type) {
    const forecast = `forecast ${dollars(p.forecast)} of ${dollars(p.budget)}`;
    const detail =
      p.criticalBecause === "forecast"
        ? `Forecast ${dollars(p.forecast)} is ${Math.round((p.forecast / p.budget) * 100)}% of the ${dollars(p.budget)} budget; spent ${dollars(p.spent)} vs expected ${dollars(p.expected)} (${formatVariance(p.variance)}).`
        : `Spent ${dollars(p.spent)} vs expected ${dollars(p.expected)} (${formatVariance(p.variance)}); ${forecast}.`;
    wanted.push(want(type, detail));
  }

  // Spend stopped: none yesterday, budget left, spent in any of the 3 days before.
  const left = (i.budget ?? 0) - p.spent;
  if (yesterday && spentYesterday === 0 && (i.budget ?? 0) > 0 && left > 0) {
    const before = [1, 2, 3].map((n) => addDays(yesterday, -n)).find((d) => (i.spend[d] ?? 0) > 0);
    if (before) {
      wanted.push(want("spend_stopped", `No spend on ${shortDate(yesterday)}; ${dollars(left)} budget left; spent ${dollars(i.spend[before])} on ${shortDate(before)}.`));
    }
  }

  return { judged: true, wanted, situation: `it's ${i.pace.label}` };
}

/** The reason a load closes an alert: "Cleared on the load to 14 Dec: it's On track." */
export function closeReason(dataTo: string | null, situation: string): string {
  const when = dataTo ? `on the load to ${shortDate(dataTo)}` : "on the latest load";
  return situation ? `Cleared ${when}: ${situation}.` : `Cleared ${when}.`;
}

/** "Open 2d 3h", "Open 45m". */
export function ageOf(fromIso: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(fromIso)) / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h` : `${mins}m`;
}

/**
 * Whether an alert is one of mine to action ("Mine" on the Alerts log and the count beside
 * it in the menu): I'm the client's AM (by full or first name, as HubSpot names AMs), or I'm
 * an escalation contact and it has been escalated to me.
 */
export function isMineAlert(
  a: { accountManager: string | null; escalatedAt: string | null },
  me: { name: string | null; isEscalationContact: boolean },
): boolean {
  const name = (me.name ?? "").trim().toLowerCase();
  const am = (a.accountManager ?? "").trim().toLowerCase();
  if (name && am && (am === name || am === name.split(" ")[0])) return true;
  return me.isEscalationContact && !!a.escalatedAt;
}

/** Whose alerts the log opens on: Mine for AMs and escalation contacts, All AMs for everyone else. */
export const defaultWho = (me: { isAccountManager: boolean; isEscalationContact: boolean }) => (me.isAccountManager || me.isEscalationContact ? "mine" : "all");
