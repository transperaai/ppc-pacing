import type { Status } from "@/components/ui/display";

/**
 * Alert colours (Austin, 17 Dec: "red alert fatigue"). One place decides how loud an alert
 * looks, so the board, client page, Alerts log and KPI screens can't drift apart.
 *
 * - critical: money is at risk and someone must act today. Red.
 * - warning: needs a look this week. Amber.
 * - info: worth knowing, no action due. Grey.
 *
 * Nothing is silenced: a warning turns critical once the alerts engine escalates it (its 2nd
 * reminder after Mark known), or once it has sat open, untouched, for ESCALATE_AFTER_HOURS.
 * Known alerts are grey until they come back to Open. Budget mismatch is the one thing shown in the
 * deeper, filled red (critical-strong) whatever its age, so it stands out.
 */
export type AlertLevel = "critical" | "warning" | "info";

/** Alert severities as the alerts engine stores them (High and Medium both read as a warning). */
export type AlertSeverity = "critical" | "high" | "warn" | "info";

/** How long an open warning waits before it escalates to red. No data escalates after a day. */
export const ESCALATE_AFTER_HOURS = 48;
export const NO_DATA_ESCALATE_AFTER_HOURS = 24;

/** Severity of the alert types the app raises today; later types bring their own. */
const TYPE_SEVERITY: Record<string, AlertSeverity> = {
  critical_overspend: "critical",
  spend_stopped: "critical",
  no_data: "high",
  no_budget: "high",
  critical_underpacing: "high",
  overpacing: "warn",
  underpacing: "warn",
  unmapped: "info",
  budget_missing: "info",
  budget_mismatch: "critical",
  hubspot_change_held: "high",
};

export const STRONG_TYPES = new Set(["budget_mismatch"]);

export const severityOf = (type: string, severity?: AlertSeverity | null): AlertSeverity => severity ?? TYPE_SEVERITY[type] ?? "warn";

// A held HubSpot budget change (ticket #14) escalates to the escalation contacts after a day, like No data.
const escalateAfter = (type: string) => (type === "no_data" || type === "hubspot_change_held" ? NO_DATA_ESCALATE_AFTER_HOURS : ESCALATE_AFTER_HOURS);

export type AlertLike = {
  type: string;
  openedAt: string;
  severity?: AlertSeverity | null;
  /** open, known or closed. Known and closed alerts are shown in grey: nothing is due until they remind. */
  status?: string;
  /** Set by the alerts engine when a reminder tags the escalation contacts. */
  escalatedAt?: string | null;
  /** Times it came back after Mark known. Once someone has acknowledged it, the engine's reminders decide escalation, not its age. */
  reminders?: number;
};

export type AlertReading = { level: AlertLevel; escalated: boolean; tone: Status };

/** How loud one open alert is right now. */
export function alertLevel(a: AlertLike, now: Date): AlertReading {
  const sev = severityOf(a.type, a.severity);
  if (STRONG_TYPES.has(a.type)) return { level: "critical", escalated: false, tone: "critical-strong" };
  if (a.status && a.status !== "open") return { level: "info", escalated: false, tone: "neutral" };
  if (sev === "critical") return { level: "critical", escalated: !!a.escalatedAt, tone: "critical" };
  if (sev === "info") return { level: "info", escalated: false, tone: "neutral" };
  if (a.escalatedAt) return { level: "critical", escalated: true, tone: "critical" };
  if ((a.reminders ?? 0) > 0) return { level: "warning", escalated: false, tone: "over" };
  const hours = (now.getTime() - Date.parse(a.openedAt)) / 3_600_000;
  if (hours >= escalateAfter(a.type)) return { level: "critical", escalated: true, tone: "critical" };
  return { level: "warning", escalated: false, tone: "over" };
}

const RANK: Record<Status, number> = { "critical-strong": 0, critical: 1, over: 2, under: 3, neutral: 4, "on-track": 5, brand: 6 };

/** Loudest first, for sorting rows. */
export const toneRank = (s: Status) => RANK[s];

/** The word on an alert's level pill: "Escalated" once it has turned red by age or reminders, else its severity. */
export function levelWord(r: AlertReading, severityLabel: string): string {
  return r.escalated ? "Escalated" : severityLabel;
}

/** The colour for a count of alerts ("3 open alerts"): the loudest one in it. */
export function worstTone(alerts: AlertLike[], now: Date): Status {
  return alerts.map((a) => alertLevel(a, now).tone).sort((x, y) => RANK[x] - RANK[y])[0] ?? "neutral";
}

/** The Notice tone that matches a Status, for a one-line count banner. */
export function noticeTone(s: Status): "critical-strong" | "critical" | "warn" | "info" | "neutral" {
  return s === "critical-strong" ? "critical-strong" : s === "critical" ? "critical" : s === "over" ? "warn" : s === "under" ? "info" : "neutral";
}

/** "Open 2 days, escalated", for a row whose warning turned red by age. */
export function escalatedNote(openedAt: string, now: Date): string {
  const days = Math.max(1, Math.floor((now.getTime() - Date.parse(openedAt)) / 86_400_000));
  return `Open ${days} day${days === 1 ? "" : "s"}, escalated`;
}
