Hi Joe, Sophie, Wendlley, Julia,

As promised, here are the HubSpot changes the pacing tool needs, all in one place. Nothing gets deleted or renamed, and the retainer (Amount) stays exactly as it is. Could you confirm each item, or tell me if something already exists under another name?

**On each channel deal (Performance Pipeline)**

1. **Performance Channel** (dropdown, already exists)
   - Change: add the options Microsoft Ads, ChatGPT Ads, Pinterest Ads and Reddit Ads, stop using "Other", and make the field required in the Performance Pipeline.
   - Why: the tool reads the channel from this field instead of guessing from the deal name. Right now Bing and ChatGPT deals are set to "Other", so the tool can't tell them apart.

2. **Client Channel Budget** (new number field, AUD)
   - What it holds: the monthly media budget for that channel, meaning ad spend only, excluding our fees and GST.
   - Why: budgets currently live across 3+ pacing sheets. One field per deal gives one place to look, and the tool reads it (and updates it when someone changes a budget in the tool, with a confirmation step).
   - Can you confirm this doesn't already exist somewhere?

3. **PPC Status** (new dropdown: Active / Paused / Offboarding / Ended)
   - Why: "Closed won" tells us the deal was sold, not whether the channel is still running. This tells the tool what to pace, what to keep quiet (Paused) and what to move to "Not active" (Ended). History is always kept.
   - How do you mark a channel that has stopped today? Do you change the stage, close it as lost, or something else?

**On the company (client)**

4. **Client Total Budget** (new number field, AUD)
   - What it holds: the client's total monthly media budget across all channels.
   - Why: it gives you a client-level number to agree with the client. The tool checks that the channel budgets add up to it, and pings the account manager if they don't.

**One-off clean-ups**

5. **One deal per channel.** Two deals currently cover two channels: "Bargain Car rentals Meta Ads & Tik-tok Ads" and "Leaselab - Bing Ads & ChatGPT Ads". Could each be split into one deal per channel? Going forward, every new PPC channel would be its own deal.
6. **Filling in the budgets.** Once the fields exist, the budgets need to come across from the pacing sheets. Do you want to enter them yourselves, or should the tool import the sheets and write them in after you've checked a preview?
7. **Account manager.** I'll use the existing "Account Manager" field on each deal to decide who gets tagged in Slack. Is that right, or should it be the company owner?

**For testing**

8. The pilot runs on Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI and White & Co. Is there a Pinterest client and a Reddit client we could add, so every channel is tested on real data?
9. HubSpot access: the tool connects through a HubSpot app. It reads companies, deals and owners, and writes only items 2, 3 and 4. Who can approve installing it?

Thanks! Once these are confirmed, I'll lock in the build plan.
Austin
