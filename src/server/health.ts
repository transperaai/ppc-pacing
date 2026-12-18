import { CHANNEL_LABELS, CHANNELS, type Channel } from "@/lib/clients";
import { env } from "@/lib/env";
import { capacityLine, LIMITS, worst, type CapacityLine, type HealthLevel, type HealthLight } from "@/lib/health";
import { feedLabel } from "@/lib/windsor-load";
import type { Deps, HealthCheckRow, Run, SystemState } from "./deps";
import { CHECK_JOB, WEBHOOK_JOB } from "./hubspot/sync";
import { FORCED_RECONCILE_JOB, RECONCILE_JOB, WRITE_CHECK_JOB } from "./budget/reconcile";
import { DAILY_LOAD_JOB } from "./windsor/daily-load";
import { capState } from "./ai/call";
import { agencyToday } from "@/lib/client-state";
import { ACCOUNT_CHECK_JOB } from "./windsor/accounts";

// System health (F-25, maintenance kit A10, A20, A24; ticket #23). Every light is worked
// out here, by code, from what the app recorded: runs, feeds, alerts, the HTTP log, and
// the results of the checks that run outside the app (backups, the test suite, Sentry
// usage), which GitHub Actions writes to health_checks. Test mode shows the test world.

const HOUR = 3_600_000;
const HUBSPOT_JOBS = [CHECK_JOB, WEBHOOK_JOB, RECONCILE_JOB, FORCED_RECONCILE_JOB, WRITE_CHECK_JOB];
const WINDSOR_JOBS = [DAILY_LOAD_JOB, ACCOUNT_CHECK_JOB];
/** The 15-minute check counts as late after this long. */
const HUBSPOT_LATE_MINUTES = 45;
/** A run still "running" after this long is stuck (the longest job, the daily load, allows 5 minutes). */
const STUCK_MINUTES = 15;
/** Checks that run outside the app report daily or weekly; older results than these are late. */
const OUTSIDE_LATE_HOURS: Record<string, number> = { backups: 36, restore_test: 24 * 100, tests: 24 * 8, sentry_usage: 24 * 35 };

export type ChannelHealth = {
  channel: Channel;
  label: string;
  accounts: number;
  clients: number;
  lastLoad: string | null;
  rows: number | null;
  level: HealthLevel | null;
  status: string;
  reason: string;
};

export type HubspotHealth = {
  level: HealthLevel;
  value: string;
  reason: string;
  lastRun: Run | null;
  lastSuccess: Run | null;
  lastReconcile: Run | null;
  failedSince: string | null;
};

export type OutsideCheck = { id: string; label: string; level: HealthLevel; value: string; reason: string; checkedAt: string | null };

export type HealthPanel = {
  checkedAt: string;
  overall: HealthLevel;
  /** The four headline tiles, as the prototype: Windsor daily load, HubSpot sync, Alert router, AI spend today. */
  tiles: HealthLight[];
  channels: ChannelHealth[];
  hubspot: HubspotHealth;
  /** The rest of A10's lights, in the order the panel lists them. */
  checks: HealthLight[];
  capacity: CapacityLine[];
  state: SystemState;
  testMode: boolean;
};

