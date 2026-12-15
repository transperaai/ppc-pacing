Hey @Joe,

Here's the list of HubSpot additions and changes needed for the pacing tool. I've grouped them by level: the **client level** (the company) and the **channel deal level** (each channel's deal in the Performance Pipeline). Each item says exactly what to do. There's a summary of my questions at the end as well.

**HubSpot read & write access**
I currently don't have editor permissions in HubSpot, so I can't see dropdown options and other field settings. Could you give me editor access for this sprint?

**Channel deal level**

1. **Performance Channel** (existing dropdown, edit it)
   What to do:
   - Add any of these options that are missing, so all 8 channels exist: Google Ads, Meta Ads, Microsoft Ads (Bing), LinkedIn Ads, TikTok Ads, Pinterest Ads, Reddit Ads, ChatGPT Ads.
   - Change these 6 channel deals from "Other" to their real channel: Aussie Buckets Bing → Microsoft Ads, easyaml.com Bing → Microsoft Ads, easyaml.com ChatGPT → ChatGPT Ads, FOX Dental Bing → Microsoft Ads, The Timber Yard ChatGPT → ChatGPT Ads, and Leaselab Bing & ChatGPT (once it's split, see 6).
   - Remove the "Other" option.
   - Set the field to required in the Performance Pipeline.

   Reason: the pacing tool reads the channel from this field, so every channel deal needs the right information and identifiers.

2. **Client Channel Budget** (number field, already created, check it)
   What to do:
   - Make sure it shows on every channel deal in the Performance Pipeline, including existing ones. I can't see it on existing channel deals, though that could be my permissions.

3. **PPC Status** (new dropdown, create it)
   What to do:
   - Create a dropdown property on deals called "PPC Status" with the options Active, Paused and Ended.
   - Set it to Active on every channel deal that's currently running.

   Reason: "Closed won" says the deal was sold, not whether the channel is still running. This tells the tool what to pace, what to keep quiet (Paused) and what to move to a "Not active" list (Ended). History is always kept.

**Client level**

4. **PPC Status** (new dropdown, create it)
   What to do:
   - Create the same "PPC Status" dropdown on companies, with the options Active, Paused and Ended.
   - Set it to Active on every current PPC client.

   If a client is Paused or Ended, all its channel deals follow.

5. **Client Total Budget** (new number field, create it)
   What to do:
   - Create a number property on companies called "Client Total Budget", for the client's total monthly media budget across all channels.

   Reason: it will serve as the agreed point of truth. The tool checks that the channel deal budgets add up to it, and pings the account manager if they don't.

**Data clean-up**

6. **One channel deal per channel.** Two deals each cover two channels.
   What to do: split each into two channel deals, one per channel, each with its own Performance Channel and Client Channel Budget:
   - "Bargain Car rentals Meta Ads & Tik-tok Ads" → a Meta Ads deal and a TikTok Ads deal
   - "Leaselab - Bing Ads & ChatGPT Ads" → a Microsoft Ads deal and a ChatGPT Ads deal

7. **The rest of the PPC clients.** We're cleaning up the 6 pilot clients first. The issues above (channels set to "Other", combined deals, missing budgets) probably show up across the other PPC clients too. Before we switch everyone on, every PPC client will need the same clean-up so the tool reads them correctly. I can send a list of what needs fixing per client once the fields are in.

8. **Filling in budgets.**
   What to do: copy the budgets from the pacing sheets into Client Channel Budget (channel deal level) and Client Total Budget (client level). We could use Breeze AI to do this, or do it manually.

**Questions**

1. Can you give me editor access to HubSpot for this sprint?
2. Is Client Channel Budget visible on existing channel deals, or is it a permissions issue on my side?
3. How do you mark a client or channel that has stopped today? Depending on how clear it is, I could wire that in as the identifier instead of PPC Status.
4. Can the two combined deals be split into one channel deal each?
5. For filling in budgets, would you like to use Breeze AI or do it manually?
6. I'll use the "Account Manager" field at the channel deal level to decide who gets tagged in Slack. Is that okay?
7. Is there a Pinterest client and a Reddit client we could add to the pilot, so every channel gets tested on real data?

Thanks!
Austin
