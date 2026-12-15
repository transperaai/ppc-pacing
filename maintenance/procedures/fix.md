# Procedure: fix

**Trigger:** `/fix <BRIEF-ID>` or "fix issue #<n>".
Runs only from a saved fix brief. If there is no brief, run `diagnose` first.

## Steps
1. Read `maintenance/RULES.md` and the fix brief. If the brief is labelled "New feature", tell the system owner it carries more risk and ask them to confirm before going on.
2. Create a branch `fix/BRIEF-<n>`.
3. If no test fails for this problem yet, write one. Run it and confirm it fails.
4. Make the smallest change that fixes the cause. Confirm the new test passes.
5. If the label was "Broken, no criterion", add a new criterion to `maintenance/acceptance-criteria.md` and link the test to it.
6. Run the full regression set. If any test fails, fix or stop. Never weaken a test.
7. Add a changelog entry. Update the runbook if a section is now wrong. Re-run any SOP screenshot script whose screen changed.
8. Open a pull request using `.github/pull_request_template.md`:
   - the QA checklist from `templates/qa-checklist.md`, written for a non-developer
   - the preview link
   - "Closes #<issue>"
   - a separate section at the top if any test or criterion changed
9. Reply with the pull request link and one line: "Open the link, check the tests are green, tick through the QA checklist on the preview, then merge."
10. For a JOB fix: after the merge, tell the system owner how to run the job once in test mode to confirm the check-in arrives. Do not run it on live yourself.

## Never
Merge, deploy, re-run a live job, or change a test or criterion just to make the fix pass.
