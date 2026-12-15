# PPC Pacing Tool: agreed scope (grill playback, 15 Dec 2026)

## Sources and precedence
- Build scope = prototype v5 + settings doc, including everything tagged CO (Austin adds CO items at no charge). SOW ACs are rewritten as checkable twins where a CO changes them (AC-04, AC-05, AC-07, new HubSpot ACs).
- Every ticket traces to AC IDs, SOW deliverables (D1–D16) and named workflows. Prototype is the design/logic reference; build fresh; simplify where cleaner, flagged in the ticket, as long as every AC and workflow step is met.
- Build for the 6 pilot clients the same way as for all 67. No date pressure.

## Stack
Next.js + TypeScript on Vercel Pro (Sydney); Supabase Pro (Sydney) for Postgres + Google sign-in; OpenRouter as the single AI door (Haiku-class default, Sonnet selectable; model finalised later); Slack Bolt, one Slack app for the suite; Sentry free. Repo built under Transpera's GitHub, transferred to Aperitif later.

## HubSpot (source of truth)
- Structure: Company = client; one deal per channel in the Performance Pipeline; tickets out of scope.
- Fields (to request from Aperitif in one combined message):
  - Deal "Performance Channel": keep, add Microsoft Ads, ChatGPT Ads, Pinterest Ads, Reddit Ads; retire "Other"; required.
  - Deal "Client Channel Budget" (AUD, media only, ex fees and GST). Amount stays the retainer.
  - Deal "PPC status": Active / Paused / Offboarding / Ended.
  - Company "Client Total Budget" (editable, not a rollup).
  - Split the 2 combined deals (Bargain Car Rentals Meta+TikTok, Leaselab Bing+ChatGPT).
  - Ask for a Pinterest and a Reddit client for testing.
- Sync: webhooks on the new developer platform (near-instant) + 15-min reconcile safety net + nightly full reconcile.
- Client total and channel budgets both editable in HubSpot and the app, synced both ways. When channel budgets don't add up to the client total, the AM is pinged to investigate; pacing runs on channel budgets.
- HubSpot holds the normal monthly budget only; Extras and dated lines live in the app.
- Fail-safes: app writes only the two budget fields; only from a deliberate save with a reason and a retyped amount (every budget save, paste blocked; big changes also need "client approved"); blocked if HubSpot changed since the form opened; every write read back and logged; out-of-sync alerts; Admin switch "HubSpot write-back off" (off during pilot).
- New clients come from HubSpot (Performance Pipeline + channel set + PPC status). The app suggests the Windsor account(s) for each channel deal; a human confirms; mapping lives in the app only.
- Ended channels / clients move to an always-collapsed "Not active" list; history kept; Paused gets no alerts.

## Core (SOW D1–D12, as updated by the prototype)
Windsor daily load 6:00 + 2-day reload + data checks; client/account register and mapping; budget register with dated lines and Extras (flight-aware forecast); pacing engine and statuses; pacing alerts; KPI alerts with client types/templates and baseline-only mode; winners (peer rules, brand excluded); budget suggestions (with the lifetime-budget fix); Slack 9:00 summary (weekdays, Monday weekend-recap toggle), AM threads, immediate alerts, budget-alerts channel, escalation to Sophie and Wendlley (until Joe nominates); /pacing, /performance, /pacing refresh, /pacing ask; dashboard screens per prototype; settings G/B/C/CC with history and one-click restore; roles Viewer/Editor/Admin checked on the server.
- Prototype UX fixes: actual spend shown combined (layers are plan only); open critical alerts repeat in the AM thread each morning, "Mark known" stops repeats; board/sidebar counts use the same filter; System health redesigned as the maintenance health panel.
- Mute alerts until a date: in. Quiet hours, per-channel lock, month-end nudge, campaign linking, winner outcome tracking: out.

## Maintenance (D13, D14, package v1.0)
- In-app: runs and error records, job check-ins, data checks, AI wrapper with daily cap (US$0.50, warn 80%, key cap US$1.50), loop fail-safes, test mode, settings history, report form, standard alert layout, cut-off (type CUT OFF), roles and sign-in log, key register, backups with outside copy, capacity warnings. Foundation parts first, the rest as features need them.
- Shared services (separate repo, Cloudflare): alert router, Sentry poller, watchdog, Slack SOP helper. No shared suite health page; each build has its own health screen; alerts go to one shared Slack channel.
- Daily checks run in the app's own scheduled jobs; weekly tests and scans in GitHub Actions; the Claude scheduled task is fired only when a check finds something. Smoke test of that fire in the setup ticket; no separate trial.
- People: Joe Romeo system owner (nominates others later). Severity: Critical = no data or wrong pacing figures; High = Slack summary/immediate alerts or HubSpot sync failing; Medium = one channel stale, a command failing, a screen erroring with a workaround; Low = wording or layout.
- kit/ copied into the repo; config, registers and acceptance criteria filled from these answers.

## Pilot
Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI, White & Co. (Google, Meta, Bing, LinkedIn, TikTok, ChatGPT). Pinterest and Reddit by seeded data until a real client is added. Main test focus: HubSpot connection and Windsor loads. Slack testing in a channel Austin names, then production.

## Out of scope
AI diagnosis (phase 2), any write to ad platforms (phase 3), HubSpot tickets, intraday checks, client-facing reports, shared suite health page.

## Next
1. Draft one message to Aperitif with every HubSpot change and the reasons.
2. Create the repo, run setup-matt-pocock-skills (GitHub issues), write acceptance-criteria.md, then break the work into tickets with to-tickets.
