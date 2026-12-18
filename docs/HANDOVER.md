# Handover pack: PPC Pacing Tool

Everything Aperitif needs to run the tool without Transpera (SOW D15, D16, AC-14). Start here.

| What | For | Where |
| --- | --- | --- |
| **SOPs**, one per staff task, with test-mode screenshots | Everyone | Notion: [PPC Pacing SOPs](https://www.notion.so/43ae204ff76981089a88e1ea7365956e) (Transpera's Notion for the pilot, moved to Aperitif's at handover). Master copy: `docs/sops/`. Or ask "@Polly Pacing how do I …" in Slack. |
| **UAT checklist**, one line per AC-01 to AC-19, with the 20 `/pacing ask` questions | Joe, the champion, AMs | `docs/UAT-CHECKLIST.md` |
| **Acceptance drill**: fire every alert, run every command | Joe, with Transpera | `docs/ACCEPTANCE-DRILL.md` |
| **Training notes**: one session per role, and the SOP sign-off list | Trainer and each role | `docs/TRAINING.md` |
| **How to run a normal week** (the maintenance agent manual) | Joe (system owner) | `docs/NORMAL-WEEK.md`, plus `maintenance/README.md` and `maintenance/procedures/` |
| **Runbook**: set-up, jobs, connections, restore, cut-off, keys, rollback, moving accounts | Whoever maintains it | `docs/RUNBOOK.md` |
| **Roles and responsibilities** | Joe | `docs/ROLES.md` |
| **Security standard** | Joe | `docs/SECURITY.md` |
| **Changelog** | Anyone | `docs/CHANGELOG.md` |
| **Registers**: jobs, sources, keys, credentials, dependencies, limits, features | Whoever maintains it | `maintenance/registers/` |
| **Acceptance criteria** | Joe | `maintenance/acceptance-criteria.md` |
| **Shared services** (alert router, watchdog, Sentry poller, SOP helper) | Whoever maintains it | `transperaai/aperitif-shared-services` README, and `docs/reference/maintenance-package/SERVICES.md` |

## Order at handover (target 18 to 19 January 2027)
1. UAT with `docs/UAT-CHECKLIST.md` (target 12 to 15 January). Defects reported with the AC, evidence and severity.
2. The three training sessions (`docs/TRAINING.md`). The champion signs off each SOP; the system owner sees the maintenance agent working (an alert reaching Slack, a diagnose returning a fix brief, a failing change blocked).
3. The acceptance drill with Joe (`docs/ACCEPTANCE-DRILL.md`).
4. Accepted: tag the accepted version (`git tag accepted-YYYY-MM-DD` on main, recorded under "Accepted version" below and in the UAT sign-off).
5. Move each account to Aperitif (`docs/RUNBOOK.md` section 10), the SOP pages to Aperitif's Notion (then update `notion_sop_space` in `maintenance/maintenance.config.yaml` and the SOP helper's Notion page in the shared services), and the shared services repo to Aperitif's GitHub.
6. At the end of the 30-day warranty: remove Transpera's access and rotate every key it held.

## Accepted version
Not yet accepted. Filled in on acceptance: tag, date, who accepted.
