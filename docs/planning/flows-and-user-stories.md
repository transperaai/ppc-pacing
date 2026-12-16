# PPC Pacing Tool: flows and user stories (draft for review, 15 Dec 2026)

Each flow says who does it, what happens, what Slack sends, and why it's useful. IDs (F-xx) will be referenced from tickets alongside AC IDs.
Roles: AM = account manager (Editor), Admin = system owner or delegate, Viewer = anyone else.

## A. Getting clients in and keeping them current

**F-01 New client: HubSpot → Windsor → app (the only way in)**
1. Sales/AM sets up the company and one deal per channel in HubSpot's Performance Pipeline, with Performance Channel, Client Channel Budget, PPC status = Active, and the Client Total Budget on the company.
2. The AM (or whoever has access to the client's ad accounts) connects those ad accounts in Windsor.ai, in Windsor's own screen. The app never adds anything to Windsor; it only reads.
3. The app picks up the new HubSpot client within seconds (webhook) and the new Windsor accounts at the next load (6:00 am, or straight away with a "Check Windsor now" button).
4. On Clients & accounts → Needs linking, the app suggests which Windsor account belongs to which channel deal (name and channel match). The AM confirms each link with one click; nothing links without a human.
5. Pacing starts from the next load. Until then the client page shows "Waiting for data" with a checklist.
- Slack: "New client from HubSpot: Aussie Buckets (3 channels), link accounts" in the summary until linked.
- Useful because: nobody keys the client in twice; HubSpot stays the record, Windsor stays the data, the app just joins them.

**F-02 Windsor account with no HubSpot deal**
An account appears in Windsor that no deal claims. Flagged "Unmapped" in the 9:00 summary every day; spend isn't paced. AM links it to a deal, or marks it Ignored.
- Useful because: spend never goes untracked silently (SOW boundary 11).

**F-03 HubSpot deal with no Windsor account**
A channel deal with a budget but no linked account is flagged "Budget but nothing to pace".
- Useful because: catches the "we forgot to connect LinkedIn" gap that started this project.

**F-04 Pause, end or bring back a channel or client**
Move the channel deal's stage in HubSpot's Performance Pipeline (agreed with Joe, 15 Dec 2026): Closed won = Active, Paused = Paused, Closed lost / Cancelled / Project Complete = Ended. Sales stages before Closed won are not a client yet. A client's status follows its deals. HubSpot has no PPC Status field, so the app reads the stage and doesn't write it.
- Paused: still shown, no alerts. Spend while paused raises "spend with no budget".
- Ended: moves to the always-collapsed "Not active" list; history kept; accounts stop being paced.
- When every channel of a client is Ended, the client moves to "Not active".
- Active again: back on every list with its history.
- Mute alerts until a date (app only): for short breaks without changing HubSpot.
- Removed in HubSpot (deal deleted or moved out of the Performance Pipeline, company deleted): treated as Ended, history kept, listed once in the summary as "Removed in HubSpot". Merged companies follow the surviving company.
- Useful because: the board only shows live work, and nothing is lost.

**F-05 Account manager changes**
Change the deal/company owner in HubSpot; the app follows, and Slack threads go to the new AM from the next summary.

## B. Budgets

**F-06 Change a budget in the app**
Edit budget → "Whole client" (new client total, shared across channels in proportion, any channel adjustable) or "One channel" (its dated lines).
Reason required → retype the new amount to confirm (every save, paste blocked) → "client approved" tick if it's a big change → save.
The app checks neither HubSpot nor the app has changed since the form opened (if either has, it stops and shows the new value), and a channel with a held HubSpot change can't be edited until that's resolved. It then writes the channel and client total fields, reads them back, logs old/new/who/why.
Mid-month: spend so far is kept, the rest is spread over the remaining days.
- Slack: listed in the next 9:00 summary.
- Useful because: deliberate friction, one record, HubSpot always matches.

**F-07 Budget changed in HubSpot**
Webhook arrives within seconds (15-min check as a safety net).
- Small change: applied, logged "from HubSpot", FYI in the budget-alerts channel tagging the AM.
- Big change (by size band): held; pacing keeps the old budget; alert tags the AM; confirm on Budget changes (retype, reason) or Keep old (writes the old value back). Not confirmed in 24 h: escalates to the escalation contacts (Sophie, Wendlley for now), reminder every 3 days.
- A HubSpot change to a channel with a future-dated app change scheduled is always held as "Conflicts with a scheduled change".
- Useful because: a mistyped HubSpot number can't quietly change pacing.

**F-08 Client total and channels don't add up**
Whenever the client total ≠ the sum of the active channel budgets (from either side), the app raises "Budget mismatch" tagging the AM, shows both numbers on the client page, and keeps pacing on the channel budgets. Cleared when they match.
- Useful because: the two-level budget stays honest without a rollup.

**F-09 Sync failure or drift**
A write that fails or doesn't read back, or a nightly reconcile that finds app ≠ HubSpot: out-of-sync alert in the budget-alerts channel, plain-English reason, Retry button. Pacing uses the last confirmed value.
- Admin switch "HubSpot write-back off" makes the app read-only towards HubSpot (on for the pilot).

**F-10 Flights: dated lines within a channel**
In Edit budget → One channel, "Change from a date" splits the month into consecutive lines (e.g. wind-down from 20 Dec, week-by-week plan). Each line has its own amount; past lines are locked; a reason is required. HubSpot keeps the monthly total only.
- Slack: status lines inside a flight show its name and reason.
- Useful because: planned non-linear months stop raising false under/over alerts.

**F-11 Extras on top of the normal budget**
Flight planner → Add an Extra: name, amount, dates, reason, "client approved", retype. Pacing line and forecast stack normal + Extra; actual spend shown combined. Extras live in the app only (HubSpot keeps the normal monthly budget).
When an Extra ends: one line "Extra '2027 launch' ended, $2,140 underspent" in the summary and AM thread; the rest of the month paces on the normal budget.

**F-12 Month rollover (1st)**
Normal budgets carry over, last month's Extras and lines end, scheduled changes apply. "Budget missing" for any channel that spent last month with no budget now.

**F-13 One-off budget sheet import (go-live only)**
Upload the current sheet, preview matches and problems, confirm. Used only if HubSpot budgets aren't filled in yet; otherwise skipped.

## C. Daily pacing and alerts

**F-14 Morning load (6:00)**
Pull yesterday + reload 2 days for every linked account; check each load (missing, empty, stale stops that channel and raises No data, tagging the AM); calculate pacing, forecast, KPIs and suggestions in code; open new alerts, close resolved ones.

**F-15 Immediate alerts**
Critical overspend, spend stopped, no data, spend with no budget: a message straight away tagging the AM, with a reference ID and a link.
AM opens the client, optionally runs /pacing refresh, fixes it in the ad platform, or marks it "Known" with a note (stops the repeats). Open critical alerts repeat in the AM's thread each morning until resolved or known.

**F-16 9:00 summary and AM threads (weekdays)**
Summary: clients needing attention, counts by status, budget changes, Extras ended, unmapped accounts, mismatches. One thread per AM with only their clients: pacing, KPI alerts, flight names, Monday winners. Toggle: Monday weekend recap on/off.
- Useful because: AMs open accounts only when something is flagged.

**F-17 KPI alert**
For each KPI switched on per client and channel: worse than target or its 4-week average by the threshold, 2 days running, above minimum volume → listed in the AM's thread. AM acts in the platform or adjusts the target.

**F-18 Set up and keep KPI targets**
KPI targets screen: "N of 67 complete", apply a client-type template in bulk, set main KPI and targets per channel, reason required.

**F-19 Monday winners**
Campaigns vs the channel (brand excluded), ad sets vs their campaign, ads vs their ad set; >30% better on the main KPI with enough volume → badge and AM thread. Rebuilt every Monday.

**F-20 Budget suggestions**
On the client's Campaigns tab: per campaign / ad set, current budget, suggested daily budget to land on plan, and the total "active budgets $X vs $Y/day needed". Staff apply them in the ad platform.

## D. Slack on demand

**F-21 Commands**
/pacing, /pacing [client], /pacing [AM]; /performance (same forms); /pacing refresh [client] (today's spend so far, one client at a time); /pacing ask "…" (AI answer, every figure checked against the database by code). Misspelled names are matched. No budget changes from Slack, on purpose.

## E. Admin

**F-22 Settings**
Normal values (global and size bands) on Settings; client and channel exceptions on the client's Settings tab; Overrides lists them all. Every change logged, one-click restore.

**F-23 Team**
Invite by Google email, set role, link Slack user, mark as AM or escalation contact, deactivate (signs out).

**F-24 Leadership view**
Pacing board filtered by AM or channel, Budget changes waiting or escalated, any client's plan and reasons.

## F. Keeping it running (maintenance)

**F-25 Something breaks**
A check in the app (missed job, stale data, errors, AI cap) finds a problem → alert to the system alerts channel with a reference ID and one line to paste → /diagnose writes a fix brief as a GitHub issue → /fix makes a pull request with tests → Joe merges. Nothing changes without him.

**F-26 Report a problem**
Button on every page (and a Slack link): auto-fills user, page, time, recent errors; gets a REQ reference and goes to the alerts channel.

**F-27 How do I…? (SOP helper)**
Ask the Slack app; it answers only from the Notion SOPs and links the SOP. Unanswered questions are logged.

**F-28 Emergency cut-off**
Admin types CUT OFF on System health (or the watchdog fires it on runaway AI spend): app paused, users signed out, keys disabled. Only the approver switches it back on.

**F-29 Test mode**
One switch: sample data, saved fake Windsor/HubSpot/Slack responses, separate AI budget. Used for UAT seeded cases, SOP screenshots and diagnosis.
