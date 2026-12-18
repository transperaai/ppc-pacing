# SOP: Confirm or keep a budget change made in HubSpot

**Purpose:** A big budget change typed into HubSpot is held until someone checks it, so a mistyped number can't quietly change pacing.
**Who:** Editor or Admin (usually the client's AM)
**Flows:** F-07

1. You'll be tagged in Slack: "HubSpot changed … waiting for you". Or open **Budget changes → Waiting**.
2. Press **Confirm** on the row. The panel shows the old and new amounts, what the monthly budget becomes if you confirm, and what happens if you keep the old one.
3. If the new amount is right: type it again in **To confirm, type …**, write **Why?**, and press **Confirm $…**.
4. If it's wrong: write **Why?** and press **Keep $…** (the old amount). With write-back on, the old value is written back to HubSpot.

**A correct result looks like:** The row moves to **Done**. Pacing uses the confirmed amount from today (spend so far is kept). Change log shows the decision with your reason.

**Good to know:**
- Small changes (by size band) are applied straight away and you get an FYI in Slack; nothing to do.
- Not confirmed within 24 hours, it escalates to the escalation contacts, then reminds every 3 days.
- A HubSpot change to a channel with a scheduled app change waiting is always held as "Conflicts with a scheduled change".

![Confirm or keep a budget change made in HubSpot](img/04-confirm-hubspot-change.png)

Screenshots are taken in test mode only.
