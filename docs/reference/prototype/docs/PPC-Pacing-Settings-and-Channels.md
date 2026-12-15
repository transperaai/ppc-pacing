# Aperitif PPC Pacing Tool: settings inventory and channel data levels

Status: draft for build, updated 12 Dec 2026 (prototype v5). Source of truth for scope is SOW-2026-APE002 plus the change order agreed after it.

**Tags**
- `Nice to have`: only if time allows, not in core build.
- `SOW`: in the signed statement of work (phase 1).
- `CO`: agreed after the SOW, goes in the change order.
- `Proposed`: suggested, not yet agreed.

**Scope (where a setting can be set)**
- `G` global
- `B` client-size band
- `C` client
- `CC` client + channel
- `U` user

**Override order:** G → B → C → CC. The most specific value wins. Normal values (G) and size bands (B) are set on the Settings page. Client and client + channel values (C, CC) are set on the client's own **Settings tab**, which shows the normal value next to each. Settings → Overrides lists every exception in one place.

**Change history:** every settings change is logged (who, when, old, new) and can be restored in one click (SOW D12).

---

## 1. Data and schedule

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Data load time | 06:00 Australia/Melbourne | G | Admin | SOW |
| Previous days reloaded (late corrections) | 2 | G | Admin | SOW |
| Stale-data threshold | 30 hours | G | Admin | SOW |
| Channels enabled (Google Ads, Meta, Microsoft, LinkedIn, TikTok, Pinterest, Reddit, ChatGPT ads) | All on | G | Admin | SOW |
| `/pacing refresh` limit | 1 client at a time | G | Admin | SOW |
| Summary days | Weekdays | G | Admin | Proposed |

## 2. Pacing thresholds

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| On-track band, lower | −10% vs expected | G/B/C/CC | Admin (G/B), Editor (C/CC) | SOW |
| On-track band, upper | +5% | G/B/C/CC | as above | SOW |
| Underpacing to | −25% (below that = critical underpacing) | G/B/C/CC | as above | SOW |
| Overpacing to | +15% (above that = critical overspend) | G/B/C/CC | as above | SOW |
| Critical overspend on forecast | Forecast > 110% of budget | G/B/C/CC | as above | SOW |
| Forecast window | Last 7 days' average | G | Admin | SOW |
| Spend-stopped lookback | Spent in previous 3 days, none yesterday, budget left | G | Admin | SOW |
| Budget-missing check on day 1 | On | G | Admin | SOW |
| Spend-with-no-budget alert | On | G | Admin | SOW |
| Unmapped-account alert | On | G | Admin | SOW |

Expected spend is a straight line within each flight. A mid-month change keeps earlier spend and spreads the remainder over the remaining days.

## 3. Alert routing (per alert type)

Options for each type: `Immediate` / `9:00 summary` / `Dashboard only` / `Off`. Also per type: tag account manager (y/n) and Slack channel.

| Alert type | Default routing | Tag AM | Channel | Tag |
|---|---|---|---|---|
| Critical overspend | Immediate | Yes | Pacing | SOW |
| Spend stopped | Immediate | Yes | Pacing | SOW |
| No data | Immediate | Yes | Pacing | SOW |
| Spend with no budget | Immediate | Yes | Pacing | SOW |
| Underpacing | Summary + AM thread | In thread | Pacing | SOW |
| Critical underpacing | AM thread, highlighted | In thread | Pacing | SOW |
| Overpacing | Summary + AM thread | In thread | Pacing | SOW |
| Unmapped account | Summary until mapped | No | Pacing | SOW |
| Budget missing (day 1) | Summary | No | Pacing | SOW |
| Performance alert | AM thread | In thread | Pacing | SOW |
| Winner (Mondays) | AM thread | In thread | Pacing | SOW |
| Big HubSpot change waiting for confirmation | Immediate | Yes | Budget alerts | CO |
| Small HubSpot change applied automatically (FYI) | Immediate | Yes | Budget alerts | CO |
| Budget out of sync / HubSpot write failed | Immediate | Yes | Budget alerts | CO |
| Escalation (unconfirmed change) | Immediate | Escalation contacts | Budget alerts | CO |
| Confirmed budget change | 9:00 summary line | No | Pacing | CO |

Making routing editable per type is `CO` (the SOW fixes routing).

**Rules**
- One alert per issue, kept open until resolved.
- Open budget-change alerts are re-pinged on the re-ping cadence (section 8).
- Every alert has a reference ID and a link to the matching dashboard view.

## 4. Performance alerts (per client + channel)

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| KPI on/off: CPA, ROAS, CPM, CPC, CTR, conversions, conversion rate, conversion value, impression share lost to budget (Google, Microsoft), frequency (Meta, LinkedIn, Pinterest, Reddit) | All off until set | CC | Editor | SOW |
| Target per KPI | None (no target = no alert) | CC | Editor | SOW |
| Threshold | 20% worse | G/CC | Editor | SOW |
| Compare against | Target and previous-weeks average | G/CC | Editor | SOW |
| Baseline length | 4 weeks | G/CC | Editor | SOW |
| Days in a row | 2 | G/CC | Editor | SOW |
| Measurement window | 7 days | G/CC | Editor | SOW |
| Minimum volume | 10 conversions (1,000 impressions for CTR, CPM) | G/CC | Editor | SOW |
| Main KPI (used by winners scan) | Set per client + channel | CC | Editor | SOW |

