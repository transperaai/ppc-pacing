# PPC Pacing Tool: source review notes (15 Dec 2026)

Sources read: Vision PDF (7 Dec), SOW-2026-APE002 + Annex A (D1–D16, AC-01–AC-12), Build Decisions Summary (12 Nov),
prototype v5 (README, settings inventory, workflows.html, screens), maintenance package v1.0 (SPEC, WORKSHEET, kit, shared services).

## Precedence (per Austin, 15 Dec)
Prototype v5 + its settings doc are newer than the SOW where they conflict. Every ticket must trace to an AC and a workflow.

## SOW vs prototype conflicts (all tagged CO in the settings doc)
1. HubSpot two-way budget sync is the source of truth (SOW: in-app register + one-off sheet import). Brings big/small change rules, size bands, Budget changes screen, escalation, budget-alerts channel, write-back, out-of-sync alerts.
2. Flights: BAU + named Extras, reasons, flight-aware forecast (SOW D4: 7-day average forecast). AC-05 worked calcs must change.
3. Winners peer comparison (campaign vs channel ex-brand, ad set vs campaign, ad vs ad set; ad min 5 conv/$250). AC-07.
4. Client types (KPI templates), baseline-only KPIs, setup progress.
5. Editable alert routing per type.
6. Archive/restore clients, add-client-from-unmapped-account with HubSpot company match.

## Maintenance package implications
- First Aperitif build → shared services must be built (alert router, Sentry poller, watchdog, Slack SOP helper, suite health page) on Cloudflare Workers.
- Starter app components A1–A25 built first (records module, AI wrapper with spend limits, fail-safes, cut-off, settings, test mode, dashboard, report form, repo rules).
- kit/ copied to repo root; config, registers, acceptance-criteria filled from the worksheet.
- Assumptions-to-prove trial (Claude scheduled task reachability etc.) before first real build.
- Running costs in the vision omit Sentry, OpenRouter, Cloudflare, Claude plan, Notion.

## Prototype UX flags
- Client page splits actual spend between normal budget and Extras ("est.") although campaign linking is out of core scope: the split is invented.
- Budget changes live in two places (Edit budget for lines, Flight planner for Extras/periods) — check consultants understand which to use.
- Board header "0 budget changes waiting" vs sidebar badge 2 (Mine vs All filter mismatch).
- No re-ping/escalation for open critical pacing alerts (open question in workflows).
- System health screen not redesigned; must merge with maintenance A10 health panel.
- Prototype code is layered overrides (files 34–48 override 01–33): design reference only, not a code base to port.

## Risks
- Windsor Standard = 7 sources / 75 accounts; 8 channels and 67 clients likely exceed it.
- ChatGPT ads connector schema unconfirmed (budget fields).
- Timeline: build 14–22 Dec + from 6 Jan, pilot 7–11 Jan, UAT 12 Jan.
