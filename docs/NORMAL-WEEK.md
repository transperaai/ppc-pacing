# How to run a normal week

For the system owner. You don't need to read code. Your job is to decide, check and approve.

## What you'll see in Slack
| Message | When | What to do |
| --- | --- | --- |
| Nothing | Most days | Nothing. No message means everything checked out. |
| **7am digest** | Only on a day with problems | Each line has a problem, how serious it is, and a link to its fix brief. Read the brief. If you want it fixed, copy the `/fix BRIEF-…` line. |
| **Instant alert** | When something breaks | If it's serious and can't wait until tomorrow, copy the `/diagnose …` line. If it can wait, leave it: the 7am digest will have it diagnosed. |
| **Weekly note** | When a check finds something | A key about to expire, a vendor change or a security update. It tells you what to do. |
| **Monthly update pull request** | Start of the month, if updates are due | Treat it like any fix: check, then merge. |
| **Quarterly review** | Start of each quarter | A checklist: old keys, inactive users, restore test result. Tick through it in your own accounts. |
| **Cut-off alert** (Slack; email later) | Rarely, any hour | The system paused itself to protect you. Nothing is lost. In business hours, follow "If the system is paused" below. |

## How to fix something
1. Click **Open Claude Code** in the alert, choose this build's repo, and paste the line you copied.
2. **/diagnose** finds the cause and changes nothing. It ends by telling you the next line to paste.
3. **/fix** makes the change on a separate copy, runs every test, and gives you a pull request link.
4. Open the link:
   - The tests must show a **green tick**. If they're red, GitHub won't let you merge.
   - If you see a section called **"Tests or criteria changed"** with anything in it, **don't merge**. Ask first.
   - Open the **preview link** and tick through the QA checklist. Each check takes under a minute.
5. Click **Merge**. The change goes live.
6. If something looks wrong afterwards, roll back: Vercel → ppc-pacing → Deployments → the previous Production deployment → ⋯ → **Promote** (Instant Rollback). It takes seconds and changes no data. Then paste `/diagnose` on the new alert.

You can also give any fix brief (a GitHub issue) to another coding agent, or to Transpera for paid help.

## The commands
| Command | Use it when | Changes anything? |
| --- | --- | --- |
| `/diagnose <ID>` | An alert needs a cause and a fix brief | No |
| `/fix <BRIEF>` | You want a fix brief carried out | On a separate copy only. You merge. |
| `/incident <SEC>` | After a cut-off | No |
| `/vendor-change <VEN>` | A vendor is changing something | Research first. Changes only after you say go. |
| `/model-switch <VEN or model>` | A model is retiring, or a cheaper one is suggested | Draft settings only. You apply them. |
| `/tune <ID>` | Answers need adjusting without code | Draft settings only. You apply them. |
| `/sop <REQ>` | Staff asked something the SOPs don't cover | Writes an SOP in Notion |

## If the system is paused
1. Paste `/incident <SEC-ID>` from the alert. Read the timeline.
2. If it was real: get the cause fixed (via its fix brief) and replace the keys it lists.
3. The approver named for this build switches it back on: sign in to PPC Pacing (the paused page opens), check the key steps it lists are done, and press **Switch back on**. Everyone then signs in again. For PPC Pacing the approver is Joe Romeo.

## What never happens without you
Nothing goes live, no setting is applied, no job is re-run, and no paused system is switched back on unless you do it.
