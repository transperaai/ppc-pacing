# Procedure: incident

**Trigger:** `/incident <SEC-ID>`, in business hours, after a cut-off.
**Read-only.**

## Steps
1. Fetch the SEC record: which watchdog rule fired and what the cut-off did (each action and whether it succeeded).
2. Build a timeline from the sign-in log, the AI call log and the error records.
3. State what was affected and the likely cause. Say if it looks like a false alarm.
4. If the cause is in the build's code, write a fix brief (see `diagnose.md` step 8).
5. List every key that needs replacing, from `registers/keys.md`, with who holds each.
6. Draft the incident report from `templates/incident-report.md`.
7. Stop. Reply with the timeline, the key list and the draft report. End with: "When the cause is fixed and keys are replaced, the approver named in the config switches the system back on."

## Never
Switch the system back on, replace keys, or contact anyone outside this session. Notifying affected people is the client's decision.
