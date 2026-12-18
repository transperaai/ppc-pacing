# Scheduled checks: what each script must do

These scripts are plain code with no AI. They are written once per stack during the first build, then reused. They run in GitHub Actions on a schedule. Each one:

**PPC Pacing (ticket #24):** the `daily` checks run in the app's own jobs (Vercel Cron 7:00, `src/server/maintenance/daily.ts`), because everything they read is in the app; their result is on System health → Maintenance checks. Sentry's cron monitor isn't used. Instead "Maintenance watch" (`scripts/maintenance/watch.mjs`, GitHub Actions, 8:30 every morning, outside the app) alerts if the daily checks didn't run within 26 hours or couldn't reach Slack, or the weekly checks are more than 8 days old. A check that couldn't look (for example Sentry not set up) is sent as a low finding, so everything that needs a person arrives in Slack and nobody has to watch System health. `weekly` is `scripts/maintenance/weekly.mjs` (GitHub Actions "Maintenance weekly"); the smoke test is "Maintenance smoke test". `monthly` and `quarterly` are not built yet (later tickets).


1. Writes a start record and a finish record to the runs table.
2. If it finds nothing: pings the Sentry cron monitor (daily check only) and exits. No message, no AI.
3. If it finds something: sends findings to the alert router, and wakes the client's Claude scheduled task via its API trigger with `{build, run_type, findings}`. The session follows `procedures/scheduled-runs.md`.

| Script | Schedule | Checks | Reads |
| --- | --- | --- | --- |
| `daily` | 07:00 local | New Sentry issues (24h); missed or failed jobs (runs table vs `registers/jobs.md`); spend stops and fail-safe stops; data-check failures; backups fresh and non-empty, weekly outside copy not overdue; open alerts with no brief | Sentry API, runs table, AI call log, open-alerts list, backup locations |
| `weekly` | Monday | Regression set; credentials inside their warning window; each vendor feed vs last week's saved copy (changelogs, API notices, model list retirements, security advisories); vulnerability scan (`pnpm audit` + OSV-Scanner) checked against the actively exploited list; installs use the lockfile | Test runner, `registers/credentials.md`, `registers/dependencies.md`, OpenRouter model list, advisory databases |
| `monthly` | 1st working day | Updates due (security ≥ 7 days old; ordinary ≥ 30 days old, first month of a quarter only); capacity against `registers/limits.md`, including the suite's Sentry error count | Dependabot proposals, scan findings, usage figures |
| `quarterly` | 1st month of quarter | Keys older than `key_age_months`; users with no sign-in for `dormant_user_days`; access with no named owner; restore into a throwaway copy and compare row and file counts; cut-off in test mode; registers vs reality; cheaper model estimate from logged usage and current prices | Key register, user list, backups, AI call log, OpenRouter model prices |

## Always-on (shared services, not in this repo)
- Sentry poller every 5 to 10 minutes: new or returning issues to the alert router.
- Watchdog every minute: spend or call rate vs normal; fires the cut-off.

## Notes
- Dependabot's cooldown does not apply to security updates. Enforce the 7-day security wait with pnpm's minimum release age setting (check the exact setting for your pnpm version) and in the monthly script.
- Secret scanning on private repos: run gitleaks in GitHub Actions on every pull request.