**Client types** (Settings, Admin, CO): one table that replaces separate KPI templates.

| Setting | Default |
|---|---|
| Type name | Lead gen / Ecommerce / Awareness; custom types can be added |
| Default main KPI | Lead gen → CPA; Ecommerce → ROAS; Awareness → CPM |
| KPIs switched on by default | Lead gen: CPA, Conversions, Conv. rate, CTR. Ecommerce: ROAS, Conv. value, CPA. Awareness: CPM, CTR, Frequency |

- A client's main KPI is the one chosen on the KPI targets screen. If none is chosen, its type's default main KPI applies.
- The main KPI drives the client page's "Main KPI" card and the winners scan.
- Changes are logged and can be restored.

**KPI targets screen** (SOW D6/D11, redesigned 11 Dec 2026). Purpose: get every client set up, then keep targets current. Targets are per client + channel, because a target like CPA only means something for that client.
- Progress bar: "N of 67 clients complete". A client is **Complete** when every channel it runs has a main KPI; otherwise **Incomplete**.
- Tabs: Incomplete / Complete / All. Filter by owner (AM) and search.
- Table columns: Client (channel icons under the name; a greyed icon = that channel has no main KPI) · Owner · Type · Main KPI (overall main KPI and its target, or "vs 4-wk" if no target) · Channels ("2 of 4" set, amber when some are missing) · Status (Complete / Incomplete) · **Set up** (opens on the first missing channel) or **Edit**.
- Bulk: tick clients, then **Apply client type template**. Fills missing main KPIs and switches on the type's KPIs; existing targets are kept. Preview and a reason are required.
- **Edit pop-up** (pop-up): client type (changing it asks to confirm), tabs Overall + one per channel (amber dot = no KPIs yet). Each row: KPI, "Main" tag or "Make main", current value, target. ✕ on a channel tab turns that KPI off for that channel only; on Overall it removes it for every channel. Empty channel: "Use {type} defaults". Alert rules under a details toggle. Reason required to save.

**Keeping setup light**

| Feature | Detail | Tag |
|---|---|---|
| KPI templates | e.g. Lead gen (CPA, conversions, CVR, CTR), Ecommerce (ROAS, conversion value, CPA), Awareness (CPM, CTR, frequency). Applying one switches those KPIs on with default thresholds. Templates are editable in Settings. | Proposed |
| Baseline-only mode | A KPI can be on with no target. It then alerts only when it drifts more than 20% vs its own previous-4-weeks average, so it works with zero target-setting. | Proposed |
| Setup progress | e.g. "38 of 62 client-channels have KPIs on · 21 with targets". | Proposed |
| Pacing only | A client + channel with no KPIs on gets pacing alerts only. | SOW |

Setting and maintaining targets is Aperitif's task (SOW section 2). The 5 pilot clients need KPIs by the pilot (7 Jan).

Higher is worse for CPA, CPM, CPC, IS lost and frequency. Lower is worse for the rest.

## 5. Winners scan

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| On/off | On | G/CC | Admin/Editor | SOW |
| Scan day | Monday | G | Admin | SOW |
| Lookback | 14 days | G | Admin | SOW |
| Uplift vs client's channel average on main KPI | > 30% | G/CC | Editor | SOW |
| Minimum volume | 10 conversions or $500 spend | G/CC | Editor | SOW |
| Levels scanned | Campaign, ad set/ad group, ad | G | Admin | SOW |
| Exclude brand campaigns | On; name contains "Brand" (keyword list editable) | G/C | Admin/Editor | CO (tweak to D7) |
| Campaign: compared against | Client's channel average, excluding brand | G | Admin | CO (tweak to D7) |
| Ad set / ad group: compared against | Other ad sets in the same campaign | G | Admin | CO (tweak to D7) |
| Ad: compared against | Other ads in the same ad set | G | Admin | CO (tweak to D7) |
| Minimum volume, campaign and ad set | 10 conversions or $500 spend | G/CC | Editor | SOW |
| Minimum volume, ad | 5 conversions or $250 spend | G/CC | Editor | CO (tweak to D7) |
| Record outcome per winner | Off (left out of Build 1) | G | Admin | Nice to have |

**Notes**
- Ad-level data is available on all channels through Windsor.ai. In LinkedIn the ad level is the creative, and in Pinterest it's the pin promotion.
- Google Performance Max campaigns can only win at campaign level.
- ChatGPT ads at ad level are to be confirmed in the 18 Dec feasibility check, along with Windsor.ai's request limits for daily ad-level loads.
- If a peer group has too little volume, the scan shows no winner rather than a false one.

## 6. Budget suggestions

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| On/off | On | G/CC | Editor | SOW |
| Suggest at level | Wherever the budget sits (campaign or ad set/ad group) | CC | Editor | SOW |
| Round to nearest | $5 | G | Admin | Proposed |
| Include lifetime budgets | On (remaining ÷ days left in flight) | G | Admin | SOW |

Formula:
1. Daily needed = remaining budget ÷ days left.
2. The difference from the current total of active budgets is shared in proportion to current budgets.
3. Staff apply the suggestions in the ad platform. The System never writes to ad platforms.

