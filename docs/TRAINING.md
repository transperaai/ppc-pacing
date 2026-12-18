# Training notes: PPC Pacing Tool

One session per role (SOW D16): the champion, the system owner (and backup), and Editors. Each runs on the app in **test mode**, so people can click anything. Before each session: System health → Test mode → **Reset the seed**, and make sure everyone can sign in with Google and has their Slack member ID on Team.

## Session 1: Editors and account managers (60 minutes)

**Goal:** each AM can start the day from Slack, act on an alert, and change a budget the right way.

| Minutes | Topic | Do it together | SOP |
| --- | --- | --- | --- |
| 5 | Why the tool exists | HubSpot is the record, Windsor is the data, the app joins them and tells you only what needs attention. It never changes ad platforms. | |
| 10 | Your morning | Read a 9:00 summary and your thread (System health → Send the 9:00 summary, then the Slack test log). Click **Open** on a line. | 08 |
| 10 | The Pacing board and a client page | Filter the board to yourself. Open Aussie Buckets: budget split, channel pacing, the trend, the tabs. | |
| 10 | Alerts | Open the critical overspend. Run `/pacing refresh Aussie Buckets`. Mark it **Known** with a note, then find it on Alerts log. | 07, 12 |
| 10 | Budgets | Edit budget → One channel, with a reason and the retyped amount. Then a Flight planner Extra. Confirm a held HubSpot change on Budget changes. | 03, 04, 06 |
| 5 | New clients | Link a suggested account on Clients & accounts → Ad accounts; ignore Harbour Physio. | 01 |
| 5 | Performance | KPI targets (apply a template), Winners, the Campaigns tab's suggestions. | 09, 10, 11 |
| 5 | Getting help | Report a problem; `@Polly Pacing how do I …` in Slack; where the SOPs are. | 15 |

**Hand-out:** the SOP list (`docs/sops/README.md`) and the Slack commands card (SOP 12).

## Session 2: the champion (45 minutes)

**Goal:** the champion can do every SOP task without help (AC-14) and help others.

1. Walk all 16 SOPs in test mode, the champion driving. Tick each on the sign-off list below.
2. Settings: change a value for one client, see it on **Overrides** and **Which value does a client use?**, then restore it from Recent changes. (SOP 13)
3. Team: invite someone, set Editor, add their Slack ID, mark as account manager, deactivate. (SOP 14)
4. How the SOP helper works: it answers only from the Notion SOPs and links the one it used; unanswered questions come to the system owner as REQ alerts, and `/sop REQ-…` turns them into a new SOP.

**SOP sign-off (AC-14):** each done without help.

| SOP | ✓ | SOP | ✓ |
| --- | --- | --- | --- |
| 01 Link a new client's ad accounts | | 09 Set KPI targets | |
| 02 Pause, end or mute | | 10 Review winners | |
| 03 Change a budget | | 11 Use budget suggestions | |
| 04 Confirm or keep a HubSpot change | | 12 Use the Slack commands | |
| 05 Fix a mismatch or sync failure | | 13 Change a setting | |
| 06 Plan a flight: dated lines and Extras | | 14 Manage the team | |
| 07 Respond to an alert | | 15 Report a problem | |
| 08 Read the 9:00 summary | | 16 Use the emergency cut-off | |

Champion: ____________  Date: ________

## Session 3: the system owner and backup (60 minutes)

**Goal:** the system owner can keep it running without Transpera (`docs/NORMAL-WEEK.md`). This session also hands over the maintenance agent (SOW section 7): it's delivered when shown working here.

| Minutes | Topic | Do it together |
| --- | --- | --- |
| 10 | What arrives in Slack and when | `docs/NORMAL-WEEK.md` table. Most days: nothing. |
| 15 | An alert to a fix | Send a test alert, paste `/diagnose` in Claude Code, read the fix brief (a GitHub issue). Then `/fix` on a small brief; open the pull request, check the green tick and the QA checklist. **Shown working: an alert reaching Slack, a diagnose returning a fix brief.** |
| 5 | A failing change is blocked | Open a pull request with a deliberately failing test: GitHub won't let it merge. **Shown working: a failing change blocked.** |
| 10 | Emergencies | System health → Protections: the cut-off drill and the watchdog drill. Switching back on. `/incident`. Section 6 of the runbook: keys with manual steps. |
| 10 | Health and routines | System health: checks, runs, backups, capacity. The 7:00 daily check, weekly check, smoke test. Rollback in Vercel. |
| 10 | Accounts and keys | Where each system lives (`docs/ROLES.md`), the keys register, the quarterly review, rotating keys when the warranty ends. |

**After the session:** the system owner runs `docs/ACCEPTANCE-DRILL.md` Part 5 alone.
