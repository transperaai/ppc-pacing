# Aperitif PPC Pacing Tool: clickable prototype (v5)

Design prototype for SOW-2026-APE002 (Transpera AI for Aperitif). It is a single self-contained HTML page with sample data. It is a design reference for the real build, not the build itself: there is no server, no real Windsor.ai, HubSpot or Slack, and state lives in memory (Reset demo data in the side menu).

Status at handover, 12 Dec 2026: every screen redesigned except System health (to be redesigned later). Slack preview and Prototype notes are prototype-only and won't be in the app.

## Folder

```
prototype/index.html     the built page; open it in a browser
source/                  what the page is built from
  00-head.html           <head> and all CSS (newer blocks are appended at the end)
  00p-phone.html         phone layout CSS (max-width 640px)
  01-body.html           page shell markup
  js/NN-name.js          app code, concatenated in file-name order
  build.sh               rebuilds prototype/index.html
tests/                   Playwright checks (Python)
docs/
  PPC-Pacing-Settings-and-Channels.md   settings inventory, rules, screens, acceptance check
  workflows.html                        workflows, notification matrix, screens list
  source/                               SOW, build decisions, vision, extracted SOW text
```

## Build and test

```
bash source/build.sh                  # writes prototype/index.html
pip install playwright && playwright install chromium
cd tests && python3 walk.py           # each test prints PASS/FAIL lines
```

Main tests: `walk.py`, `walk2.py` (end-to-end walkthroughs), `smoke.py`, `settings_v2.py`, `team_v2.py`, `new_client.py`, `archive.py`, `merged_kpis.py`, `merged_activity.py`, `merged_campaigns.py`, `phone.py` and `phone_all.py` (every screen and panel at 390 and 360 px, no sideways scrolling; `python3 phone_all.py 360`). Screenshots go to `/tmp/ppc-shots`. `kitroute.py` only matters inside the original sandbox (local fonts); elsewhere it does nothing.

## How the code is organised

- One IIFE. Files are concatenated in name order, and **later files override earlier ones**: a later `function x()` replaces an earlier one, and later `ROUTES.x`, `ACT[...]`, `CHG[...]`, `INP[...]` assignments win. The redesigns are files 34 to 48, layered over the original 01 to 33. The old code they replace is still there but unused; it can be deleted during the build.
- `S` is the state (`02-data.js` seeds it). `UI` holds view state. `ROUTES[name]` returns the HTML for `#name`. Event delegation: `data-act` → `ACT`, `data-chg` → `CHG`, `data-inp` → `INP`.
- Helpers: `render()`, `bump()` (invalidate caches), `logChange({...})` (change log), `toast()`, `openModal({title, drawer:true, body, foot, onMount})` (`drawer:true` panels are styled as centred pop-ups at the end of `00-head.html`; panels add class `fp`), `gate('Editor')` / `can('Admin')` (roles), `setSetting(scope, target, key, value)` (scopes G, B, C, CC).
- Engine (`04-engine.js`): pacing, forecast, `alerts()` (cached), `hsResolve` / `hsNeedsConfirm` / `bigJump` for HubSpot budget changes.
- Test hooks: `window.__proto` = { state(), alerts(), pacing, perfEval, render, UI, ... }.

## Screens (side menu)

Workspace: Pacing board (Pacing | Budgets views) · Budget changes · Winners · KPI targets · Alerts log · Change log.
Admin: Settings · Team · Clients & accounts · System health (old design) · Slack preview and Prototype notes (prototype only).
Client page tabs: Plan & pacing · Campaigns · KPIs · Activity · Settings (that client's overrides).

## Decisions made in the design sessions

The full list with reasons is in `docs/PPC-Pacing-Settings-and-Channels.md` (section 18a for screens and the acceptance check at the end). The ones most likely to come up:

- **Budget source:** HubSpot is the source of truth; budgets can also be edited in the app. Small HubSpot changes apply automatically with an FYI in Slack; big ones (per size band, % and $ both reached) wait for confirmation on Budget changes. Conflicts were dropped. A reason is required for every change.
- **Mid-month changes:** spend so far is kept; the rest is spread over the remaining days, across a channel's dated budget lines (D3). Extras are named, temporary amounts on top.
- **KPI alerts:** a channel KPI off target for the set number of days in a row. Every count in the app uses this one rule. Overall (all-channel) KPIs show on the client page but aren't alerts.
- **Settings:** normal values and size bands on the Settings page; client and channel exceptions on the client's Settings tab; Settings → Overrides lists them all.
- **New clients:** Windsor.ai and HubSpot don't know about each other. A new Windsor account lands in Needs mapping; if no client matches, "Add as new client" creates the client and links its HubSpot company (found by name) so the budget can be read.
- **Archiving clients:** Admin only, with a reason. The client leaves every list, alerts and Slack; its ad accounts are unmapped and ignored; history is kept; Restore brings it all back.
- **Winners:** no outcome tracking in Build 1.
- **Lists:** one row per item, same height, header row, Edit/View at the end opening a centred pop-up (no side drawers); no sideways scrolling anywhere.

## Open questions for the build

- HubSpot company names vs ad account names: close enough for name matching when adding a client?
- Budget lines (periods) changed mid-month: confirm the sharing rule with the PPC consultants.
- System health: redesign still to do.
- Phone layout: checked for overflow and readability, not yet reviewed by the team.
