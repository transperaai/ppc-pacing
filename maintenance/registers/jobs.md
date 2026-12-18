# Job register
Every scheduled job, including the kit's own checks and the watchdog. Each job writes a start and a finish record to the runs table.

The 7:00 daily checks hold the jobs named in quotes to account (ticket #24; the same list is `JOB_REGISTER` in `src/lib/maintenance/daily-checks.ts`, and a test keeps the two in step): each must have started inside its window, its latest run must not have failed, and it must not still be running past its maximum run time. HubSpot jobs are skipped while HubSpot isn't connected; in test mode only the morning load is checked, against the previous daily check.

| Job | Schedule | Must finish by | Max run time | Records expected per run | Safe to run twice? |
| --- | --- | --- | --- | --- | --- |
| windsor-daily-load ("Windsor daily load"; checked: started in the last 25 h) | Vercel Cron 19:00 UTC daily (06:00 Melbourne summer, 05:00 winter); Admin "run now" on System health | 07:00 | 45 min (route limit 300 s) | ≥ 1 row per linked account; any client channel with no data marks the run failed | yes (upsert by account + day + level + entity) |
| pacing-calc | after windsor-daily-load | 07:15 | 10 min | 1 result per active client-channel | yes |
| immediate-alerts | after pacing-calc | 07:20 | 5 min | 0+ | yes (dedupe by alert key) |
| slack-summary | weekdays 09:00 Melbourne (setting) | 09:10 | 5 min | 1 summary + 1 thread per AM with items | no (guarded by date key) |
| winners-scan | Monday after pacing-calc | 07:30 | 15 min | 0+ | yes |
| hubspot-poll ("HubSpot 15-minute check", ticket #4; checked: started in the last hour) | every 15 min (Vercel cron, production) | +10 min | 60 s | ≥ 1 deal read while the app has clients (0 then = failed) | yes (diff-based, one sync at a time) |
| hubspot-webhook ("HubSpot webhook", ticket #4) | on each HubSpot change | seconds | 60 s | 0+ changes (0 = a repeat delivery) | yes (diff-based) |
| hubspot-reconcile ("Nightly HubSpot reconcile"; checked: started in the last 26 h) | nightly 02:00 Melbourne | 03:00 | 20 min | 1 check per active client and channel deal | yes |
| month-rollover | 1st of month 00:05 Melbourne | 01:00 | 10 min | 1 per active channel | yes |
| maintenance-daily ("Maintenance daily checks", ticket #24) | Vercel Cron 20:00 UTC daily (07:00 Melbourne summer, 06:00 winter); Admin "Run the 7:00 checks now" on System health | 07:30 | 2 min | 0 records on a clean day; 1 per finding; result in health_checks ("maintenance_daily") | yes (each run with findings has its own MNT reference) |
| maintenance-weekly (ticket #24) | GitHub Actions "Maintenance weekly", Sunday 20:00 UTC (Monday 07:00 Melbourne summer) | Monday 08:00 | 20 min | 1 result in health_checks ("maintenance_weekly") | yes |
| maintenance-smoke-test (ticket #24) | GitHub Actions "Maintenance smoke test", on demand and the 1st of each month | minutes | 2 min | 1 message from the Claude task in the alerts channel | yes |
| maintenance-post (ticket #24) | GitHub Actions "Maintenance post", started by the Claude maintenance task (one run per message) | minutes | 1 min | 1 message through the alert router, sent with GitHub's identity token | yes |
| maintenance-watch (ticket #24) | GitHub Actions "Maintenance watch", daily 21:30 UTC (08:30 Melbourne summer) | 09:00 | 1 min | Silent if the daily checks ran within 26 hours and reached Slack, and the weekly checks within 8 days; otherwise 1 WATCH-<date> alert | yes |
| maintenance-monthly | monthly | | | n/a | yes |
| maintenance-quarterly | quarterly | | | n/a | yes |
| test-load (fake data) | on demand, Admin on System health | n/a | seconds | 1 per seeded client channel (0 when the empty response is chosen, which is marked failed) | yes (writes only its run row) |
| backup-check (ticket #23) | GitHub Actions "Backups", daily 20:30 UTC (07:30 Melbourne summer) | 08:00 | 5 min | 1 result in health_checks ("backups") | yes |
| weekly-copy and restore-test (ticket #23) | GitHub Actions "Backups", Sunday 16:00 UTC | Sunday 06:00 | 30 min | 1 artifact; 1 result each ("weekly_copy", "restore_test") | yes (restore uses a throwaway schema) |
| tests-on-main (ticket #23) | GitHub Actions "CI", every push to main | n/a | 15 min | 1 result in health_checks ("tests") | yes |
| watchdog (ticket #25) | every minute, Cloudflare Worker `aperitif-alert-router` (shared services) | n/a | seconds | 1 verdict per build, live and test (`GET /v1/watchdog` on the router) | yes (fires once until readings are back to normal; never switches anything on) |
| sentry-poller (ticket #25) | every 5 min, same Worker | n/a | seconds | 1 poll per build, live (production) and test (preview, development) | yes (each Sentry issue posts once as new, once more if it comes back) |
| hubspot-upload | GitHub Actions "HubSpot app upload", on a push to main that changes `hubspot/`, or by hand | n/a | 5 min | 1 HubSpot project build in Aperitif's portal (none without the secrets) | yes (each upload is a new build of the same project) |
