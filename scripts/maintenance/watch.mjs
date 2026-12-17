// Ticket #24: who checks the checks. Every morning at 8:30 Melbourne, from GitHub Actions
// (outside the app, so it still works when the app or its cron is down), this looks at the
// results the 7:00 daily checks and the Monday weekly checks left in health_checks. If the
// daily checks didn't run, couldn't reach Slack, or the weekly checks are overdue, it sends
// one alert through the shared router with GitHub's identity token. Silent when all is well.
// If it can't reach the router either, the run fails and GitHub emails the repo's owner.
import { fileURLToPath } from "node:url";
import { config, sql } from "./lib.mjs";
import { routerAuth, sendAlert } from "./router.mjs";

export const DAILY_DUE_HOURS = 26;
export const WEEKLY_DUE_DAYS = 8;

const hoursSince = (at, now) => (now.getTime() - Date.parse(at)) / 3_600_000;
const melbourne = (at) => new Date(at).toLocaleString("en-AU", { timeZone: "Australia/Melbourne", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * rows: the latest health_checks row per check name (any mode), as
 * { check_name, checked_at, router_status, ref }. Returns the findings, worst first.
 */
export function watchFindings(rows, now = new Date()) {
  const out = [];
  const daily = rows.find((r) => r.check_name === "maintenance_daily");
  const weekly = rows.find((r) => r.check_name === "maintenance_weekly");
  if (!daily || hoursSince(daily.checked_at, now) > DAILY_DUE_HOURS)
    out.push({
      severity: "critical",
      summary: "The 7:00 daily checks didn't run.",
      detail: daily ? `Last ran ${melbourne(daily.checked_at)}. Check the app is up and its Vercel cron (/api/cron/maintenance-daily) ran.` : "They have never reported. Check the app's Vercel cron (/api/cron/maintenance-daily).",
    });
  else if (daily.router_status === "failed")
    out.push({ severity: "high", summary: `The daily checks found problems but couldn't reach Slack (${daily.ref ?? "no ref"}).`, detail: "Open System health → Maintenance checks to see them, then check the alert router." });
  // The weekly checks are held to account once they have reported at least once.
  if (weekly && hoursSince(weekly.checked_at, now) > WEEKLY_DUE_DAYS * 24)
    out.push({ severity: "high", summary: "The Monday weekly checks didn't run.", detail: `Last ran ${melbourne(weekly.checked_at)}. See GitHub Actions → Maintenance weekly.` });
  else if (weekly && weekly.router_status === "failed")
    out.push({ severity: "high", summary: `The weekly checks found problems but couldn't reach Slack (${weekly.ref ?? "no ref"}).`, detail: "See GitHub Actions → Maintenance weekly, then check the alert router." });
  return out;
}

export const watchTitle = (fs) => (fs.length === 1 ? `Checks on the checks: ${fs[0].summary.replace(/\.$/, "")}` : `Checks on the checks: ${fs.length} problems, ${fs[0].summary.replace(/\.$/, "")}`);

const rank = { critical: 0, high: 1, medium: 2, low: 3 };

async function main(env = process.env, now = new Date()) {
  const day = now.toISOString().slice(0, 10).replace(/-/g, "");
  let findings;
  try {
    const rows = await sql(
      config(env),
      `select distinct on (check_name) check_name, checked_at, data->'router'->>'status' as router_status, data->>'ref' as ref
         from health_checks where check_name in ('maintenance_daily', 'maintenance_weekly')
        order by check_name, checked_at desc`,
    );
    findings = watchFindings(rows, now);
  } catch (e) {
    findings = [{ severity: "critical", summary: "The checks' results couldn't be read.", detail: `Supabase: ${e.message}` }];
  }
  findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
  console.log(JSON.stringify(findings, null, 2));
  if (!findings.length) return;
  const ref = `WATCH-${day}`;
  const res = await sendAlert(await routerAuth(env), {
    ref,
    title: watchTitle(findings),
    severity: findings[0].severity,
    link: `${env.APP_URL ?? "https://ppc-pacing.vercel.app"}/system-health`,
    command: `/diagnose ${ref}`,
    test: false,
  });
  console.log(JSON.stringify(res));
  if (res.status >= 300) throw new Error(`The alert router answered ${res.status}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e.message), process.exit(1)));