## 7. Budgets

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Client monthly total | From HubSpot | C | Editor | CO |
| Channel budgets (must add up to the total) | From HubSpot | CC | Editor | SOW/CO |
| Budget lines: consecutive dated lines per channel (D3) | One line = whole month | CC | Editor | SOW |
| Extras: name, reason, dates, amount, on top of the normal budget | None | CC | Editor | CO |
| Start date of a change | Today / custom date | C/CC | Editor | CO |
| Budget type | Monthly (or lifetime) | CC | Editor | SOW |
| Channel split mode | Flexible | C | Editor | CO |
| Per-channel lock | Off | CC | Editor | Proposed |
| Include in pacing | On | CC | Editor | SOW |

Budgets are media spend only, excluding management fees and GST.

**Budget rules (CO)**
- **Three levels:** client total → channel budgets → Extras/periods. Each level must add up to the one above it.
- **One rule for every change (agreed 11 Dec 2026).** "Big change" is set per client size band (Small 100% and $1,000, Medium 75% and $3,000, Large 50% and $5,000; both must be reached).
  - **Changed in the app:** Edit budget (whole client, or one channel). Big changes need the new amount typed in. Applies straight away, written to HubSpot, logged. Nothing goes to Budget changes. A change that starts next month is written to HubSpot on the 1st.
  - **Changed in HubSpot, small:** applied automatically, logged as "Applied automatically", FYI message in the budget-alerts Slack channel tagging the AM, listed in the 9:00 summary.
  - **Changed in HubSpot, big:** held; pacing keeps the current budget. Slack alert tagging the AM; listed in Budget changes. One confirm screen: shows the change, what the monthly budget becomes, required reason, buttons "Keep $old" (writes the old value back to HubSpot) and "Confirm $new". Escalates after 24 h, then reminds every 3 days.
  - **How a HubSpot change becomes app values:** same as Edit budget. A channel change moves the monthly budget by the same amount; a monthly-only change is shared across channels in proportion. So HubSpot changes always add up and never need a manual re-split.
  - **Detection:** webhook or a check every 15 minutes.
- **Channel split:**
  - Flexible: moving money between channels is free, as long as the total is unchanged. Each move is logged and listed in the summary.
  - Locked: moving money between channels is treated as a budget change that needs confirming.
- **Mid-month changes:** spread over the remaining days from the start date; spend so far is kept. Channels with periods take the change across their remaining days. No re-split step.
- **No conflict handling:** the app writes to HubSpot within seconds, so both changing the same field before a sync is very unlikely. If it happens, the latest change wins and both are logged.
- **No echo loop:** the app's own writes are not treated as new HubSpot changes.
- **Out of sync, or a HubSpot write failed:** raise an alert. Pacing uses the last confirmed value.
- **No `/updatebudget` Slack command.** Friction is intended.

### 7a. Flights with reasons (CO, from PPC team chat 10 Dec 2026)

**What the team does today**
- Pacing is mostly budget ÷ days in the month, checked in the pacing tracker.
- Non-linear months are handled case by case in separate spreadsheets. Examples:
  - Leaselab decreases budget at the end of the year.
  - W&Co is planned week by week, with new promos during the month.
- There's no shared record, so only the AM knows the plan.

**What the app does instead**

| Feature | Detail | Tag |
|---|---|---|
| Flight name + reason | Every flight has a name and a free-text reason, e.g. "Front-loading spend in Dec until Christmas", "BAU $12k/month + $15k extra in Dec for the 2027 launch campaign". | CO |
| Increases and decreases | A flight can raise or lower the daily rate (e.g. an end-of-year wind-down). | CO |
| Week-by-week planning | A quick "split month into weeks" action in the flight planner, with an amount per week. | CO |
| Extra on top of BAU | An additive layer on top of the BAU line for a promo or launch, instead of replacing BAU for those dates. See design below. | CO |
| Commentary on every change | Optional "why" on any budget or flight change. Stored in the change log and visible to all users. | CO |
| Visible to the whole team | Any user can open any client to see the plan and the reasoning, not just the AM (Viewer role already allows this). | SOW |
| Shown in Slack | When the pacing bot reports a status inside a flight, it adds the flight name and a one-line reason, with a link to the app for detail. Example: "Saltbush Wines · Meta · Overpacing +7% · Flight: Christmas push (15–24 Dec) – front-loading until Christmas". | CO |
| Flight-aware forecast | The month-end forecast follows the flight plan, not just a straight line from the last 7 days' average. | CO (changes D4) |

**Design: BAU + Extras** (the UI calls BAU the "normal budget")

- **Structure:** channel budget = BAU + zero or more Extras.
  - BAU is the normal monthly amount. It can have its own "replace" flights (weekly plans, wind-downs).
  - An Extra is a named layer with a name, reason, amount and dates. It's spread evenly across its dates.
  - **Campaign linking: NICE TO HAVE, not in core build.** Without it, the AM keeps track of which campaigns the Extra pays for. If it's built later:
    - The Extra editor lists the client + channel's campaigns from Windsor, each with a checkbox, plus a search to tick all campaigns matching a name.
    - **Counting:** during the Extra's dates, spend on ticked campaigns counts towards the Extra and all other spend counts towards BAU. Outside the Extra's dates, everything is BAU.
    - **Pacing:** each layer gets its own expected-vs-actual and status.
    - **None ticked:** pacing falls back to the combined line.
    - **New campaigns:** if a new campaign appears on that client + channel while an Extra is running, one Slack prompt goes to the AM's thread ("Link it to Extra '2027 launch'?"), and a banner shows on the client page.
    - **Change log:** linking and unlinking are both logged.
