# Acceptance drill

Run before handover, in **test mode**, with the system owner (Joe). Fire one of every alert PPC Pacing can send, on purpose, and check each one arrives properly. Then follow the commands through. About 90 minutes.

Everything here runs from **System health** (Admin only) unless it says otherwise. In test mode every Slack message goes to **#ppc-pacing-test** marked "(test)", nothing reaches HubSpot or Windsor, and the seeded clients from `docs/planning/tickets.md` are used. Press **Reset the seed** (System health → Test mode → Seeded pilot data) before you start.

## Part 1: fire every alert

For each row, check the alert arrives in **#ppc-pacing-test** once, in the agreed layout (colour, what happened, who it's for, links, reference, one command), with the **right reference prefix** and a **command that works** when pasted. Pacing alerts also show on **Alerts log**.

### Pacing alerts (for the account managers)

| # | Alert | How to fire it (test mode) | Prefix | Command | ✓ |
| --- | --- | --- | --- | --- | --- |
| 1 | Critical overspend | Already in the seed: Aussie Buckets Google Ads is 18% over. Run the morning load (Test mode → Windsor daily load → normal). | PA | `/pacing Aussie Buckets` | |
| 2 | Spend stopped | Already in the seed: White & Co. Meta spent nothing on 14 Dec. | PA | `/pacing White & Co.` | |
| 3 | No data | Test mode → Windsor daily load: choose what Windsor sends → an empty response for one channel. | ND | `/pacing <client>` | |
| 4 | Spend with no budget | Test HubSpot: move a channel deal that's spending to Paused, then run the load. | PA | `/pacing <client>` | |
| 5 | Critical underpacing (AM thread) | Already in the seed (easyaml.com ChatGPT). Send the 9:00 summary (Test mode → Try what would leave the app → Send the 9:00 summary). | PA | `/pacing easyaml.com` | |
| 6 | KPI alert (AM thread) | Already in the seed (see KPI targets). Same summary as row 5. | KP | `/performance <client>` | |
| 7 | Unmapped account, budget missing (summary lines) | Already in the seed (Harbour Physio). Same summary as row 5. | UM, BM | `/pacing` | |
| 8 | Budget mismatch | Test HubSpot: change one channel budget of a client so the channels no longer add up to its total. | MM | `/pacing <client>` | |
| 9 | Big HubSpot change held | Test HubSpot: raise a channel budget by more than its size band allows. Check Budget changes → Waiting, and the AM tag. | (tags the AM) | Confirm on Budget changes | |
| 10 | Out of sync | Test HubSpot: change a budget behind the app's back, then run the reconcile. | OS | `/pacing <client>` | |

### System alerts (for the system owner)

| # | Alert | How to fire it (test mode) | Prefix | Command | ✓ |
| --- | --- | --- | --- | --- | --- |
| 11 | Test alert | Test mode → **Send a test alert**. Send it twice: one message, its count goes up. | PA-TEST | `/pacing Aussie Buckets` | |
| 12 | Daily maintenance check | Maintenance checks → **Missed 6:00 load**. | MNT | `/diagnose MNT-…` | |
| 13 | App error (Sentry poller) | Cause one error on a preview (needs the Sentry token in Cloudflare). Within 5 minutes. | ERR | `/diagnose ERR-…` | |
| 14 | AI cap warning and stop | Settings → Connections and safety → **Daily AI spend cap**: set it to 1c, then `/pacing ask` a question. | SPD | `/diagnose SPD-…` | |
| 15 | Staff report | **Report a problem** on any page. | REQ | `/diagnose REQ-…` | |
| 16 | Unanswered "how do I" question | In Slack, mention the Polly Pacing app with something no SOP covers ("@Polly Pacing what's the weather?"). Needs the SOP helper switched on. | REQ | `/sop REQ-…` | |
| 17 | Watchdog cut-off | Test mode → Watchdog: AI spike drill → **Start an AI spike**. Within a minute. | SEC | `/incident SEC-…` | |
| 18 | Emergency cut-off | Protections → **Cut off system**, type CUT OFF. In test mode it's a drill. | CUT | `/incident CUT-…` | |
| 19 | Weekly checks | GitHub → Actions → **Maintenance weekly** → Run workflow. Only posts if it finds something. | WK | `/diagnose WK-…` | |
| 20 | Smoke test (the Claude task) | GitHub → Actions → **Maintenance smoke test** → Run workflow, tick "test". | SMOKE | (closes itself) | |

## Part 2: run every command

Paste each into Claude Code with this repo, starting from the alert named.

| Command | Start from | Ends where it should? | ✓ |
| --- | --- | --- | --- |
| `/diagnose` | Row 12 or 15 | A fix brief saved as a GitHub issue. No code changed. | |
| `/fix` | That brief | A pull request with green tests, a QA checklist and a preview link. Not merged. | |
| `/incident` | Row 17 | A timeline, the list of keys and a draft report. System still paused (live) or drill recorded (test). | |
| `/tune` | A planted poor `/pacing ask` answer | A draft settings change and a comparison. Live settings unchanged. | |
| `/vendor-change` | A row 19 vendor finding | A research pack. No code changed. | |
| `/sop` | Row 16 | A draft SOP in the Notion SOP space. | |

## Part 3: prove the routines
- [ ] Clean day: Maintenance checks → **Clean day**. Nothing is posted, and the card shows the checks ran.
- [ ] Problem day: row 12. One alert with one command, and the Claude task's message arrives in the alerts channel.

## Part 4: restore and cut-off
- [ ] Restore test: System health → Checks → Backups is green (the weekly copy is restored and its row counts checked every Sunday). Optionally run the restore by hand (`docs/RUNBOOK.md` section 4).
- [ ] Cut-off test: row 18. The paused page appears for you, the drill is recorded, the CUT alert arrives. Then the approver presses **Switch back on**.

## Part 5: the system owner does it alone
- [ ] Using only the alerts and `docs/NORMAL-WEEK.md`, the system owner goes from an alert to `/diagnose`, `/fix`, QA on the preview, merge and rollback without help.

Signed off by: ____________  Date: ________
