# Pilot go-live checklist

Pilot go-live is when the app first reads Aperitif's real HubSpot and Windsor data. **Go-live is a pilot with 5 clients, and it comes before UAT** (Austin, 16 Dec 2026): the pilot runs on real data first, and UAT follows it. The pilot runs on Aperitif's own setup (their live HubSpot, Windsor and Slack), so **every item on this checklist must be done before the pilot starts**, not just before UAT. The pilot clients are Leaselab, MUJI, White & Co., Bargain Car Rentals and easyaml.com. Tick each item before switching test mode off on production.

Status as of 18 Dec 2026. The Slack and HubSpot installs are set to be done on 18 Dec, before Joe's break; step-by-step: the "Slack and HubSpot setup for the January pilot" doc in the project.

Earlier status, 16 Dec 2026 (read-only check of Aperitif's HubSpot, `docs/reference/hubspot-mapping.md`).

## Before the pilot: test the real app install (Austin)

- [ ] **Install the project-based HubSpot app end to end in the PPC test account (444017610)** before touching Aperitif's account. Today QA in the test account uses a legacy private-app token, only for the Windsor test, so the proper install hasn't been proven yet. Follow `docs/RUNBOOK.md`, "Connect HubSpot", part A: `hs project upload`, **Install now**, put the app's token, client secret and pipeline id `2459946457` in the Preview environment, then check that a deal stage change reaches the app through the webhook and that the 15-minute check passes. Remove the legacy token afterwards.

## Joe (Aperitif, HubSpot Super Admin)

- [ ] **Give Austin Developer tools access.** HubSpot → Settings → Users & Teams → Austin → Edit permissions → Account tab → switch on **Developer tools**. Without it, Austin can't upload the app (the Projects page says "You don't have access to projects"). If Joe would rather not, he runs the two upload commands himself instead.
- [ ] **Also give Austin App Marketplace access and Edit property settings** (same page). Joe is away for the first week of January when the pilot starts, so these let Austin reinstall the app and add the Client Total Budget field and channel options without him (Austin, 18 Dec 2026).
- [ ] **Install the app** once Austin has uploaded it: Development → Projects → aperitif-ppc-pacing → the app → Distribution → **Install now** → check the scopes → **Connect app**. Full steps: `docs/RUNBOOK.md`, "Connect HubSpot", part B.
- [ ] **Performance Channel options:** add Pinterest Ads and Reddit Ads. Optionally rename "Bing Ads" to "Microsoft Ads" (the app reads either).
- [ ] **Fix the 7 deals set to "Other"**: Aussie Buckets Bing, easyaml.com Bing, easyaml.com ChatGPT, FOX Dental Bing, The Timber Yard ChatGPT, Leaselab Bing & ChatGPT (after the split). Then remove "Other" and make the field required in the Performance Pipeline.
- [ ] **Create Client Total Budget** on companies (number), the client's total monthly media budget.
- [ ] **Split the two combined deals**: "Bargain Car rentals Meta Ads & Tik-tok Ads" into a Meta Ads deal and a TikTok Ads deal; "Leaselab - Bing Ads & ChatGPT Ads" into a Bing/Microsoft Ads deal and a ChatGPT Ads deal.
- [ ] **Fill in budgets** from the pacing sheets: Client Channel Budget on each pilot channel deal (empty on every deal today) and Client Total Budget on each pilot company. Amount is the retainer and isn't used.
- [ ] Not needed any more: PPC Status. A Closed won deal in the Performance Pipeline is the active signal (agreed 15 Dec 2026).

## Austin

- [ ] Create the company property **Client Total Budget** (`client_total_budget`, number) before the upload, since the app's webhooks listen to it.
- [ ] Upload the HubSpot app into Aperitif's account (from the CLI, or the **HubSpot app upload** GitHub Action with the `HUBSPOT_ACCOUNT_ID` and `HUBSPOT_PERSONAL_ACCESS_KEY` repository secrets), and put the token, client secret and pipeline id `62725408` in Vercel, **Production only**; previews keep the test account (runbook part B, steps 2, 3 and 5).
- [ ] Check the webhook and run the 15-minute check with test mode off (runbook part B, steps 6 and 7).
- [ ] **Windsor:** Wendlley and Sophie have joined the Windsor account and connected the 5 pilot clients' ad accounts for each of their channels. The Windsor API key is in Vercel. In the app, every pilot channel deal has its linked account confirmed.
- [ ] **Slack app in Aperitif's workspace** (the build was tested in a burner workspace): create the app again in Aperitif's Slack from `slack/manifest.yaml` in aperitif-shared-services (api.slack.com/apps → Create New App → From a manifest), install it, put its Bot User OAuth Token in the router's Cloudflare secret `SLACK_BOT_TOKEN` (replacing the burner one), put its Signing Secret in Vercel `SLACK_SIGNING_SECRET` (Production and Preview, for `/pacing` and `/performance`), add each person's Slack member ID on the Team page, set the real alerts and test channel names in the router's `BUILDS` in `wrangler.toml` and redeploy, invite the app to both channels, then send a test alert from System health and see it once in Aperitif's test channel. Delete the burner app afterwards.
- [ ] **Flight Extras:** before the 5-client pilot, Austin to check with Joe that he's happy Extras live only in the app (not in HubSpot). HubSpot keeps the normal monthly budget; each Extra, with its reason and sign-off, is kept in the app and its Activity log (Austin, 17 Dec 2026).
- [ ] Turn test mode off on production and check the board shows the 5 pilots with today's figures.

## After go-live

- [ ] Clean-up of the other PPC clients (channels, combined deals, budgets) before switching everyone on.
- [ ] Handover to Aperitif's accounts: `docs/RUNBOOK.md` section 10. The HubSpot app already lives in Aperitif's account, so it needs no step there.
