# Roles and responsibilities: PPC Pacing Tool

Who does what once the tool is running (D15; Vision §10). Names are from `maintenance/maintenance.config.yaml`; Joe nominates the backup and any changes.

## People

| Role | Who | Does | Doesn't need to |
| --- | --- | --- | --- |
| **System owner** | Joe Romeo | Reads system alerts; runs `/diagnose`, `/fix`, `/incident`, `/sop` in Claude Code; QAs and merges fixes; approves settings drafts; does the quarterly review. Admin in the app. | Read code. Every step ends with a link and a checklist. |
| **Backup system owner** | To be named by Joe | Covers the system owner when away. Admin in the app. | |
| **Champion** | Joe Romeo | First stop for staff questions; makes sure each SOP works for the team; signs off the SOP tasks in UAT (AC-14). | |
| **Cut-off approver** | Joe Romeo | The only person who can switch the system back on after a cut-off. | |
| **Account managers** | Shrishti, Wendlley, Sophie, and others Joe adds (Editors) | Read the 9:00 summary and their thread; act on alerts; mark Known; link accounts; change budgets with a reason; set KPI targets; use suggestions and winners. | Open accounts that aren't flagged. |
| **Escalation contacts** | Sophie and Wendlley until Joe nominates | Get tagged when a big HubSpot budget change isn't confirmed within 24 hours. | |
| **Leadership** | Viewer or Editor | Reads the board, budget changes and plans; asks `/pacing ask`. | |
| **Viewers** | Anyone else at Aperitif | Sees everything except Settings, System health and Team. | |
| **Transpera AI** (Austin Smith) | Until 30 days after acceptance (warranty) | Fixes defects under the warranty; then paid help only, with access given for that job and removed after. | |

## App roles

| | Viewer | Editor | Admin |
| --- | --- | --- | --- |
| See the board, clients, alerts, winners, budget changes, change log | ✓ | ✓ | ✓ |
| Change budgets, link accounts, KPI targets, flights and Extras, a client's own settings, mute | | ✓ | ✓ |
| Normal settings, Team, System health, test mode, cut-off | | | ✓ |

## Systems and who owns them

| System | Owner at handover | Notes |
| --- | --- | --- |
| HubSpot (clients, channels, budgets) | Aperitif | Source of truth. The app reads it and, when write-back is on, writes only the two budget fields. |
| Windsor.ai (ad data) | Aperitif | Aperitif connects ad accounts there. Read only. |
| Vercel, Supabase, Sentry | Aperitif (moved at handover, `docs/RUNBOOK.md` section 10) | |
| Shared services on Cloudflare (alert router, watchdog, Sentry poller, SOP helper) | Aperitif | Shared by every Aperitif tool. |
| Slack app "Polly Pacing" | Aperitif | One app for the whole suite. |
| GitHub repository | Aperitif (moved at handover) | Only the system owner merges to main. |
| Claude maintenance task | Aperitif's Claude account | Runs within that plan's limits; if they run out, checks pause until restored. |
| OpenRouter (AI) | Aperitif | Daily caps per key. |
| SOPs (Notion) | Aperitif | Pilot copy in Transpera's Notion, moved to Aperitif's at handover. |

## What never happens without a person
Nothing goes live, no setting draft is applied, no job is re-run by the maintenance agent, no budget is written without a reason and a retyped amount, and no paused system is switched back on except by the approver.
