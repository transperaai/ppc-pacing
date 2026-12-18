# SOP: Pause, end or mute a client or channel

**Purpose:** The board should only show live work, and nobody should be alerted about a client that's on purpose quiet.
**Who:** Editor or Admin (mute); whoever manages deals in HubSpot (pause and end)
**Flows:** F-04, F-05

1. **Pause or end a channel:** in HubSpot, move that channel's deal in the Performance Pipeline. Closed won = Active, Paused = Paused, Closed lost / Cancelled / Project Complete = Ended. The app follows within a minute; it never changes the stage itself.
2. **Pause or end the whole client:** move all its channel deals. A client whose deals are all Paused or Ended follows them.
3. **Bring it back:** move the deal back to Closed won. History is kept.
4. **Change the account manager:** change the deal or company owner in HubSpot. Slack threads go to the new AM from the next summary.
5. **Mute alerts for a short break without touching HubSpot:** open the client, press **Mute alerts** at the top, pick the **Mute until** date, write **Why**, and press **Mute**.
6. To end a mute early, press **Mute alerts** again and change or remove it.

**A correct result looks like:** Paused channels still show, with no alerts (except "spend with no budget" if money is still going out). Ended channels and clients move to the collapsed "Not active" list. A muted client shows the mute on its page, and alerts start again the day after the mute date. Every change is on Change log with who did it.

![Pause, end or mute a client or channel](img/02-client-header.png)
![Pause, end or mute a client or channel](img/02-mute-dialog.png)

Screenshots are taken in test mode only.