- **Planner jobs (updated 11 Dec 2026):** "Add an Extra" and "Edit Extras". Extras may overlap each other. Normal-budget amounts are changed in Edit budget, not the planner.
- **HubSpot:** the channel field holds the full month (normal budget + Extras). Adding an Extra raises the channel budget and the client total. That makes it a budget change, so the big-change rules and the change log apply.
- **Expiry:** Extras end on their end date. Next month only BAU carries over, so on the 1st the app writes the BAU-only amount to HubSpot.
- **Pacing:**
  - The expected line is the BAU line plus the Extra line, stacked, and the status is judged on that combined line.
  - Core build: the client view shows the layers on the expected line, and actual spend is combined. Underspend at an Extra's end is the combined shortfall, labelled "combined".
  - With campaign linking (nice to have), actual spend and underspend would be split by layer.
- **Unspent Extra money stays unspent.** It is not rolled into BAU.
  - When an Extra ends, one line goes out ("Extra '2027 launch' ended · $2,140 underspent") in the 9:00 summary and the AM's thread, and it's logged.
  - From then on, pacing for the rest of the month is judged against BAU only. The shortfall isn't carried forward, so it doesn't keep triggering underpacing alerts.
  - Closed Extras stay visible on the client page, showing spent vs planned.
- **Slack:** "Norte Solar · Google Ads · On track −2% · BAU $12k + Extra: 2027 launch $15k (1–20 Dec)".

**Edit budget flow (agreed 11 Dec 2026)**
- One pop-up. First question: "What's changing?" with two options.
  - Whole client budget: type the new monthly budget. The change is shared across channels in the same proportions as now; any channel can then be adjusted. Must add up before Save.
  - One channel: pick the channel and edit its December **budget lines** (SOW D3). One line = all of December. "Change from a date" splits the line holding that date into two consecutive lines; each line has its own amount; ✕ merges a line back into the one before. Past lines are locked, and a line can't go below what was planned before today. The monthly budget moves by the channel's change; other channels stay the same. Saved lines are logged with old and new lines.
- Starts (whole client only): Today or a custom date. Future-dated changes are held in the app and written to HubSpot on that date. In One channel the dates live in the lines.
- Why is required. "The client has approved this budget" tick shows when the total changes, or when the split is locked.
- Big changes are confirmed by typing the new amount inline under that field (paste blocked).
- Mid-month changes need no manual step: spend so far is kept and the change is spread over the remaining days from the start date. For a channel with periods (e.g. a wind-down), the change is shared across the periods by how many remaining days each has; earlier days keep their old plan. There is no "re-split needed" state any more.
- Promos and launches on top are not done here; the panel links to Add an Extra in the flight planner.

**Flight planner flow (agreed 11 Dec 2026)**
- **Purpose:** record how a channel's money is spent across the month, and why. It doesn't set the monthly budget, which is done in Edit budget or HubSpot.
- **Job-based:** the user picks one of two jobs:
  1. **Add an Extra:** name, amount, dates, reason.
  2. **Edit existing:** change or remove an Extra or a dated period. Editing the normal budget opens Edit budget on that channel.
- **No separate "Change the spread" job (removed 11 Dec 2026).** Budget changes, for the whole client or one channel, are made in Edit budget, and mid-month changes spread themselves from the start date.
- **Validation:** dates must fall within the month, periods can't overlap, and the plan can't be saved until the amounts add up.
- **Preview:** shows the same per-part bars as the client page, plus an effect line, e.g. "Plan for today moves from $X to $Y".
- **A reason is REQUIRED for every change** (add, edit, remove), so the thinking behind each decision is tracked.
- **Adding an Extra saves straight away** (an Editor in the app confirms at source), with three safeguards:
  - a required tick: "The client has approved this extra spend";
  - the big-change typed check, by size band;
  - an instant FYI Slack message to the budget-alerts channel, with no action needed.
- **Period-only changes** (total unchanged) are logged and appear in the 9:00 summary.
- **Open question for the consultants:** when a channel with periods changes mid-month, is sharing the change by remaining days right, or should it go to one period?

Why it matters: the team's plan lives in the app, so pacing stops raising false under- and overspend alerts during planned non-linear months.

### 7b. Campaign budgets: where they show

Agreed with the PPC team on 10 Dec 2026.

- **Who it's for:** individual account managers reviewing their own clients' pacing. It's not for leadership or team overviews.
- **Portfolio and team views:** client × channel only, with no campaign rows.
- **Client page drill-down** (channel → campaign → ad set/ad group → ad) shows each campaign's or ad set's current platform budget:
  - read-only, from Windsor;
  - labelled with its type (daily, lifetime or shared) and the level it sits at (campaign or ad set, e.g. CBO);
  - shown next to spend and the suggested daily budget;
  - with a footer row: "Active daily budgets total $X vs $Y/day needed to land on plan".
- **Already in the SOW:** D1 loads campaign budgets, D8 makes suggestions, and D11's campaign view shows them.
- **Not built:** planning or entering budgets per campaign in the app. Campaign budgets are set in the ad platforms.

