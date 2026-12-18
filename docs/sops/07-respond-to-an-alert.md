# SOP: Respond to an alert

**Purpose:** Each alert is one problem with one reference. Acting on it, or saying it's known, stops the repeats.
**Who:** Account manager (any role can view; Editors and Admins can mark Known)
**Flows:** F-15, F-17

1. Critical alerts (critical overspend, spend stopped, no data, spend with no budget) arrive in Slack straight away, tagging the AM, with a reference like PA-1122 and an **Open** link. Others are in your 9:00 thread.
2. Open the link, or find the alert on **Alerts log** (filter by account manager, type or channel, or search the reference) or on the client's **Alerts** tab.
3. Check what's happening. For today's spend so far, type `/pacing refresh <client>` in Slack.
4. Fix it in the ad platform (the app never changes ad platforms), or change the budget if the plan changed.
5. If it's expected (for example the client approved a push week), press **Mark known** and write a short note. If it's sorted, press **Resolve**.

**A correct result looks like:** The alert moves to Known or Closed. A Known alert stops repeating in your morning thread. Alerts also close by themselves once the problem is gone at the next load.

![Respond to an alert](img/07-alerts-log.png)

Screenshots are taken in test mode only.
