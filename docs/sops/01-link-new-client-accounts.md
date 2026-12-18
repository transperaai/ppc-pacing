# SOP: Link a new client's ad accounts

**Purpose:** A new client's spend is only paced once each of its Windsor ad accounts is linked to the right channel deal. Nothing links by itself, so a person checks each match.
**Who:** Editor or Admin
**Flows:** F-01, F-02, F-03

1. Make sure the client exists in HubSpot first: the company, and one deal per channel in the Performance Pipeline at Closed won, with Performance Channel and Client Channel Budget filled in. The app picks it up within a minute.
2. Connect the client's ad accounts in Windsor.ai (Windsor's own screen). The app only reads Windsor; it never adds accounts.
3. In the app, open **Clients & accounts → Ad accounts**. New accounts appear under **Needs linking** after the 6:00 load, or straight away if you press **Check Windsor now**.
4. For each account, check the suggested channel deal in the drop-down (for example "Looks like Bargain Car Rentals · Google Ads, 99% match"). Change it if it's wrong.
5. Press **Confirm**. If the account doesn't belong to any client (an old or test account), press **Ignore** instead.
6. To undo a link later, press **Edit** on the account's row in the list below, give a reason and unlink it. It goes back to Needs linking.

**A correct result looks like:** The account moves from Needs linking into the list, showing its client and channel. Pacing for that channel starts from the next load; until then the client page says "Waiting for data". A channel can have more than one account; their spend is added together.

**Good to know:**
- An account nobody links is listed as "Unmapped" in the 9:00 summary every day, so its spend is never silently missed.
- A channel deal with a budget but no linked account shows "Budget but nothing to pace".

![Link a new client's ad accounts](img/01-link-accounts.png)

Screenshots are taken in test mode only.