## 8. Budget-change controls

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Big-change threshold: % | Small 100%, Medium 75%, Large 50% | G/B/C | Admin | CO |
| Big-change threshold: $ floor | Small $1,000, Medium $3,000, Large $5,000 | G/B/C | Admin | CO |
| Retype required on increases | On | G/B/C | Admin | CO |
| Retype required on decreases | Off | G/B/C | Admin | CO |
| HubSpot changes needing confirmation | Only big changes (by band) | G/B/C | Admin | CO |
| Who can confirm | Any Editor | G | Admin | CO |
| Escalate after | 24 hours | G | Admin | CO |
| Escalation contacts | Head of Client Services, PPC Director (picked from Slack users) | G | Admin | CO |
| Re-ping open items every | 3 days | G | Admin | CO |
| Max re-pings | No limit | G | Admin | CO |
| Write next-month changes to HubSpot on the 1st | On | G | Admin | CO |

## 9. Client-size bands

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Bands | Small < $5k/mo; Medium $5k–$20k; Large > $20k | G | Admin | CO |
| Auto-assign band from client total | On | G | Admin | CO |
| Manual band override | Off | C | Editor | CO |
| Per-band overrides for any threshold (pacing, big change) | — | B | Admin | CO |

## 10. Slack

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Pacing channel | New pacing channel | G | Admin | SOW |
| Budget-alerts channel | Existing PPC team channel (switchable) | G | Admin | CO |
| Summary time | 09:00 Melbourne | G | Admin | SOW |
| Account manager threads | On | G | Admin | SOW |
| Thread vs DM for AM | Thread | G | Admin | Proposed |
| Dashboard links in messages | On | G | Admin | SOW |
| Quiet hours | Off | G | Admin | Proposed |
| Monday winners in AM threads | On | G | Admin | SOW |
| Slack app installed / workspace | — | G | Admin | SOW |

Slack commands (SOW D10):
- `/pacing`, `/pacing [client]`, `/pacing [manager]`
- `/performance` (same forms as `/pacing`)
- `/pacing refresh [client]`
- `/pacing ask [question]`

Names allow for misspellings.

## 11. Clients

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Status | Active (active / paused / offboarding / churned) | C | Editor | SOW |
| Account manager | From HubSpot | C | Editor | SOW/CO |
| Backup account manager | None | C | Editor | Proposed |
| Size band override | Auto | C | Editor | CO |
| Currency | AUD | C | Editor | SOW |
| Time zone | Australia/Melbourne | C | Editor | SOW |
| Mute alerts until (date) | Off | C | Editor | Proposed |
| Pilot client flag | Off | C | Admin | SOW (pilot) |
| HubSpot record link | Picked when the client is added | C | Editor | CO |

**Adding a client (agreed 12 Dec 2026).** Windsor.ai and HubSpot don't know about each other, so the app links them.
1. At the daily load the app captures any Windsor ad account it doesn't know and lists it under Clients & accounts → Ad accounts → **Needs mapping** (and an unmapped-account alert goes into the 9:00 summary).
2. If the account name matches an existing client, the card suggests it ("Looks like Tidal Swim School") and one click maps it.
3. If nothing matches, the card says "Looks like a new client" with **Add as new client**.
4. The Add a client panel fills the name from the account name and finds the matching **HubSpot company by name** (search by name or ID; only companies not yet linked are offered). It shows the company's monthly budget. Pick the AM (and backup), then **Add and map account**.
5. The client is created with its HubSpot link and budget, the account is mapped, both are logged. The client page shows "Waiting for data" with a checklist (added, accounts mapped, first load at 6:00 am, KPI targets optional) until the first load arrives.
- **Add client** on the Clients tab, and "+ New client" in every mapping dropdown, do the same without starting from an account.

**Archiving a client (agreed 12 Dec 2026).** For clients who have left. Admin only, from the client's Edit pop-up (Archive client), with a reason.
- The panel lists what happens and warns if the client is still Active (suggesting Paused or Mute alerts for a short break).
- The client leaves the pacing board, Budgets view, KPI targets, Winners, every client list, alerts and Slack.
- Its ad accounts are unmapped and marked ignored, so their spend doesn't show up as unmapped.
- Nothing is deleted: history, change log, HubSpot link and budget lines are kept. Archived clients are listed under Clients & accounts, Archived, and their page shows the reason and history.
- **Restore** puts it back on every list with its budget lines and maps its accounts again. Archive and restore are both logged.
- Needs confirming in the build: how close HubSpot company names are to ad account names, so the name match works.

## 12. Account mapping

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Ad account → client + channel | Unmapped (flagged) | Account | Editor | SOW |
| Include in pacing | On | Account | Editor | SOW |
| Ignore account | Off | Account | Editor | Proposed |

Two or more accounts on one client + channel are added together.

**Screen (12 Dec 2026):** Clients & accounts has three tabs.
- **Clients:** one row per client (name with channel icons and monthly budget, AM with backup, status, size band, ad account count, Edit). Edit opens a pop-up grouped People, Status, Budget, Region and Linked. Mine / All AMs, status filter, search, Add client.
- **Ad accounts:** Needs mapping cards at the top (suggested client, Map, Ignore, or Add as new client), then mapped accounts as rows (account, client and channel, spend this month, last load, Edit). Edit: client, count in pacing, ignore. Ignored accounts folded away.
- **Budget sheet import:** the one-off import, with when it was last run.

