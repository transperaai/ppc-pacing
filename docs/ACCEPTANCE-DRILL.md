# Acceptance drill

Run before handover, in **test mode**, with the system owner. Fire one of every alert on purpose and confirm each arrives correctly. Then follow the commands through.

## Part 1: fire every alert
For each row, confirm the alert arrives in the Slack alerts channel **in the four-line layout**, with the **right ID prefix**, a **working command**, and that it appears on the **open-alerts list**.

| # | Trigger (in test mode) | How | Expect prefix | Expect command | ✓ |
| --- | --- | --- | --- | --- | --- |
| 1 | An error | Call the test error route / force an exception in one step | ERR | /diagnose | |
| 2 | A missed job | Disable one test job's schedule and let its deadline pass | JOB | /diagnose | |
| 3 | A failed job | Make a job finish with failure | JOB | /diagnose | |
| 4 | A job with zero records | Run a job against an empty sample source | JOB | /diagnose | |
| 5 | A stale source | Set one source's maximum age below its newest record's age | SRC | /diagnose | |
| 6 | An empty or malformed source response | Swap a fixed sample response for an empty one | ERR or SRC | /diagnose | |
| 7 | Spend warning | Set a low test budget and run past 80% | SPD | /diagnose | |
| 8 | Spend stop | Run past 100%. Confirm the user sees a plain message | SPD | /diagnose | |
| 9 | Loop fail-safe stop | Run a task built to loop | SPD | /diagnose | |
| 10 | Capacity warning | Set a low warning level for one limit | CAP | /diagnose | |
| 11 | Staff report from the app | Use the "Report a problem" button | REQ | /diagnose | |
| 12 | Staff report from Slack | Use the report link pinned in Slack | REQ | /diagnose | |
| 13 | Unanswered SOP question | Ask the Slack helper something no SOP covers | REQ | /sop | |
| 14 | Watchdog: spend spike | Push test spend past the watchdog multiple | SEC (+ email) | /incident | |
| 15 | Watchdog: other rules switched on | Plant a test key in a log / repeat failed sign-ins | SEC (+ email) | /incident | |
| 16 | Vendor change | Add a fake entry to a watched test feed, run the weekly check | VEN | /vendor-change | |
| 17 | Failing regression test | Break one criterion's test on a branch, run the weekly check | ERR or test alert | /diagnose | |

## Part 2: run every command
| Command | Start from | Ends where it should? | ✓ |
| --- | --- | --- | --- |
| /diagnose | Alert 1 | A saved fix brief and a GitHub issue. No code changed. | |
| /fix | That brief | A pull request with green tests, QA checklist, preview link. Not merged. | |
| /incident | Alert 14 | A timeline, key list and draft report. System still paused. | |
| /tune | A planted poor answer | A draft settings version and a comparison. Live unchanged. | |
| /vendor-change | Alert 16 | A research pack. No code changed. | |
| /sop | Alert 13 | A draft SOP in Notion. | |

## Part 3: prove the routines
- [ ] Clean day: the daily check runs, finds nothing, posts nothing, and the Sentry cron monitor shows it ran.
- [ ] Problem day: plant a fault. The 7am digest arrives with a fix brief and a `/fix` line.

## Part 4: restore and cut-off
- [ ] Restore test: restore into a throwaway copy. Counts match and the regression set passes.
- [ ] Cut-off test: fire the cut-off in test mode. The app shows "paused", users are signed out, the key is disabled, alerts arrive by Slack and email. Then the approver switches it back on.

## Part 5: the system owner does it alone
- [ ] Using only the alerts and `docs/NORMAL-WEEK.md`, the system owner goes from alert to diagnose, fix, QA, merge and rollback without help.

Signed off by: ____________  Date: ________
