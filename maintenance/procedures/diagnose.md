# Procedure: diagnose

**Trigger:** `/diagnose <ID>` pasted by the system owner, or the daily check (up to the suite-wide limit).
**Works for:** ERR, JOB, SRC, SPD, REQ and CAP IDs.
**Read-only.** You change no code, settings or data. You use the read-only database login only.

## Steps
1. Read `maintenance/RULES.md` and `maintenance/maintenance.config.yaml`.
2. Fetch the full record for the ID from the open-alerts list, plus its source:
   - ERR: the Sentry issue (stack trace, first and last seen, count, release).
   - JOB: the runs table and `registers/jobs.md`.
   - SRC: `registers/sources.md` and the latest sync results.
   - SPD: the AI call log and the run that was stopped.
   - REQ: the report, plus any errors recorded for that user in the minutes around it.
   - CAP: `registers/limits.md` and the usage figures.
3. Read the code involved and what was deployed recently (git log since the problem started).
4. For a JOB, check in order: is the schedule still set, did a deploy change it, did the platform pause it, did a key expire, did it start and crash.
5. Reproduce it in test mode where you can (replay the logged input). State plainly whether you reproduced it.
6. State the cause in two or three plain sentences.
7. Label it (see "Labelling a problem" in RULES.md) and name the acceptance criterion by ID, or say none applies.
8. Write the fix brief from `templates/fix-brief.md`. Save it to `briefs/BRIEF-<n>.md` and create a GitHub issue with the same content, labelled `fix-brief`.
9. Mark the alert "diagnosed" on the open-alerts list with the brief ID.
10. Reply to the system owner:
    - what happened and the cause, in plain English
    - the label
    - a link to the issue
    - the last line: `To fix it, paste: /fix BRIEF-<n>` (or give issue #<n> to your coding agent)

## Stop and say so when
- You cannot find the record, or cannot reach a source. List what is missing.
- You cannot tell the cause. Label it "cannot tell yet" and list what would settle it.
