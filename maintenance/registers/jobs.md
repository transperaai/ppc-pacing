# Job register
Every scheduled job, including the kit's own checks and the watchdog. Each job writes a start and a finish record to the runs table.

| Job | Schedule | Must finish by | Max run time | Records expected per run | Safe to run twice? |
| --- | --- | --- | --- | --- | --- |
| windsor-daily-load | Vercel Cron 19:00 UTC daily (06:00 Melbourne summer, 05:00 winter); Admin "run now" on System health | 07:00 | 45 min (route limit 300 s) | ≥ 1 row per linked account; any client channel with no data marks the run failed | yes (upsert by account + day + level + entity) |
| pacing-calc | after windsor-daily-load | 07:15 | 10 min | 1 result per active client-channel | yes |
| immediate-alerts | after pacing-calc | 07:20 | 5 min | 0+ | yes (dedupe by alert key) |
| slack-summary | weekdays 09:00 Melbourne (setting) | 09:10 | 5 min | 1 summary + 1 thread per AM with items | no (guarded by date key) |
| winners-scan | Monday after pacing-calc | 07:30 | 15 min | 0+ | yes |
| hubspot-poll ("HubSpot 15-minute check", ticket #4) | every 15 min (Vercel cron, production) | +10 min | 60 s | ≥ 1 deal read while the app has clients (0 then = failed) | yes (diff-based, one sync at a time) |
| hubspot-webhook ("HubSpot webhook", ticket #4) | on each HubSpot change | seconds | 60 s | 0+ changes (0 = a repeat delivery) | yes (diff-based) |
| hubspot-reconcile | nightly 02:00 Melbourne | 03:00 | 20 min | 1 check per active client and channel deal | yes |
| month-rollover | 1st of month 00:05 Melbourne | 01:00 | 10 min | 1 per active channel | yes |
| maintenance-daily | daily 07:00 | 07:30 | 15 min | n/a | yes |
| maintenance-weekly | weekly (Monday) | | | n/a | yes |
| maintenance-monthly | monthly | | | n/a | yes |
| maintenance-quarterly | quarterly | | | n/a | yes |
| test-load (fake data) | on demand, Admin on System health | n/a | seconds | 1 per seeded client channel (0 when the empty response is chosen, which is marked failed) | yes (writes only its run row) |
| backup-check (ticket #23) | GitHub Actions "Backups", daily 20:30 UTC (07:30 Melbourne summer) | 08:00 | 5 min | 1 result in health_checks ("backups") | yes |
| weekly-copy and restore-test (ticket #23) | GitHub Actions "Backups", Sunday 16:00 UTC | Sunday 06:00 | 30 min | 1 artifact; 1 result each ("weekly_copy", "restore_test") | yes (restore uses a throwaway schema) |
| tests-on-main (ticket #23) | GitHub Actions "CI", every push to main | n/a | 15 min | 1 result in health_checks ("tests") | yes |
| watchdog (ticket #25) | every minute, Cloudflare Worker `aperitif-alert-router` (shared services) | n/a | seconds | 1 verdict per build, live and test (`GET /v1/watchdog` on the router) | yes (fires once until readings are back to normal; never switches anything on) |
| sentry-poller (ticket #25) | every 5 min, same Worker | n/a | seconds | 1 poll per build, live (production) and test (preview, development) | yes (each Sentry issue posts once as new, once more if it comes back) |
