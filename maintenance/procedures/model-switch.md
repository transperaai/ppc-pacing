# Procedure: model-switch

**Trigger:** `/model-switch <VEN-ID or model name>`, for a model retirement or a cheaper model found by the quarterly model watch.

## Steps
1. List every step using the current model, from the AI call log and settings.
2. Save a draft settings version with the new model. Remove or change any setting the new model rejects.
3. In test mode, run the regression set 5 times on the current and the new model. Compare pass rates and cost by script, never by estimate.
4. If a criterion fails on the new model, try one settings change (see `tune.md`) and re-run.
5. Reply with a side-by-side: pass rates, cost per run, and 5 example outputs from each.
6. End with: "To use it, open the settings screen and apply draft <version>." The system owner applies it. You never apply a live setting.
7. After they apply it, update the changelog and registers.
