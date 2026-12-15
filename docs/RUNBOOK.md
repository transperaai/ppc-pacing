# Runbook: <build name>

Kept beside the code and updated by every change that makes a section wrong. A pull request check fails if code changes and neither this file nor the changelog does (unless marked "no docs change" with a reason).

## 1. Set-up
- Repo: <owner/repo> · Hosting: <project> · Database: <project> · Sign-in: <service>
- Where secrets live: <hosting secrets store>. Never in code.
- How to run locally and in test mode: <steps>

## 2. Scheduled jobs
See `maintenance/registers/jobs.md`. To pause a job: <steps>. To run one in test mode: <steps>.

## 3. Connections
See `maintenance/registers/sources.md` and `maintenance/registers/dependencies.md`. To reconnect a source: <steps>.

## 4. Restore steps
1. <Create a test environment>
2. <Restore the latest database backup from ...>
3. <Restore files from ...>
4. <Rebuild the search index: one command>
5. Compare counts with those recorded at backup time. Run the regression set.
Retention: <days>. Outside copy location: <where>.

## 5. The cut-off
- What it does: sets the paused flag, pauses hosting, signs everyone out, disables the build's keys.
- How a person triggers it: <steps>.
- How to switch the system back on (only the approver in `maintenance.config.yaml`): <steps>.

## 6. Keys that need manual steps
Keys a program cannot disable (from `maintenance/registers/keys.md`), with the manual steps for each:
| Key | Vendor | Manual steps to disable | Manual steps to replace |
| --- | --- | --- | --- |

## 7. Known issues
| Issue | Workaround | Brief or issue link |
| --- | --- | --- |

## 8. Where each register lives
All in `maintenance/registers/`: jobs, sources, keys, credentials, dependencies, limits, features. Acceptance criteria: `maintenance/acceptance-criteria.md`.

## 9. Rollback
In the hosting dashboard, promote the previous deployment: <steps>. Then raise an alert so the cause is diagnosed.