const melbourne = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", ...o }).format(d);
const shortWhen = (iso: string) => melbourne(new Date(iso), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)/i, (m) => m.trim().toLowerCase());
const melbourneHour = (d: Date) => Number(melbourne(d, { hour: "2-digit", hour12: false })) % 24;
const melbourneDay = (d: Date) => melbourne(d, { year: "numeric", month: "2-digit", day: "2-digit" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Data freshness per channel: each channel's feeds through the same "Out of date" rule the screens use. */
export async function channelHealth(deps: Deps, now: Date): Promise<ChannelHealth[]> {
  const [feeds, links, deals, clients, runs] = await Promise.all([deps.feeds.list(), deps.linkedAccounts.list(), deps.deals.list(), deps.clients.list(), deps.runs.list(200)]);
  const testMode = await deps.testMode();
  const lastLoad = runs.find((r) => r.job === DAILY_LOAD_JOB && r.isTest === testMode && r.result !== "running");
  const dealChannel = new Map(deals.map((d) => [d.id, d.channel]));
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  return CHANNELS.map((channel) => {
    const accounts = links.filter((l) => dealChannel.get(l.dealId) === channel).length;
    const mine = feeds.filter((f) => f.channel === channel && clientName.has(f.clientId));
    const base = { channel, label: CHANNEL_LABELS[channel], accounts, clients: mine.length };
    const lastGood = mine.map((f) => f.lastGoodAt).filter((t): t is string => !!t).sort().pop() ?? null;
    if (!accounts && !mine.length) return { ...base, lastLoad: null, rows: null, level: null, status: "Nothing linked", reason: "No ad accounts linked on this channel yet." };
    if (!mine.length) return { ...base, lastLoad: null, rows: null, level: "amber" as const, status: "Waiting for data", reason: "Accounts are linked but the morning load hasn't loaded them yet." };
    const labelled = mine.map((f) => ({ f, l: feedLabel(f, now) }));
    const bad = labelled.filter((x) => x.l.outOfDate);
    const currency = labelled.filter((x) => x.f.state === "needs_setup_currency");
    if (bad.length) {
      const red = bad.some((x) => x.l.tone === "critical");
      const first = bad[0];
      const why = (first.f.reason ?? `No good figures since ${first.f.lastGoodAt ? shortWhen(first.f.lastGoodAt) : "the first load"}`).replace(/\.+$/, "");
      const names = bad.map((x) => clientName.get(x.f.clientId));
      const who = names.length > 2 ? `${names[0]} and ${names.length - 1} other clients` : names.join(" and ");
      return {
        ...base,
        lastLoad: lastGood,
        rows: null,
        level: red ? ("red" as const) : ("amber" as const),
        status: red ? "Out of date for over a day" : "Out of date",
        reason: `${who}: ${why}.${lastGood ? ` Last good load ${shortWhen(lastGood)}.` : ""}`,
      };
    }
    if (currency.length)
      return { ...base, lastLoad: lastGood, rows: null, level: "amber" as const, status: "Needs setup: currency", reason: `${currency.map((x) => clientName.get(x.f.clientId)).join(", ")}: ${currency[0].f.reason ?? "the account reports in another currency"}.` };
    return { ...base, lastLoad: lastGood, rows: lastLoad?.recordCount ?? null, level: "green" as const, status: "Up to date", reason: `${plural(mine.length, "client")} loaded.` };
  });
}

export function hubspotHealth(runs: Run[], o: { now: Date; testMode: boolean }): HubspotHealth {
  const mine = runs.filter((r) => HUBSPOT_JOBS.includes(r.job) && r.isTest === o.testMode && r.result !== "running");
  const lastRun = mine[0] ?? null;
  const lastSuccess = mine.find((r) => r.result === "succeeded") ?? null;
  const lastReconcile = mine.find((r) => r.job === RECONCILE_JOB || r.job === FORCED_RECONCILE_JOB) ?? null;
  const base = { lastRun, lastSuccess, lastReconcile };
  if (!lastRun) return { ...base, level: "amber", value: "Not run yet", reason: "No HubSpot sync has run yet.", failedSince: null };
  if (lastRun.result === "failed") {
    const failedSince = [...mine].reverse().find((r, i, all) => r.result === "failed" && all.slice(i).every((x) => x.result === "failed"))?.finishedAt ?? lastRun.finishedAt;
    return { ...base, level: "red", value: "Failing", reason: `${lastRun.job} failed ${shortWhen(lastRun.finishedAt ?? lastRun.startedAt)}: ${lastRun.message ?? "no reason recorded"}`, failedSince };
  }
  const at = lastRun.finishedAt ?? lastRun.startedAt;
  if (!o.testMode && o.now.getTime() - Date.parse(at) > HUBSPOT_LATE_MINUTES * 60_000)
    return { ...base, level: "amber", value: "Late", reason: `No sync since ${shortWhen(at)}; the 15-minute check should have run.`, failedSince: null };
  return { ...base, level: "green", value: "Connected", reason: `Last sync ${shortWhen(at)} (${lastRun.job}).`, failedSince: null };
}

/** Running: every scheduled job ran when it should, and nothing is stuck. */
export function runningLight(runs: Run[], o: { now: Date; testMode: boolean }): HealthLight {
  const mine = runs.filter((r) => r.isTest === o.testMode);
  const stuck = mine.filter((r) => r.result === "running" && o.now.getTime() - Date.parse(r.startedAt) > STUCK_MINUTES * 60_000);
  const light = (level: HealthLevel, value: string, reason: string): HealthLight => ({ id: "running", label: "Running", level, value, reason });
  if (stuck.length) return light("amber", "Stuck", `${stuck.map((r) => r.job).join(", ")} started ${shortWhen(stuck[0].startedAt)} and hasn't finished.`);
  if (o.testMode) return light("green", "On demand", "Test mode: jobs run when you press the buttons below, not on the schedule.");
  // The 6:00 load must have finished by 7:00 Melbourne (AC-01).
  const today = melbourneDay(o.now);
  const loadedToday = mine.some((r) => r.job === DAILY_LOAD_JOB && melbourneDay(new Date(r.startedAt)) === today);
  if (melbourneHour(o.now) >= 7 && !loadedToday) return light("red", "Missed", "Today's 6:00 Windsor load hasn't run (due by 7:00).");
  const reconcile = mine.find((r) => r.job === RECONCILE_JOB);
  if (!reconcile || o.now.getTime() - Date.parse(reconcile.startedAt) > 26 * HOUR) return light("amber", "Late", "The 2:00 am HubSpot reconcile hasn't run in the last day.");
  return light("green", "On time", "The 6:00 load, the 15-minute HubSpot check and the 2:00 am reconcile all ran on time.");
}

/** Errors: failed runs in the last 24 hours, other than the ones the freshness and HubSpot lights already explain. */
export function errorsLight(runs: Run[], o: { now: Date; testMode: boolean }): HealthLight {
  const recent = runs.filter((r) => r.isTest === o.testMode && r.result === "failed" && o.now.getTime() - Date.parse(r.startedAt) < 24 * HOUR);
  const shownElsewhere = recent.filter((r) => HUBSPOT_JOBS.includes(r.job) || WINDSOR_JOBS.includes(r.job));
  const other = recent.filter((r) => !shownElsewhere.includes(r));
  const elsewhere = shownElsewhere.length ? ` ${plural(shownElsewhere.length, "failed run")} of the Windsor load or HubSpot sync show in their own lights above.` : "";
  if (!other.length) return { id: "errors", label: "Errors", level: "green", value: "None", reason: `No other failed runs in the last 24 hours.${elsewhere}` };
  return { id: "errors", label: "Errors", level: other.length >= 3 ? "red" : "amber", value: plural(other.length, "failed run"), reason: `${[...new Set(other.map((r) => r.job))].join(", ")}: ${other[0].message ?? "no reason recorded"}.${elsewhere}` };
}

/** AI spend today against the daily cap (ticket #21): amber from 80% (the Slack warning), red at the cap (/pacing ask stopped). */
export function aiSpendLight(s: { spent: number; cap: number; questions: number }): HealthLight {
  const share = s.cap > 0 ? s.spent / s.cap : 1;
  const level: HealthLevel = share >= 1 ? "red" : share >= 0.8 ? "amber" : "green";
  const cap = `US$${s.cap.toFixed(2)}`;
  const asked = s.questions === 1 ? "1 /pacing ask question today" : `${s.questions} /pacing ask questions today`;
  return {
    id: "ai",
    label: "AI spend today",
    level,
    value: `US$${s.spent.toFixed(s.spent > 0 && s.spent < 0.1 ? 3 : 2)}`,
    reason: level === "red" ? `The ${cap} daily cap is reached: /pacing ask is stopped until tomorrow. ${asked}.` : `of the ${cap} daily cap (${Math.round(share * 100)}%). ${asked}.`,
  };
}

/** Results of checks that run outside the app: missing or late is amber, so a silent check never looks green. */
export function outsideCheck(id: string, label: string, rows: HealthCheckRow[], o: { now: Date; missing: string }): OutsideCheck {
  const row = rows.find((r) => r.checkName === id);
  if (!row) return { id, label, level: "amber", value: "Not reported", reason: o.missing, checkedAt: null };
  const late = o.now.getTime() - Date.parse(row.checkedAt) > (OUTSIDE_LATE_HOURS[id] ?? 36) * HOUR;
  if (late) return { id, label, level: "amber", value: "Late", reason: `Last reported ${shortWhen(row.checkedAt)}: ${row.detail}`, checkedAt: row.checkedAt };
  const value = row.status === "green" ? "OK" : row.status === "amber" ? "Look soon" : "Failing";
  return { id, label, level: row.status, value, reason: row.detail, checkedAt: row.checkedAt };
}

export async function capacityLines(deps: Deps, now: Date, rows: HealthCheckRow[]): Promise<CapacityLine[]> {
  const testMode = await deps.testMode();
  // Speed (18 Dec): the last 24 hours of HubSpot calls are counted in the database, not read in full.
  const since = new Date(now.getTime() - 24 * HOUR).toISOString();
  const countCalls = deps.outboundLog.countSince
    ? deps.outboundLog.countSince({ service: "hubspot", testMode, since })
    : deps.outboundLog.list({ service: "hubspot", limit: 1000, testMode }).then((calls) => calls.filter((c) => now.getTime() - Date.parse(c.at) < 24 * HOUR).length);
  const [links, hubspotToday, size, deals] = await Promise.all([deps.linkedAccounts.list(), countCalls, deps.databaseSize(), deps.deals.list()]);
  const dealChannel = new Map(deals.map((d) => [d.id, d.channel]));
  const sources = new Set(links.map((l) => dealChannel.get(l.dealId)).filter(Boolean)).size;
  const sentry = rows.find((r) => r.checkName === "sentry_usage");
  const sentryUsed = sentry && typeof (sentry.data as { errors?: unknown } | null)?.errors === "number" ? (sentry.data as { errors: number }).errors : null;
  return [
    capacityLine({ id: "windsor_accounts", vendor: "Windsor.ai", what: "Ad accounts", used: links.length, limit: LIMITS.windsorAccounts, unit: "accounts", source: "Linked accounts in the app. Windsor's plan limit isn't chosen yet." }),
    capacityLine({ id: "windsor_sources", vendor: "Windsor.ai", what: "Data sources (channels)", used: sources, limit: LIMITS.windsorSources, unit: "channels", source: "Channels with a linked account. Windsor's plan limit isn't chosen yet." }),
    capacityLine({ id: "hubspot_api", vendor: "HubSpot", what: "API calls, last 24 hours", used: hubspotToday, limit: LIMITS.hubspotCallsPerDay, unit: "calls", source: "The app's own calls in the HTTP log (Professional: 625,000 a day per account, shared with other apps)." }),
    capacityLine({ id: "sentry", vendor: "Sentry", what: "Errors this month", used: sentryUsed, limit: LIMITS.sentryErrorsPerMonth, unit: "errors", source: sentry ? `Sentry usage, read ${shortWhen(sentry.checkedAt)}; shared across Aperitif's builds.` : "Read monthly by the capacity check once its Sentry token is set." }),
    capacityLine({ id: "database", vendor: "Supabase", what: "Database size", used: size === null ? null : Math.round((size / 1024 ** 2) * 10) / 10, limit: LIMITS.databaseBytes / 1024 ** 2, unit: "MB", source: size === null ? "Couldn't read the size." : "Supabase Pro includes 8 GB." }),
  ];
}

function capacityLight(lines: CapacityLine[]): HealthLight {
  const known = lines.filter((l) => l.level !== null);
  const level = worst(known.map((l) => l.level!));
  const top = [...known].sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))[0];
  const unknown = lines.length - known.length;
  const reason = level === "green"
    ? `Everything under 70% of its limit${top ? ` (highest: ${top.vendor} ${top.what.toLowerCase()}, ${top.percent}%)` : ""}.${unknown ? ` ${plural(unknown, "limit")} not known yet.` : ""}`
    : known.filter((l) => l.level !== "green").map((l) => `${l.vendor} ${l.what.toLowerCase()} at ${l.percent}%`).join("; ");
  return { id: "capacity", label: "Capacity", level, value: top ? `${top.percent}% at most` : "Not known", reason };
}

