Hi Joe, Sophie, Wendlley, Julia,

Here's the full list of HubSpot changes for the pacing tool, so it all lines up with the build. Nothing gets deleted or renamed, and Amount stays as the retainer.

**Already done, thanks Joe**
- **Client Channel Budget** (deal) is live. Please make sure it's a number field in AUD that holds the monthly media spend for that channel, excluding our fees and GST.

**On each channel deal (Performance Pipeline)**

1. **Performance Channel** (existing dropdown)
   - Make sure all 8 channels are options: Google Ads, Meta Ads, Microsoft Ads (Bing), LinkedIn Ads, TikTok Ads, Pinterest Ads, Reddit Ads and ChatGPT Ads.
   - Re-tag the 6 deals currently set to "Other": Aussie Buckets Bing, easyaml.com Bing, easyaml.com ChatGPT, FOX Dental Bing, Leaselab Bing & ChatGPT, and The Timber Yard ChatGPT. Then retire "Other".
   - Make the field required in the Performance Pipeline.
   - Why: the tool reads the channel from this field, so every deal needs the right one.

2. **PPC Status** (new dropdown: Active / Paused / Offboarding / Ended)
   - Why: "Closed won" says the deal was sold, not whether the channel is still running. This tells the tool what to pace, what to keep quiet (Paused) and what to move to a "Not active" list (Ended). History is always kept.
   - Question: how do you mark a channel that has stopped today?

**On the company (client)**

3. **Client Total Budget** (new number field, AUD)
   - The client's total monthly media budget across all channels.
   - Why: it's the number you agree with the client. The tool checks that the channel budgets add up to it, and pings the account manager if they don't.

**One-off clean-ups**

4. **One deal per channel.** Two deals each cover two channels. Could they be split?
   - "Bargain Car rentals Meta Ads & Tik-tok Ads"
   - "Leaselab - Bing Ads & ChatGPT Ads"
5. **Filling in budgets.** The budgets need to come across from the pacing sheets into Client Channel Budget and Client Total Budget. Would you rather enter them yourselves, or have the tool import the sheets and write them in after you check a preview?
6. **Account manager.** I'll use the "Account Manager" field on each deal to decide who gets tagged in Slack. Is that right?

**For testing**

7. The pilot is Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI and White & Co. Is there a Pinterest client and a Reddit client we could add, so every channel gets tested on real data?
8. The tool connects through a HubSpot app. It reads companies, deals and owners, and only ever writes three fields: Client Channel Budget, PPC Status and Client Total Budget. Who can approve installing it?

Thanks!
Austin
