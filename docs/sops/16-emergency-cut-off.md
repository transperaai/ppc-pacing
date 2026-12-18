# SOP: Use the emergency cut-off

**Purpose:** In an emergency (a leaked key, runaway spend, or the app doing something it shouldn't) the whole tool can be stopped in seconds.
**Who:** Admin (cut off); the named approver, Joe (switch back on)
**Flows:** F-28

1. Open **System health → Protections** and press **Cut off system**.
2. Read what will happen: the app pauses for everyone, everyone is signed out, keys a program can disable are disabled, and the rest are listed with the steps to do by hand.
3. Type **CUT OFF** and press **Cut off now**.
4. Follow the alert in Slack (`/incident CUT-…`), and do the manual key steps it lists if a key may have leaked.
5. **Switch back on:** only the approver can. Sign in, read the paused page, and press **Switch back on**. Everyone signs in again.

**A correct result looks like:** Every page shows "paused", nothing runs, and a Critical CUT- alert is in the alerts channel. In test mode it's a drill: nothing is paused for real and only you see the paused page.

**Good to know:**
- The watchdog does the same by itself if AI spend or AI calls run 10 times normal. It never switches anything back on.

![Use the emergency cut-off](img/16-cut-off.png)

Screenshots are taken in test mode only.