export async function openAlertsLight(deps: Deps, now: Date): Promise<HealthLight> {
  const open = await deps.alerts.list({ status: "open" });
  const critical = open.filter((a) => a.severity === "critical");
  const oldCritical = critical.filter((a) => now.getTime() - Date.parse(a.openedAt) > 24 * HOUR);
  const old = open.filter((a) => now.getTime() - Date.parse(a.openedAt) > 72 * HOUR);
  const value = `${open.length} open${critical.length ? ` (${critical.length} critical)` : ""}`;
  if (oldCritical.length) return { id: "alerts", label: "Open alerts", level: "red", value, reason: `${plural(oldCritical.length, "critical alert")} open over a day and not marked known.` };
  if (old.length) return { id: "alerts", label: "Open alerts", level: "amber", value, reason: `${plural(old.length, "alert")} open over 3 days and not marked known.` };
  return { id: "alerts", label: "Open alerts", level: "green", value, reason: open.length ? "Every open alert is newer than a day (critical) or 3 days." : "Nothing open." };
}

function protectionsLight(state: SystemState, o: { testMode: boolean }): HealthLight {
  const light = (level: HealthLevel, value: string, reason: string): HealthLight => ({ id: "protections", label: "Protections", level, value, reason });
  if (state.paused) return light("red", "Cut off", `The app is paused (emergency cut-off by ${state.pausedByName ?? "an Admin"}).`);
  const missing = [
    !o.testMode && !env.alertRouterConfigured() && "the alert router isn't connected",
    !o.testMode && !env.cronSecret() && "the schedule's secret (CRON_SECRET) isn't set",
    !env.sentryConfigured() && "Sentry isn't set up",
  ].filter(Boolean) as string[];
  if (missing.length) return light("amber", "Gaps", `Paused flag checked on every request, cut-off ready, but ${missing.join(", ")}.`);
  return light("green", "On", `Paused flag checked on every request; cut-off ready; only ${env.cutOffApprovers().length === 1 ? "the approver" : "the approvers"} can switch back on.${o.testMode ? " Test mode: nothing leaves the app." : ""}`);
}

