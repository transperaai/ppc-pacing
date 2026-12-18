# SOP: Fix a budget mismatch or a HubSpot sync failure

**Purpose:** The client total and the channel budgets must add up, and HubSpot and the app must hold the same numbers.
**Who:** Editor or Admin
**Flows:** F-08, F-09

1. **Budget mismatch** (alert tags you): the client's Client Total Budget isn't the sum of its active channel budgets. Open the client; the page shows both figures. Pacing uses the channel budgets meanwhile.
2. Decide which is right. Fix it with **Edit budget** in the app (or in HubSpot). The alert closes by itself when they match.
3. **HubSpot didn't save a change** (listed on **Budget changes → Waiting** with the reason in plain English): fix the cause if it names one (for example a HubSpot permission), then press **Retry**.
4. **Out of sync overnight** (the nightly check found the app and HubSpot disagree): the alert names the client, the field and both values. Decide which is right and change the other one. Nothing is changed automatically.

**A correct result looks like:** No open mismatch or out-of-sync alert for the client; Budget changes has nothing waiting for it.

![Fix a budget mismatch or a HubSpot sync failure](img/05-sync-failure.png)

Screenshots are taken in test mode only.