## 13. Team and users

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Role (Viewer / Editor / Admin) | Viewer | U | Admin | SOW |
| Google sign-in email | — | U | Admin | SOW |
| Slack user | — | U | Admin | SOW |
| Is account manager | Off | U | Admin | SOW |
| Is escalation contact | Off | U | Admin | CO |
| Active / deactivated | Active | U | Admin | SOW |

**Team screen (12 Dec 2026):** no sideways scrolling. Role cards at the top (Viewers, Editors, Admins, with what each can do) filter the list. Rows: person (name, email, Slack handle), role (changeable in the row), clients, Account manager and Escalation toggles, Edit. Edit pop-up: role, Slack user, both toggles, client list, deactivate. Deactivated people folded away.

**Roles (checked on the server)**
- **Viewer:** sees every screen except settings, system health and users. Can use the Slack commands.
- **Editor:** also changes budgets, flights, clients, mappings and KPI targets.
- **Admin:** everything, including settings, system health and users.

## 14. HubSpot sync

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Connection | — | G | Admin | CO |
| Field mapping | 1 total field + 1 field per channel, on the company record | G | Admin | CO |
| Sync direction | Two-way | G | Admin | CO |
| Change check interval | 15 min (or webhook) | G | Admin | CO |
| Write scope | Budget fields only | G | Admin | CO |

The account manager is also read from HubSpot.

## 15. AI

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| `/pacing ask` on/off | On | G | Admin | SOW |
| Model | Set at build | G | Admin | SOW |
| Prompt | Set at build | G | Admin | SOW |
| Daily AI spend cap (hard stop) | Set at build | G | Admin | SOW |

AI is used only for `/pacing ask`. All figures are calculated by code, and AI answers are checked against the database before sending.

## 16. Protections and system

| Setting | Default | Scope | Who | Tag |
|---|---|---|---|---|
| Test mode | Off | G | Admin | SOW |
| Emergency cut-off (pauses system, signs users out, disables keys) | — | G | Admin | SOW |
| Maintenance agent alert recipients | System owner (+ Transpera in warranty) | G | Admin | SOW |
| Backups | Automatic, off-site copy (view only) | G | Admin | SOW |
| Capacity warning level | Set at build | G | Admin | SOW |

---

## 17. Channel data levels through Windsor.ai

Checked against Windsor.ai documentation on 10 Dec 2026. Confirm each one in the M2 feasibility check (by 18 Dec 2026).

