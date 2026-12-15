# Ticket breakdown (draft for approval, 15 Dec 2026)

Tracer-bullet slices: each one works end to end (data, logic, screen or Slack, tests) and can be demoed on its own. Every ticket names the acceptance criteria (AC) and flows (F) it covers. Tests run against seeded cases in test mode.

| # | Ticket | Blocked by | What it delivers | Covers |
| --- | --- | --- | --- | --- |
| 1 | App skeleton, sign-in and roles | none | Next.js app on Vercel preview, Supabase, Google sign-in, Viewer/Editor/Admin checked on the server, user list. Repo rules: tests on every PR, gitleaks, Sentry with release tags, pnpm release-age wait, Dependabot | AC-12 (roles) · F-23 · A18, A19, A21, A22 |
| 2 | Records, settings history and change log | 1 | Runs table and job check-ins, error records, settings table with history and one-click restore, change log (who, when, old, new, why) with its screen | AC-12 (restore) · F-22 · A1, A2, A7, A23 |
| 3 | Test mode and seeded pilot data | 2 | One switch: fake Windsor, HubSpot and Slack responses, the 6 pilot clients plus Pinterest and Reddit seeds, separate AI budget. Every later AC test runs on it | A8 · F-29 |
| 4 | Clients from HubSpot | 3 | HubSpot app reads companies and Performance Pipeline channel deals (webhook + 15-min check), PPC Status rules at both levels, AM from the deal, Clients screen with the collapsed "Not active" list, mute until a date | AC-04 (part), AC-18 · F-01, F-04, F-05 |
| 5 | Windsor daily load: Google Ads | 3 | 6:00 load plus 2-day reload for Google Ads, data checks that stop the run, No data alert record, "out of date" labels | AC-01, AC-02, AC-03 · F-14 |
| 6 | Windsor: Meta, Microsoft, LinkedIn | 5 | Same load for three more channels, with budget conversions (Meta cents) and LinkedIn naming | AC-02 · F-14 |
| 7 | Windsor: TikTok, Pinterest, Reddit, ChatGPT ads | 5 | The last four channels, with the ChatGPT no-budget fallback | AC-02 · F-14 |
| 8 | Link Windsor accounts to channel deals | 4, 5 | Needs linking screen: suggested matches, human confirm, two accounts on one deal summed, Unmapped, "Budget but nothing to pace", "Needs setup" | AC-04 · F-01, F-02, F-03 |
| 9 | Pacing engine and pacing board | 8 | Straight-line expected spend, dated lines, mid-month change, 7-day forecast, statuses; pacing board and client page Plan & pacing tab (combined actual spend) | AC-05 (core), AC-06 (statuses) · F-14, F-24 |
| 10 | Alerts engine and Alerts log | 9 | Pacing alerts with reference IDs, open / known / closed, routing per A3, repeats of open critical alerts until marked known, mute honoured, Alerts log screen, counts consistent on board and sidebar | AC-06, AC-18 (alerts) · F-15 |
| 11 | Alert router and Slack app (shared services repo) | 1 | Cloudflare alert router: four-line layout, IDs, dedupe, open-alerts list, posting to Slack; the one Slack app installed | A14 · F-15, F-25 |
| 12 | Slack: immediate alerts, 9:00 summary, AM threads | 10, 11 | Immediate alerts tagging the AM, weekday summary, one thread per AM, Monday weekend-recap toggle, links to matching views | AC-10 · F-15, F-16 |
| 13 | Edit budget in the app with HubSpot write-back | 4, 9 | Edit budget (whole client, one channel, dated lines), reason plus retyped amount on every save, "client approved" on big changes, stale-form block, write and read-back, log, write-back off switch | AC-15 · F-06, F-09, F-10 |
| 14 | HubSpot budget changes: apply or hold | 12, 13 | Size bands, small changes applied with FYI, big changes held on Budget changes with confirm or keep old, 24 h escalation and 3-day reminders, budget-alerts channel, no echo loop | AC-16 · F-07 |
| 15 | Budget mismatch and nightly reconcile | 13 | Client total vs channel sum mismatch alert, both figures on the client page, nightly reconcile with out-of-sync alerts | AC-17, AC-19 · F-08, F-09 |
| 16 | Flights: Extras and month rollover | 9 | Flight planner (add or edit Extras with friction), stacked expected line, Extra-ended line, rest of month on normal budget, 1st-of-month rollover and Budget missing | AC-05 (flights), AC-06 (budget missing) · F-11, F-12 |
| 17 | KPI alerts and KPI targets | 9, 10 | KPI targets screen with progress, client-type templates, baseline-only KPIs, the KPI rule engine, KPI alerts in the AM thread | AC-07 · F-17, F-18 |
| 18 | Winners scan | 6, 7, 12 | Monday scan with peer rules, brand exclusion, PMax at campaign level, Winners page, badges, Monday thread lines | AC-08 · F-19 |
| 19 | Budget suggestions and Campaigns tab | 6, 7, 9 | Campaign / ad set / ad drill-down with current and suggested daily budgets, lifetime-budget fix, shared budgets | AC-09 · F-20 |
| 20 | Slack commands | 12, 17 | /pacing and /performance (all, client, AM, misspellings), /pacing refresh one client at a time | AC-11 (commands) · F-21 |
| 21 | AI wrapper and /pacing ask | 20 | One AI door through OpenRouter, US$0.50 daily cap with 80% warning, cost log, loop fail-safes, AI run records, fixed read-only queries, every figure checked by code before sending | AC-11 (questions), AC-13 (AI cap, loop) · F-21 · A4, A5, A6, A12 |
| 22 | Settings and Team screens | 2, 9 | Settings in 6 groups, size bands, overrides list, client Settings tab, Team screen with role cards | AC-12 · F-22, F-23 |
| 23 | System health, report form and cut-off | 2, 11 | Health panel (green, amber, red), report-a-problem button with REQ IDs, paused flag, cut-off (type CUT OFF) that signs out and disables keys, backups with outside copy and restore script, capacity warnings | AC-13 · F-26, F-28 · A10, A13, A17, A20, A24 |
| 24 | Maintenance checks and Claude task | 11, 23 | Daily checks in the app's jobs, weekly tests and scans in GitHub Actions, Claude scheduled task fired only on findings, smoke test of the fire | A2, A9 · F-25 |
| 25 | Sentry poller, watchdog and SOP helper (shared services repo) | 11, 23 | Poller every 5 to 10 min, watchdog firing the cut-off on runaway AI spend, Slack SOP helper answering from Notion | AC-13 (watchdog) · F-27, F-28 |
| 26 | Budget sheet import (only if Joe wants it) | 13 | Upload the pacing sheets, preview matches and problems, write to HubSpot after confirm | F-13 |
| 27 | Handover pack | all | Runbook, SOPs from the feature register, UAT checklist, acceptance drill, training notes | AC-14 |
