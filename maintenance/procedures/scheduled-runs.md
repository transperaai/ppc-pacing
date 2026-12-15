# Procedure: scheduled runs

The scheduled check scripts (see `checks/CHECKS.md`) run in GitHub Actions. When a script finds something, it wakes the client's Claude scheduled task through its API trigger and passes the build name, the run type and the findings. This file tells that session what to do for each run type.

## daily
1. For each finding, skip any cause already diagnosed. Merge findings that share a cause.
2. Rank causes by severity (config `severity`). Run `diagnose.md` on the worst ones, up to `daily_diagnosis_limit_suite` across all builds.
3. List anything over the limit as "not yet diagnosed".
4. Post one digest from `templates/digest.md` through the alert router. Nothing for things that are fine.

## weekly
- Failing regression tests: raise an alert per failing criterion.
- Expiring keys or logins: post a short note naming the key, its expiry and the renewal steps from `registers/credentials.md`.
- Vendor change, model retirement or vendor security advisory: run part 1 of `vendor-change.md`, or step 1 of `model-switch.md`.
- Vulnerabilities: add critical and high findings to the next update round. Alert at once for an actively exploited hole.

## monthly
- Update round: prepare one branch with the due updates (respecting the 7 and 30-day waits), read the release notes, run the build and regression set, drop any update that fails, and open one pull request with a QA checklist. Flag major version jumps for the system owner instead of including them.
- Capacity: post a note from `templates/review-results.md` for anything past a warning level.

## quarterly
- Access review: post the three lists (old keys, dormant users, access with no owner) as a checklist for the system owner. Record it even if nothing needs removing.
- Restore test and cut-off test: post the results with a short QA checklist.
- Register check: list anything in the registers that no longer matches reality.
- Model watch: for any cheaper model above the minimum saving, run steps 2 to 5 of `model-switch.md` and post the case.

## Always
Read-only except where a step says "prepare a branch". Never merge, apply, re-run or switch anything on.