| Channel | Hierarchy in app (platform's own names) | Where budgets sit | Notes |
|---|---|---|---|
| Google Ads | Campaign → ad group → ad (also keyword) | Campaign; shared budgets possible | Windsor's `budget_amount` is the budget for the selected date range, so convert it to daily. Performance Max uses asset groups, so show it at campaign level only. Use `search_budget_lost_impression_share` for IS lost to budget. |
| Meta | Campaign → ad set → ad (also creative) | Campaign (Advantage campaign budget) or ad set | Pull both `campaign_daily_budget`/`adset_daily_budget` and the lifetime equivalents. Budgets come back in cents, so convert them. |
| Microsoft Advertising | Campaign → ad group → ad (also keyword) | Campaign, daily only; shared budgets possible | Impression share lost to budget available. |
| LinkedIn | Campaign group → campaign → creative | Campaign (daily or total); campaign group total | Windsor's "Campaign group" = LinkedIn UI "Campaign", and Windsor's "Campaign" = LinkedIn UI "Ad set". Show LinkedIn UI names in the app. |
| TikTok | Campaign → ad group → ad | Campaign (CBO) or ad group | `campaign_budget`, `campaign_budget_mode`, `ad_group_budget`, `ad_group_budget_mode`. Smart+ campaigns may behave differently. |
| Pinterest | Campaign → ad group → ad (pin promotion) | Campaign (CBO) or ad group | `ad_group_budget` is daily or lifetime per the ad group's budget type. Ads are `pin_promotion_*` fields. |
| Reddit | Campaign → ad group → ad | Campaign (CBO) or ad group | Ad group budget, configured and effective status available. |
| ChatGPT ads (OpenAI Ads) | Campaign → ad group → ad | **To confirm** | Newest connector (launched June 2026) with a small schema. Windsor pages disagree (15 metrics / 45 dimensions vs 6 / 29). Confirm that spend, conversions and budget fields exist. If there's no budget field, pacing falls back to the register budget vs spend only and budget suggestions are off for this channel. |

**Build implications**
- **Budget suggestions:** go to whichever level holds the budget. Detect campaign-level (CBO, Advantage) vs ad-set/ad-group budgets per campaign.
- **Shared budgets** (Google, Microsoft): treat as one pool across the campaigns that share them.
- **Lifetime budgets:** daily equivalent = remaining ÷ days left in flight.
- **Write actions:** Windsor.ai offers write actions on most of these channels. They must stay switched off: the System is read-only for ad platforms (SOW D1, boundary 9).
- **Windsor plan:** Standard covers 7 data sources and 75 accounts, but there are 8 channels and probably more than 75 accounts. Confirm the plan before signing.

**Sources**
- [Windsor.ai Facebook Ads connector](https://windsor.ai/documentation/connectors/facebook-ads/)
- [Windsor.ai Meta Ads budget pacing](https://windsor.ai/documentation/use-cases/meta-ads-budget-pacing/)
- [Windsor.ai Google Ads installation guide](https://windsor.ai/documentation/connector-setup-guides/google-ads-installation/)
- [Windsor.ai Google Ads budget pacing](https://windsor.ai/documentation/use-cases/google-ads-budget-pacing/)
- [Windsor.ai Microsoft Ads to Copilot](https://windsor.ai/connect/bing-ads-to-copilot-agent-integration/)
- [Windsor.ai LinkedIn Ads connector](https://windsor.ai/documentation/connectors/linkedin-ads/)
- [Windsor.ai LinkedIn Ads to Antigravity (naming)](https://windsor.ai/connect/linkedin-ads-to-antigravity-integration/)
- [Windsor.ai TikTok Ads connector](https://windsor.ai/documentation/connectors/tiktok-ads/)
- [Windsor.ai TikTok fields](https://windsor.ai/connector/tiktok/)
- [Windsor.ai Pinterest fields](https://windsor.ai/documentation/fields/pinterest.md)
- [Windsor.ai Reddit Ads connector](https://windsor.ai/documentation/connectors/reddit/)
- [Windsor.ai ChatGPT Ads connector](https://windsor.ai/documentation/connectors/openai-chatgpt-ads/)
- [Windsor.ai ChatGPT Ads setup guide](https://windsor.ai/documentation/connector-setup-guides/openai-chatgpt-ads/)

---

## 18. Engine fixes for the build (found in the prototype)

1. **Lifetime budgets are left out of "current daily budgets".**
   - "Needed per day" includes the per-day need of lifetime budgets (remaining ÷ days left in the flight), but the "current active daily budgets" total leaves lifetime budgets out.
   - On channels with a lifetime budget this overstates the gap. In the prototype, Fernway TikTok shows "$143/day too low".
   - Fix: add each lifetime budget's current per-day equivalent to the current total, or compare the two parts separately.
2. **Budget suggestions scale every budget by the same %.**
   - D8 shares the difference across active campaigns/ad sets in proportion to their current budgets. Every item therefore gets the same % change, and "biggest change first" just orders by budget size.
   - This is acceptable for phase 1, as it matches the SOW. Weighting towards winners is phase 2 (SOW 1.3).

## 18a. Screens and navigation (agreed 11 Dec 2026)

**Side menu**
- **Workspace:** Pacing board · Budget changes · Winners · KPI targets · Alerts log · Change log.
- **Admin** (collapsed): Settings · Team · Clients & accounts · System health.
- Slack preview and Prototype notes sit under Admin in the prototype only. They are not part of the app.

**Budgets view replaces the Budgets & flights page** (SOW D3, D11). The separate page duplicated the board and client pages, so it was removed.
- The Pacing board has a **Pacing | Budgets** switch. Budgets shows the budget register for the month: per client and channel, the December amount, how it's set (whole month, dated lines, Extras), what is set in the ad platform vs what's needed per day (Matches / Too high / Too low), and HubSpot sync. Edit opens Edit budget.
- Same filters as the board. Quick filter "N clients with platform budgets off". Clients expand and collapse; rows with a platform mismatch open by default. Export CSV.
- **Budget sheet import** (one-off, D3) is a card on Clients & accounts: upload, preview of matches and problems, confirm. Logged.

**Settings page (redesigned 11 Dec 2026).** The 16 lettered sections became 6 groups, each answering one question: Pacing · KPI alerts · Budgets · Winners and suggestions · Slack and alerts · Connections and safety.
- Each group shows its everyday settings; the rest sit under "More settings". About 40 rows show by default instead of 96.
- "Find a setting" searches every group. "Only changed" lists settings that differ from the default or have overrides.
- No scope switch, and no overrides on the rows. Every value on the page is the normal value for everyone.
- Client and channel exceptions are set on the **client page → Settings tab**: each setting shows its normal value, with **Change** (for all channels, or one channel only) and **Use normal** to go back.
- **Overrides** (in the Settings side menu) lists every exception in one place, grouped by client, with the normal value next to each. Values can be changed or removed there; the client name opens that client's Settings tab.
- Size bands sit in Budgets as one table: band, from, up to (blank = no limit), big change % and $, client count. Every value is editable.
- SOW / change-order tags are hidden unless "Show SOW tags" is on.
- Removed from Settings: the rows that only pointed to other screens (budgets, Extras, KPI targets, client fields, account mapping, team), plus default effective date, separate retype rules for increases and decreases, and outcome tracking. "Why" is always required.

**Alerts log (12 Dec 2026):** same pattern as Budget changes. Tabs Open / Known / Closed, Mine / All AMs, filters for type, channel and how it was sent, search by client or reference. One row per alert under a header (dot for severity, client and AM, alert name with channel and reference plus the detail, how it was sent and how long open, actions that fit the type: Mark known, Resolve, Confirm, Retry, Map account). Clicking a row opens the client's Activity tab with the alert highlighted. Alerts per AM (UAT check) is folded at the bottom.

**Client page:** an "N open alerts" pill in the header and a count on the Activity tab (red if any is critical or high). A new **Settings** tab holds the client's overrides.

**KPI alert counts:** the same everywhere (board pill, board header link, client page, Alerts log): channel KPIs off target for the set number of days. Overall (all-channel) KPIs show on the client's Main KPI box but are not counted as alerts.

**Change log (12 Dec 2026):** tabs All / App / HubSpot / System, filters for change type, who and when, search, Export CSV. One row per change, all the same height: when, client and channel, change (type, old → new), who (in the app / in HubSpot / automatic), status (only when not simply applied, e.g. "Scheduled 1 Jan"), View. Row or View opens a pop-up: before and after, why, details (when, who, confirmed, takes effect, status, source), Open client and Restore old value.

**Pop-ups, not side drawers (14 Dec 2026):** every edit and detail panel opens as a centred pop-up (640 px wide, scrolls inside if long, footer always visible). On a phone it sits at the bottom of the screen, full width.

**Phone:** every screen and panel checked at 390 and 360 px wide with no sideways scrolling. Lists become cards; tables of settings stack.

**Still to design:** System health (later). Slack preview and Prototype notes are prototype-only.

## 19. Notes to carry forward

- **UAT:** track alerts per account manager per day. If anyone gets more than about 5 a day, raise thresholds.
- **Nice to have:** campaign linking for Extras (tick boxes, new-campaign prompt).
- **Still to decide:** whether per-channel locks are needed (vs whole-client lock), mute-until-date, quiet hours, ignore-account.
- **Next:** map every workflow and every Slack notification (trigger → channel → who is tagged → re-ping/escalation), then generate build requirements from the prototype and this file.


**Winners page (agreed 11 Dec 2026)**
- Purpose: "What's working that we should do more of this week?" Rebuilt every Monday from the previous 14 days; the old list is replaced (no history kept). Same list posted in each AM's Slack thread.
- Four columns: Client (channel, AM) · Winner (name, level tag, path) · Result (main KPI vs peer average and peer group) · Uplift (+ conversions). Near-misses collapsed as "almost winners".
- Outcome tracking (Scaled / Not now / Ignore) left out of Build 1. If wanted later: a single "Acted on" tick. **Question for the consultants:** would AMs actually tick it each week?


## Acceptance check against SOW Annex A (11 Dec 2026, prototype v5)

Checked the prototype design against D1–D16 and AC-01 to AC-12. The prototype shows design and logic; the real checks (load times, figures to the cent, server-side roles) happen in the build and UAT.

| Item | Status | Notes |
|---|---|---|
| D1 / AC-01–03 Data loads, missing data | OK in design | Daily load, reload of 2 prior days, no-data alert, out-of-date labels. Real timings are a build/UAT check. |
| D2 / AC-04 Register and mapping | OK | Clients & accounts: client register with edit pop-up, ad accounts with Needs mapping, two accounts per channel summed. New clients can be added and linked to HubSpot from a new Windsor account. |
| D3 / AC-04 Budget register | **Fixed today** | Change history with who/when/old/new: OK. **Consecutive dated budget lines** now in Edit budget → One channel: the channel's December lines, "Change from a date" adds a line, amounts editable, ✕ merges a line back. Past lines locked; a line can't go below what was planned before today; expected spend to date stays exact to the cent (tested). Saved lines are logged as a flight-plan change with old and new lines. A budget for set start and end dates = lines with $0 outside the dates. **Register next to platform budgets:** the Budgets view on the Pacing board (section 18a). **One-off import of the budget sheet:** card on Clients & accounts. |
| D4 / AC-05 Pacing | OK, one build note | Straight-line expected spend, 7-day forecast, statuses, mid-month change keeps spend so far. Build note: for channels with periods, the change is shared across the remaining days of each period; the SOW wording ("earlier spend is kept, rest spread over remaining days") must hold to the cent in the worked calculation. |
| D5 Pacing alerts | OK | Reference IDs, open list until resolved; Activity now names the alert that was resolved. |
| D6 / AC-06 Performance alerts | **Fixed today** | KPI targets page shows setup progress per client (Complete / Incomplete) with bulk templates. KPIs can now be switched off per channel (✕ on a channel tab = that channel only; on Overall = every channel). Targets per client and channel. Thresholds/window/days/minimum volume per client in the panel and per client and channel in Settings. |
| D7 / AC-07 Winners | OK, under change order | SOW compares against the client's channel average; the agreed tweak compares ad sets and ads against their peers, with ad-level minimums 5 conversions or $250. These rules must be in the signed change order before AC-07 is tested. |
| D8 / AC-07 Suggestions | OK, engine fixes pending | Per-campaign suggested daily budgets in the Campaigns tab. Section 18 engine fixes (lifetime budgets, proportional share) still apply. |
| D9 / AC-08 Slack messages | OK | Summary, AM threads, immediate alerts with reference IDs and links. |
| D10 / AC-09 Commands and AI | OK in design | /pacing, /performance, ask, refresh in Slack preview. |
| D11 / AC-08, AC-10 Dashboard and roles | OK | All screens present (board with Budgets view, client, campaigns, budget changes, KPI targets, clients & accounts, alerts log, winners, change log, settings, health, team). Viewer/Editor/Admin gating in the UI; server-side checks are a build item. |
| D12 / AC-10 Settings | OK | Change, log, restore in one click. |
| D13 / AC-11 Protections | OK in design | Test mode, AI spend limit, cut-off, backups on System health. |
| D14–D16 / AC-12 Agent, documents, training | Not prototype items | Delivered in the build and handover. |

Budget-change rules, Extras, conflicts and HubSpot sync are all change-order scope and do not affect SOW acceptance, as long as the change order is signed.
