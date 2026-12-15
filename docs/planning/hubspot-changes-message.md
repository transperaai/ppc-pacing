Hey @Joe,

Here's the list of HubSpot additions and changes needed for the pacing tool. I've grouped them by level: the **client level** (the company), the **channel deal level** (each channel's deal in the Performance Pipeline) and the **ticket level** (the tickets under each channel deal).

**HubSpot read & write access**
I currently don't have editor permissions in HubSpot, so I can't see dropdown options and other field settings. Could you give me editor access for this sprint?

**Channel deal level**

1. **Performance Channel** (existing dropdown)
   - Make sure all 8 channels are options: Google Ads, Meta Ads, Microsoft Ads (Bing), LinkedIn Ads, TikTok Ads, Pinterest Ads, Reddit Ads and ChatGPT Ads.
   - Re-tag the 6 channel deals currently set to "Other": Aussie Buckets Bing, easyaml.com Bing, easyaml.com ChatGPT, FOX Dental Bing, Leaselab Bing & ChatGPT, and The Timber Yard ChatGPT. Then retire "Other".
   - Make the field required in the Performance Pipeline.

   Reason: the pacing tool reads the channel from this field, so every channel deal needs the right information and identifiers.

2. **Client Channel Budget** (number field)
   Thanks for adding this. It could be ignorance or a lack of permissions on my side, but I can't see it on existing channel deals.

3. **PPC Status** (new dropdown: Active / Paused / Ended)
   Also added at the client level (see 4).

   Reason: "Closed won" says the deal was sold, not whether the channel is still running. This tells the tool what to pace, what to keep quiet (Paused) and what to move to a "Not active" list (Ended). History is always kept.

**Client level**

4. **PPC Status** (new dropdown: Active / Paused / Ended)
   Same field as 3, for the client as a whole. If the client is Paused or Ended, all its channel deals follow.

5. **Client Total Budget** (new number field)
   The client's total monthly media budget across all channels.

   Reason: it will serve as the agreed point of truth. The tool checks that the channel deal budgets add up to it, and pings the account manager if they don't.

**Ticket level**

No changes. The pacing tool doesn't read or write tickets.

**Data clean-up**

6. **One channel deal per channel.** Two deals each cover two channels and need splitting:
   - "Bargain Car rentals Meta Ads & Tik-tok Ads"
   - "Leaselab - Bing Ads & ChatGPT Ads"
7. **The rest of the PPC clients.** We're cleaning up the 6 pilot clients first. The issues above (channels set to "Other", combined deals, missing budgets) probably show up across the other PPC clients too. Before we switch everyone on, every PPC client will need the same clean-up so the tool reads them correctly. I can send a list of what needs fixing per client once the fields are in.
8. **Filling in budgets.** The budgets need to come across from the pacing sheets into Client Channel Budget (channel deal level) and Client Total Budget (client level). We could use Breeze AI to do this, or do it manually.

**For testing**

9. **Pilot clients:** Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI and White & Co.
10. **HubSpot app:** the tool connects through a HubSpot app. It reads companies, deals and owners, and only ever writes four fields: Client Channel Budget and PPC Status at the channel deal level, and Client Total Budget and PPC Status at the client level.

**Questions**

1. Can you give me editor access to HubSpot for this sprint?
2. Is Client Channel Budget visible on existing channel deals, or is it a permissions issue on my side?
3. How do you mark a client or channel that has stopped today? Depending on how clear it is, I could wire that in as the identifier instead of PPC Status.
4. Can the two combined deals be split into one channel deal each?
5. For filling in budgets, would you like to use Breeze AI or do it manually?
6. I'll use the "Account Manager" field at the channel deal level to decide who gets tagged in Slack. Is that okay?
7. Is there a Pinterest client and a Reddit client we could add to the pilot, so every channel gets tested on real data?
8. Who can approve installing the HubSpot app?

Thanks!
Austin
