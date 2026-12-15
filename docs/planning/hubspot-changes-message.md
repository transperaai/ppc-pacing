Hey @Joe,

Here's the list of HubSpot additions and changes needed for the pacing tool.

**Access first:** I don't have editor permissions in HubSpot, so I can't see dropdown options and other field settings. Could you give me editor access for this sprint?

**On each channel deal (Performance Pipeline)**

1. **Performance Channel** (existing dropdown)
   - Make sure all 8 channels are options: Google Ads, Meta Ads, Microsoft Ads (Bing), LinkedIn Ads, TikTok Ads, Pinterest Ads, Reddit Ads and ChatGPT Ads.
   - Re-tag the 6 deals currently set to "Other": Aussie Buckets Bing, easyaml.com Bing, easyaml.com ChatGPT, FOX Dental Bing, Leaselab Bing & ChatGPT, and The Timber Yard ChatGPT. Then retire "Other".
   - Make the field required in the Performance Pipeline.

   Reason: the tool reads the channel from this field, so every deal needs the right one.

2. **Client Channel Budget**: thanks for adding this. It should be a number field in AUD holding the monthly media spend for that channel, excluding our fees and GST.

**On both the client (company) and each channel deal**

3. **PPC Status** (new dropdown: Active / Paused / Offboarding / Ended)
   Reason: "Closed won" says the deal was sold, not whether the client or channel is still running. This tells the tool what to pace, what to keep quiet (Paused) and what to move to a "Not active" list (Ended). History is always kept.

   Question: how do you mark a client or channel that has stopped today?

**On the client (company)**

4. **Client Total Budget** (new number field, AUD)
   The client's total monthly media budget across all channels.

   Reason: it's the number you agree with the client. The tool checks that the channel budgets add up to it, and pings the account manager if they don't.

**Data clean-up**

5. **One deal per channel.** Two deals each cover two channels. Could they be split?
   - "Bargain Car rentals Meta Ads & Tik-tok Ads"
   - "Leaselab - Bing Ads & ChatGPT Ads"
6. **The rest of the PPC clients.** We're cleaning up the 6 pilot clients first. The issues above (channels set to "Other", combined deals, missing budgets) probably show up across the other PPC clients too. Before we switch everyone on, every PPC client will need the same clean-up so the tool reads them correctly. I can send a list of what needs fixing per client once the fields are in.
7. **Filling in budgets.** The budgets need to come across from the pacing sheets into Client Channel Budget and Client Total Budget. Would you rather enter them yourselves, or have the tool import the sheets and write them in after you check a preview?
8. **Account manager.** I'll use the "Account Manager" field on each deal to decide who gets tagged in Slack. Is that right?

**For testing**

9. The pilot is Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI and White & Co. Is there a Pinterest client and a Reddit client we could add, so every channel gets tested on real data?
10. The tool connects through a HubSpot app. It reads companies, deals and owners, and only ever writes four fields: Client Channel Budget, Client Total Budget, and PPC Status on the deal and on the company. Who can approve installing it?

Thanks!
Austin
