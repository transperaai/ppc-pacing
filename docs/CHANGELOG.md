# Changelog: Aperitif PPC Pacing Tool

Newest first. Every code change adds a line. Settings changes are copied in automatically from the settings history, in their own list.

## Code changes
| Date | What changed | Why | Brief or alert | Pull request |
| --- | --- | --- | --- | --- |
| 2026-12-16 | Windsor daily load adds TikTok, Pinterest, Reddit and ChatGPT ads, so all eight channels load: each channel's own fields, budgets at campaign (CBO) or ad group, daily or lifetime with a per-day equivalent over the flight, Reddit's micros converted, TikTok Smart+ read at campaign level, Pinterest ads as promoted Pins; ChatGPT ads with no spend limit paces on the HubSpot budget only and shows suggestions as not available | Ticket #7 (AC-02, AC-03, AC-09 fallback, F-14, F-20) | #7 | |
| 2026-12-16 | Windsor daily load adds Meta, Microsoft and LinkedIn: each channel's own fields and level names (LinkedIn's Campaign and Ad set), Meta budgets converted from cents, daily or lifetime at campaign or ad set, Microsoft shared budgets counted once, frequency and impression share lost to budget; one channel failing leaves the others loading | Ticket #6 (AC-02, AC-03, F-14) | #6 | stacked on #34 |
| 2026-12-16 | Windsor daily load for Google Ads: 6:00 load of yesterday plus 2 days (campaigns, ad groups, ads), data checks (empty, missing fields, over-quota placeholder, missing or stale account, failed connection), one No data alert per client channel tagging the AM in Slack, "out of date" labels on the board, client page and summary, currency mismatch flagged "Needs setup: currency"; new client page | Ticket #5 (AC-01, AC-02, AC-03, F-14) | #5 | |
| 2026-12-16 | Clients from HubSpot: webhook and 15-minute check bring in companies with Performance Pipeline deals; PPC Status at both levels, Needs setup, Removed in HubSpot, merges, AM from deals (or company owner by setting); Clients screen with Mine/All, status filter, search and a collapsed Not active list; client page with history; mute alerts until a date; Test HubSpot page (fake portal, dropped webhooks); summary threads per AM; HubSpot app files in `hubspot/`; Collapsible added to the kit | Ticket #4 (AC-04 part, AC-18, F-01, F-04, F-05) | #4 | |
| 2026-12-16 | Design system: warm modern look (ivory, burgundy, coral) in light and dark, base components, sidebar and top bar shell, preview-only Design kit page for Admins; sign-in, Team, Change log, Settings and System health restyled | Austin's design review (direction C); later tickets build on the kit | #31 | #32 |
| 2026-12-16 | PR template, CLAUDE.md and ticket specs: every ticket opens with a plain-English "What was built" | Austin asked, so QA knows which part of the vision is being tested | #2 | |
| 2026-12-16 | Settings with four scopes (normal, size band, client, client + channel) and where each value comes from; every change logged with who, when, old, new and why; one-click restore; Change log screen with App/HubSpot/System filters; runs record where an empty load is a failure; errors to Sentry with masked input; 8 seeded test clients | Ticket #2 (AC-12 settings and restore, F-22, F-25, A1, A2, A7, A23) | #2 | |
| 2026-12-15 | Runbook: handover steps to move Google sign-in, Supabase, repo, Vercel and Sentry to Aperitif's accounts | Everything is built on Transpera's accounts until handover | #1 | |
| 2026-12-15 | App skeleton: Google sign-in limited to the allowed domain and invited people, Viewer/Editor/Admin checked on the server, sign-in log, deactivate signs out within a minute, minimal Team screen, CI tests and gitleaks scan, Sentry release per deploy | Ticket #1 (AC-12 roles, F-23, A18, A19, A21, A22) | #1 | |

## Settings changes
| Date | Setting | Old | New | Changed by |
| --- | --- | --- | --- | --- |
