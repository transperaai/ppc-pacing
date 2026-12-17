// The 7:00 daily checks (ticket #24, F-25, maintenance kit A2). Plain code, no AI: they
// look at what the app recorded overnight and, only when something is wrong, send one
// alert through the shared router and wake the Claude maintenance task. A clean day sends
// nothing and costs nothing.

/** The router's severities, worst first. */
export const FINDING_SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

/** The kit's reference prefixes for what a finding is about (maintenance kit, alert template). */
export type FindingKind = "JOB" | "SRC" | "ERR" | "SPD" | "BAK" | "ALR";

export type Finding = {
  /** Which daily check found it. */
  check: DailyCheckId;
  kind: FindingKind;
  severity: FindingSeverity;
  /** One plain line, e.g. "Today's 6:00 Windsor load didn't run (due by 7:00)." */
  summary: string;
  /** What the check saw, for the maintenance task's diagnosis. */
  detail: string;
};

export const DAILY_CHECKS = {
  jobs: "Missed or failed jobs (job register)",
  data: "Data checks (each channel's figures up to date)",
  sentry: "New Sentry issues (last 24 hours)",
  spend: "AI spend stops and the cut-off",
  backups: "Backups fresh",
  alerts: "Open alerts nobody has picked up",
} as const;
export type DailyCheckId = keyof typeof DAILY_CHECKS;

/** A run as the runs table has it. */
export type RunLike = { job: string; startedAt: string; finishedAt: string | null; result: "running" | "succeeded" | "failed"; message: string | null; isTest: boolean };

/**
 * The job register (maintenance/registers/jobs.md) as code: every scheduled job the daily
 * checks hold to account. `everyHours`: it must have started within this long before the
 * check. `maxRunMinutes`: still running after this long is stuck. `live`: checked only on
 * the real schedule (test mode runs jobs on demand, so only the morning load is checked
 * there, against the last daily check). `needs`: skipped while that tool isn't connected.
 */
export type RegisteredJob = {
  job: string;
  label: string;
  everyHours: number;
  maxRunMinutes: number;
  severity: FindingSeverity;
  testMode: boolean;
  needs?: "hubspot";
};

export const JOB_REGISTER: RegisteredJob[] = [
  { job: "Windsor daily load", label: "Today's 6:00 Windsor load", everyHours: 25, maxRunMinutes: 10, severity: "critical", testMode: true },
  { job: "HubSpot 15-minute check", label: "The 15-minute HubSpot check", everyHours: 1, maxRunMinutes: 5, severity: "high", testMode: false, needs: "hubspot" },
  { job: "Nightly HubSpot reconcile", label: "The 2:00 am HubSpot reconcile", everyHours: 26, maxRunMinutes: 20, severity: "high", testMode: false, needs: "hubspot" },
];

export const DAILY_CHECK_JOB = "Maintenance daily checks";

const HOUR = 3_600_000;
const RANK: Record<FindingSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export const worstSeverity = (fs: { severity: FindingSeverity }[]): FindingSeverity =>
  fs.reduce<FindingSeverity>((w, f) => (RANK[f.severity] < RANK[w] ? f.severity : w), "low");

const melbourne = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .replace(/\s?(am|pm)/i, (m) => m.trim().toLowerCase());

/**
 * Missed, stuck and failed jobs against the register (A2: a job that never starts raises
 * no error, so silence has to be caught here).
 * - Live: each job must have started within its `everyHours`.
 * - Test mode: only the morning load, which must have run since the previous daily check
 *   (jobs run when someone presses a button, so "since last time" is the fair window).
 * A job counts as failed only when its latest run failed: one that failed and then ran
 * cleanly has recovered (its failure was reported to Sentry when it happened).
 */
export function jobFindings(
  runs: RunLike[],
  o: { now: Date; testMode: boolean; previousCheckAt: string | null; connected: { hubspot: boolean } },
): Finding[] {
  const mine = runs.filter((r) => r.isTest === o.testMode);
  const out: Finding[] = [];
  for (const j of JOB_REGISTER) {
    if (o.testMode && !j.testMode) continue;
    if (j.needs && !o.connected[j.needs]) continue;
    const since = o.testMode
      ? o.previousCheckAt ?? new Date(o.now.getTime() - j.everyHours * HOUR).toISOString()
      : new Date(o.now.getTime() - j.everyHours * HOUR).toISOString();
    const ofJob = mine.filter((r) => r.job === j.job).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const inWindow = ofJob.filter((r) => r.startedAt >= since);
    const last = ofJob[0];
    if (!inWindow.length) {
      out.push({
        check: "jobs",
        kind: "JOB",
        severity: j.severity,
        summary: `${j.label} didn't run.`,
        detail: `${j.job}: no run started since ${melbourne(since)}${o.testMode ? " (the previous daily check)" : ` (it runs at least every ${j.everyHours === 1 ? "hour" : `${j.everyHours} hours`})`}. Last run: ${last ? `${melbourne(last.startedAt)}, ${last.result}` : "never"}.`,
      });
      continue;
    }
    const latest = inWindow[0];
    if (latest.result === "running" && o.now.getTime() - Date.parse(latest.startedAt) > j.maxRunMinutes * 60_000) {
      out.push({ check: "jobs", kind: "JOB", severity: j.severity, summary: `${j.label} is stuck.`, detail: `${j.job} started ${melbourne(latest.startedAt)} and hasn't finished (it should take under ${j.maxRunMinutes} minutes).` });
    } else if (latest.result === "failed") {
      out.push({ check: "jobs", kind: "JOB", severity: j.severity, summary: `${j.label} failed.`, detail: `${j.job} at ${melbourne(latest.startedAt)}: ${latest.message ?? "no reason recorded"}` });
    }
  }
  return out;
}