export async function healthPanel(deps: Deps): Promise<HealthPanel> {
  const now = deps.now();
  const testMode = await deps.testMode();
  // Speed (18 Dec): every read the panel needs is asked for at once, not in four rounds.
  const rowsP = deps.healthChecks.latest();
  const [runs, rows, state, channels, capacity, [cap, recentRuns], openLight] = await Promise.all([
    deps.runs.list(300),
    rowsP,
    deps.systemState.get(),
    channelHealth(deps, now),
    rowsP.then((r) => capacityLines(deps, now, r)),
    Promise.all([capState(deps), deps.ai.runs(200)]),
    openAlertsLight(deps, now),
  ]);
  const hubspot = hubspotHealth(runs, { now, testMode });
  const coloured = channels.filter((c) => c.level !== null);
  const freshLevel = worst(coloured.map((c) => c.level!));
  const badChannels = coloured.filter((c) => c.level !== "green");
  const lastLoad = runs.find((r) => r.job === DAILY_LOAD_JOB && r.isTest === testMode && r.result !== "running");
  const routerOk = testMode || env.alertRouterConfigured();
  const ai = { spent: cap.spent, cap: cap.cap, questions: recentRuns.filter((r) => agencyToday(new Date(r.startedAt)) === cap.day).length };

  const tiles: HealthLight[] = [
    {
      id: "freshness",
      label: "Windsor daily load",
      level: freshLevel,
      value: lastLoad ? shortWhen(lastLoad.finishedAt ?? lastLoad.startedAt) : "Not run yet",
      reason: badChannels.length ? `${badChannels.map((c) => c.label).join(", ")} ${badChannels.length === 1 ? "is" : "are"} out of date.` : `${plural(coloured.length, "channel")} up to date.`,
    },
    { id: "hubspot", label: "HubSpot sync", level: hubspot.level, value: hubspot.value, reason: hubspot.reason },
    {
      id: "router",
      label: "Alert router",
      level: routerOk ? "green" : "amber",
      value: testMode ? "Test mode" : routerOk ? "Connected" : "Not connected",
      reason: testMode ? "The app answers for the router; nothing leaves the app." : routerOk ? "Alerts go out through the shared router." : "Alerts stay in the Alerts log until the router is set up.",
    },
    aiSpendLight(ai),
  ];
  const backups = outsideCheck("backups", "Backups", rows, { now, missing: "The daily backup check hasn't reported yet (GitHub Actions, Backups workflow)." });
  const restore = rows.find((r) => r.checkName === "restore_test");
  if (restore && backups.level === "green") backups.reason += ` Last restore test ${shortWhen(restore.checkedAt)}: ${restore.detail}`;
  const tests = outsideCheck("tests", "Tests", rows, { now, missing: "The test suite on main hasn't reported yet (GitHub Actions, CI)." });
  const checks: HealthLight[] = [
    runningLight(runs, { now, testMode }),
    errorsLight(runs, { now, testMode }),
    { id: tests.id, label: tests.label, level: tests.level, value: tests.value, reason: tests.reason },
    { id: backups.id, label: backups.label, level: backups.level, value: backups.value, reason: backups.reason },
    capacityLight(capacity),
    openLight,
    protectionsLight(state, { testMode }),
  ];
  return { checkedAt: now.toISOString(), overall: worst([...tiles, ...checks].map((l) => l.level)), tiles, channels, hubspot, checks, capacity, state, testMode };
}
