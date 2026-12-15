# Procedure: tune

**Trigger:** `/tune <ID>`, for a failing test or a request to change how the system answers.

## Steps
1. Check it is settings-only (prompt wording, model settings, thresholds, retrieval settings). If it needs code or a new input, output, tool or step, stop and say it is a code change.
2. Read the failing tests or poor answers, and the settings history.
3. Work out the one setting most likely to be the cause.
4. Propose one change: what changes, what should improve, what could get worse. Wait for a yes.
5. Save it as a draft settings version.
6. Run the regression set 3 times on the current settings and the draft. Compare pass rates.
7. If the draft is worse, discard it and say why.
8. Reply with the comparison and 3 example outputs side by side. End with: "To use it, apply draft <version> on the settings screen."