/** What the daily checks read, gathered by the server. */
export type DailyInputs = {
  now: Date;
  testMode: boolean;
  previousCheckAt: string | null;
  connected: { hubspot: boolean };
  runs: RunLike[];
  /** Channels whose figures are out of date (System health's freshness rule). */
  staleChannels: { label: string; level: "amber" | "red"; reason: string }[];
  /** New Sentry issues in the last 24 hours; null when Sentry can't be read (the reason becomes a low finding, see uncheckedFindings). */
  sentryIssues: { id: string; title: string; count: number; firstSeen: string; permalink: string | null }[] | null;
  paused: { paused: boolean; byName: string | null; at: string | null };
  /** The Backups light: green, or the reason it isn't. */
  backups: { level: "green" | "amber" | "red"; value: string; reason: string };
  /** The Open alerts light. */
  openAlerts: { level: "green" | "amber" | "red"; value: string; reason: string };
};

/** Every daily check, in the kit's order. An empty list is a clean day. */
export function dailyFindings(i: DailyInputs): Finding[] {
  const out: Finding[] = [...jobFindings(i.runs, i)];
  for (const c of i.staleChannels)
    out.push({ check: "data", kind: "SRC", severity: c.level === "red" ? "critical" : "medium", summary: `${c.label} figures are out of date.`, detail: c.reason });
  if (i.sentryIssues?.length) {
    const n = i.sentryIssues.length;
    out.push({
      check: "sentry",
      kind: "ERR",
      severity: "high",
      summary: `${n} new Sentry ${n === 1 ? "issue" : "issues"} in the last 24 hours.`,
      detail: i.sentryIssues
        .slice(0, 10)
        .map((s) => `${s.title} (${s.count} ${s.count === 1 ? "event" : "events"}, first seen ${melbourne(s.firstSeen)})${s.permalink ? ` ${s.permalink}` : ""}`)
        .join("; "),
    });
  }
  if (i.paused.paused)
    out.push({
      check: "spend",
      kind: "SPD",
      severity: "critical",
      summary: "The app is cut off (paused).",
      detail: `Emergency cut-off by ${i.paused.byName ?? "an Admin or the watchdog"}${i.paused.at ? ` at ${melbourne(i.paused.at)}` : ""}. Only the approver switches it back on.`,
    });
  if (i.backups.level !== "green") out.push({ check: "backups", kind: "BAK", severity: i.backups.level === "red" ? "high" : "medium", summary: `Backups: ${i.backups.value.toLowerCase()}.`, detail: i.backups.reason });
  if (i.openAlerts.level !== "green")
    out.push({ check: "alerts", kind: "ALR", severity: i.openAlerts.level === "red" ? "high" : "medium", summary: `Open alerts nobody has picked up: ${i.openAlerts.value}.`, detail: i.openAlerts.reason });
  return out;
}

/**
 * A check that couldn't look (for example Sentry not set up, or Sentry not answering) is a
 * finding too, so it reaches Slack: nobody should have to open System health to learn
 * that part of the morning's checks didn't happen.
 */
export function uncheckedFindings(notes: string[]): Finding[] {
  return notes.map((note) => ({ check: "sentry" as const, kind: "ERR" as const, severity: "low" as const, summary: "Couldn't check for new Sentry issues.", detail: note }));
}

/** The reference for one day's findings: MNT and the run's number. */
export const dailyRef = (runId: number) => `MNT-${runId}`;

/** The one line that heads the Slack alert. */
export function dailyTitle(fs: Finding[]): string {
  const first = fs[0].summary.replace(/\.$/, "");
  return fs.length === 1 ? `Daily checks: ${first}` : `Daily checks found ${fs.length} problems: ${first}, and ${fs.length - 1} more`;
}

/** The text the Claude maintenance task is fired with: the build, the run type and the findings (CHECKS.md). */
export function taskPayload(o: { build: string; runType: "daily" | "weekly" | "smoke"; ref: string | null; test: boolean; link: string; findings: Finding[] | { check: string; severity: string; summary: string; detail: string }[] }): string {
  return JSON.stringify({ build: o.build, run_type: o.runType, ref: o.ref, test: o.test, link: o.link, findings: o.findings });
}
