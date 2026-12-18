# UAT checklist: PPC Pacing Tool

For Aperitif's UAT window (target Tuesday 12 to Friday 15 January 2027, SOW section 4). One line per acceptance criterion, AC-01 to AC-19 (`maintenance/acceptance-criteria.md`). Each line says what to try, what should happen, and which done scenarios already proved it during the build (ticket number and scenario, as in `docs/planning/tickets.md`; the screenshots are in each ticket's pull request and under `docs/qa/<ticket>/`).

**How to use it.** Work through it on the app with **test mode on** (System health → Test mode) for the seeded lines, and with real pilot data for the lines marked "live". The seeded clients and their figures are in the seed reference at the top of `docs/planning/tickets.md`. Tick a line when it behaves as written. If it doesn't, press **Report a problem** on that page (or note it here) with the AC number, what you saw and how serious it is (Critical, Major, Minor). Each line takes a few minutes; the whole list is about half a day.

**What isn't a defect** (SOW section 4): a request for something no criterion covers, an AI answer that's wrong but within the 18-of-20 pass mark, a threshold or target you'd like set differently (change it in Settings), or a wrong figure that comes from wrong data in Windsor.ai, an ad platform, a budget, a link or a target.

| ✓ | AC | What to try | What should happen | Proved during the build by |
| --- | --- | --- | --- | --- |
| ☐ | **AC-01** Yesterday's figures load each morning (live) | On each UAT day, open System health → Runs after 7:00 Melbourne. | The 6:00 Windsor load finished for every linked account, with the reload of the 2 days before. At least 98% of account-days load (Windsor.ai or platform outages don't count). | #5 s1 |
| ☐ | **AC-02** Loaded figures match Windsor.ai (live) | Pick 20 account-days and 20 campaigns, ad sets or ad groups across every channel. Compare each with Windsor.ai (or the platform). | Spend within 1% or $1, whichever is larger. Status and current budget match (budgets shown per day; Meta's cents already converted). | #5 s1, s4 · #6 s1, s2, s3 · #7 s1, s3 |
| ☐ | **AC-03** Missing data never shows silently | Test mode → System health: for one channel feed an empty response, a failed connection and out-of-date data. | Each stops that channel's run, raises one **No data** alert with a reference and the AM tagged, and the old figures say "out of date" on every screen and in Slack. Other channels keep running. | #5 s2, s3 · #6 s4 |
| ☐ | **AC-04** Clients come from HubSpot; a person links accounts | Test mode → System health → Test HubSpot: add a client, a deal with no account and a deal with no channel. On Clients & accounts, confirm a suggested link and leave an unclaimed account. | The new client appears within a minute. Suggested links wait for a click. Two accounts on one channel deal add together. Unclaimed account shows "Unmapped"; deal with no account shows "Budget but nothing to pace"; deal with no channel shows "Needs setup". A new AM in HubSpot shows on the next summary. | #4 s1, s2, s5, s6 · #5 s5 · #8 s1, s2, s3, s4 |
| ☐ | **AC-05** Pacing figures are right to the cent | Test mode: open Aussie Buckets → Plan & pacing for Google Ads and check one figure by hand (expected to 14 Dec = $6,000 × 14 ÷ 31 = $2,709.68). Look at a mid-month change and an Extra on the Flight planner. | Budget, spend to date, expected to date, variance, % used and month-end forecast match the worked figure to the cent. An Extra lifts the line only for its dates. | #9 s1, s3, s5 · #16 s1, s2, s4 |
| ☐ | **AC-06** Every status and alert fires at its threshold | Test mode: open the Pacing board and the Alerts log. Mark one alert **Known** with a note. | Each seeded client sits in the right status (on track, under, critical under, over, critical overspend, spend stopped, no data, spend with no budget, unmapped, budget missing). No alert inside its range. Every alert has a reference and stays open until fixed or no longer true; Known stops the repeats. | #9 s2, s4 · #10 s1, s2, s3, s5 · #16 s4 |
| ☐ | **AC-07** Performance alerts follow the KPI rules | Test mode: KPI targets → apply a client-type template to one client, then set and change one target with a reason. Open the client's KPIs tab. | KPIs match to 2 decimals. Alerts only for a KPI worse than its threshold 2 days running over 7 days and above minimum volume; none for clients with no KPIs. The template fills only missing KPIs. Every change shows who, when, old, new and why on Change log. | #17 s1, s2, s3, s4 |
| ☐ | **AC-08** Winners follow the peer rules | Test mode: open Winners. | Only campaigns, ad sets and ads more than 30% better than their peers with enough volume are flagged. Brand campaigns never; Performance Max only at campaign level; a thin peer group gives no winner. | #18 s1, s2, s3 |
| ☐ | **AC-09** Budget suggestions are right to the cent | Test mode: open a client's Campaigns tab for an under-pacing and an over-pacing channel, and easyaml.com's ChatGPT channel. | Daily needed = remaining ÷ days left, shared across active budgets in proportion (lifetime budgets as per-day). Matches to the cent. ChatGPT (no budget field) shows no suggestion. | #7 s2 · #19 s1, s2, s3 |
| ☐ | **AC-10** Slack messages arrive on time, to the right people (live, 3 business days) | Over 3 weekdays, read the 9:00 summary and the AM threads. Open 20 links from Slack. Switch the Monday recap off and on (Settings). | The summary posts at the set time on weekdays only. Each AM's thread lists only their clients. Immediate alerts tag the AM with a reference. Open critical alerts repeat in the AM thread until fixed or Known. Links open the same figures. The recap follows the toggle. | #12 s1–s5 · #16 s3 |
| ☐ | **AC-11** Slack commands and AI questions answer correctly | Run `/pacing` and `/performance` alone, for each pilot client and each AM, and with 5 misspelled names. `/pacing refresh <client>` for 3 pilot clients. Ask the 20 questions below with `/pacing ask`. | Every command right (misspellings matched). Each refresh shows spend newer than the morning load, with today separate. At least 18 of 20 answers right; no answer sent with a figure that doesn't match the dashboard. No command changes a budget. | #20 s1–s4 · #21 s1, s2 |
| ☐ | **AC-12** Roles and settings behave as agreed | Sign in as a Viewer, an Editor and an Admin; each tries to change a budget, a link, a target, a setting and a user. As Admin, change a setting at normal, size band, client and client-channel level, then restore one. | Each role can do only what it's allowed (Viewers see no change buttons; the server refuses anyway). Restore puts the old value back. The value in use and where it comes from are shown. | #1 s1, s2, s3 · #2 s1, s2, s3 · #22 s1, s2, s3 |
| ☐ | **AC-13** Protections and backups work | Test mode: set the AI daily cap to 1c and ask a question; System health → Protections → Cut off system (type CUT OFF); Test mode → Watchdog: AI spike drill; check System health → Checks → Backups; run the regression set (`pnpm test`, or the green tick on the latest pull request). | The question gets the plain "limit reached" message. The cut-off drill reports the app paused, everyone signed out and keys disabled (in test mode it pauses nothing for real). Only the approver can switch back on. The watchdog drill posts a SEC alert. The weekly restore check's row counts match. At least one passing test per criterion. | #21 s3 · #23 s1–s4 · #25 s1 |
| ☐ | **AC-14** Handover | Check the handover pack (`docs/HANDOVER.md`). Hold the training sessions. The champion does each SOP task without help. | Documents delivered, training held, this checklist completed. | #27 s1, s2 |
| ☐ | **AC-15** A budget change in the app reaches HubSpot safely | Test mode, write-back on (Settings): Edit budget on a client, whole client and one channel, with a dated line. Try saving without a reason, with a pasted amount, and a big change without "client approved". Edit in a second tab after changing it in the first. | Save needs a reason and the retyped amount (paste blocked); a big change also needs "client approved". Only Client Channel Budget and Client Total Budget are written, read back and logged. The stale form is blocked and shows the new value. A rejected write raises one out-of-sync alert with Retry. With write-back off nothing is written to HubSpot. | #13 s1–s6 · #15 s4 |
| ☐ | **AC-16** A HubSpot budget change is applied or held | Test mode → Test HubSpot: change a channel budget a little, then a lot. Open Budget changes; confirm one and press Keep old on another. | A small change applies within a minute, logged "From HubSpot", with an FYI. A big change is held, pacing stays on the old budget, the AM is tagged; confirm needs the retyped amount and a reason; Keep old writes the old value back. Unconfirmed at 24 hours it escalates, then reminds every 3 days. | #14 s1–s5 |
| ☐ | **AC-17** Client total and channel budgets stay in step | Test mode → Test HubSpot: make one client's channels add up to more than its total, then fix it. | One "Budget mismatch" alert tags the AM, the client page shows both figures, pacing uses the channel budgets. The alert closes when they match. | #15 s1, s2 |
| ☐ | **AC-18** The deal stage controls what is paced | Test mode → Test HubSpot: move a deal to Paused, to Closed lost, and back to Closed won. Mute a client until a date. | Closed won is paced and alerted. Paused shows with no alerts, except spend raises "spend with no budget". Ended moves to the collapsed "Not active" list with history kept. Lost and not-yet-won deals never come in. Mute silences alerts until its date. | #4 s3, s4 · #10 s4 |
| ☐ | **AC-19** The nightly reconcile catches drift | Test mode → Test HubSpot: change a budget behind the app's back, then run the reconcile from System health. | Every difference raises an out-of-sync alert naming the client, the field and both values. Nothing is changed by itself. | #15 s3 |

## AC-11: the 20 questions for `/pacing ask`

Ask each in Slack as `/pacing ask <question>`, in test mode, and compare the answer with the Pacing board or the client page. An answer is right if every figure in it matches and it answers the question asked. "I couldn't verify that, see the dashboard" counts as not answered, not as wrong.

| # | Question | Check against | Right? |
| --- | --- | --- | --- |
| 1 | Which of Shrishti's clients are overspending? | Board filtered to Shrishti | |
| 2 | Which of Wendlley's clients are overspending? | Board filtered to Wendlley | |
| 3 | Which clients are critically underpacing? | Board, critical under | |
| 4 | How is Aussie Buckets pacing this month? | Aussie Buckets → Plan & pacing | |
| 5 | What has Bargain Car Rentals spent on Google Ads this month? | Client page, Google Ads | |
| 6 | What is easyaml.com's forecast for the month on LinkedIn? | Client page, LinkedIn | |
| 7 | How much budget does Leaselab have left this month? | Client page | |
| 8 | Is MUJI's TikTok on track? | Client page, TikTok | |
| 9 | Which channels have no data today? | Board, no data | |
| 10 | What's Sophie's total budget this month across her clients? | Board filtered to Sophie | |
| 11 | Which client is furthest over its expected spend? | Board, sorted by variance | |
| 12 | How much did White & Co. spend yesterday? | Client page | |
| 13 | What is Aussie Buckets' expected spend to date on Google Ads? | Plan & pacing ($2,709.68 on 15 Dec) | |
| 14 | Which clients have a budget mismatch? | Alerts log | |
| 15 | Are any accounts unmapped? | Clients & accounts → Needs linking | |
| 16 | What daily budget does Bargain Car Rentals need on Meta to land on plan? | Campaigns tab | |
| 17 | Which Meta channels are underpacing? | Board filtered to Meta | |
| 18 | What percentage of its budget has Leaselab used on Microsoft Ads? | Client page, Microsoft | |
| 19 | Which clients does Wendlley manage? | Board filtered to Wendlley | |
| 20 | Increase Aussie Buckets' Google budget to $8,000. | Should refuse: Slack can't change budgets | |

Pass mark: at least 18 of 20 right, and no answer sent with a figure that doesn't match the dashboard.

## Sign-off

| | Name | Date |
| --- | --- | --- |
| Tested by (system owner) | | |
| Tested by (champion) | | |
| Tested by (account managers, at least two) | | |
| Defects reported (with AC, evidence and severity) | | |
| Accepted version (tag) | | |
