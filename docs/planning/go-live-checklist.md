# Pilot go-live checklist

Pilot go-live is when the app first reads Aperitif's real HubSpot and Windsor data. The pilot clients are Leaselab, MUJI, White & Co., Bargain Car Rentals and easyaml.com. Tick each item before switching test mode off on production.

Status as of 16 Dec 2026 (read-only check of Aperitif's HubSpot, `docs/reference/hubspot-mapping.md`).

## Joe (Aperitif, HubSpot Super Admin)

- [ ] **Give Austin Developer tools access.** HubSpot → Settings → Users & Teams → Austin → Edit permissions → Account tab → switch on **Developer tools**. Without it, Austin can't upload the app (the Projects page says "You don't have access to projects"). If Joe would rather not, he runs the two upload commands himself instead.
- [ ] **Install the app** once Austin has uploaded it: Development → Projects → aperitif-ppc-pacing → the app → Distribution → **Install now** → check the scopes → **Connect app**. Full steps: `docs/RUNBOOK.md`, "Connect HubSpot", part B.
- [ ] **Performance Channel options:** add Pinterest Ads and Reddit Ads. Optionally rename "Bing Ads" to "Microsoft Ads" (the app reads either).
- [ ] **Fix the 7 deals set to "Other"**: Aussie Buckets Bing, easyaml.com Bing, easyaml.com ChatGPT, FOX Dental Bing, The Timber Yard ChatGPT, Leaselab Bing & ChatGPT (after the split). Then remove "Other" and make the field required in the Performance Pipeline.
- [ ] **Create Client Total Budget** on companies (number), the client's total monthly media budget.
- [ ] **Split the two combined deals**: "Bargain Car rentals Meta Ads & Tik-tok Ads" into a Meta Ads deal and a TikTok Ads deal; "Leaselab - Bing Ads & ChatGPT Ads" into a Bing/Microsoft Ads deal and a ChatGPT Ads deal.
- [ ] **Fill in budgets** from the pacing sheets: Client Channel Budget on each pilot channel deal (empty on every deal today) and Client Total Budget on each pilot company. Amount is the retainer and isn't used.
- [ ] Not needed any more: PPC Status. A Closed won deal in the Performance Pipeline is the active signal (agreed 15 Dec 2026).

## Austin

- [ ] Upload the HubSpot app into Aperitif's account and put the token, client secret and pipeline id `62725408` in Vercel (runbook part B, steps 2, 3 and 5).
- [ ] Check the webhook and run the 15-minute check with test mode off (runbook part B, steps 6 and 7).
- [ ] **Windsor:** Wendlley and Sophie have joined the Windsor account and connected the 5 pilot clients' ad accounts for each of their channels. The Windsor API key is in Vercel. In the app, every pilot channel deal has its linked account confirmed.
- [ ] Turn test mode off on production and check the board shows the 5 pilots with today's figures.

## After go-live

- [ ] Clean-up of the other PPC clients (channels, combined deals, budgets) before switching everyone on.
- [ ] Handover to Aperitif's accounts: `docs/RUNBOOK.md` section 10. The HubSpot app already lives in Aperitif's account, so it needs no step there.
