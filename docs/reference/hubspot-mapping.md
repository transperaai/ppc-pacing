# HubSpot mapping: Aperitif's portal, the test account, and what the app reads

Recorded 16 Dec 2026. Aperitif's portal (20228153) was read only, through a read-only login; nothing there was changed. The test account is "PPC Pacing Test Account" (444017610), a HubSpot developer test account under Transpera AI's developer account, region ap1.

The test account copies the structure of Aperitif's portal (pipeline, stages, the properties the app uses, how channel deals are named and linked) and holds the 8 seeded clients from the seed reference in `docs/planning/tickets.md`. No real budgets, retainers or client details were copied from Aperitif: budgets are the seeded figures, Amount is left empty.

## Structure

Aperitif groups work as **company (client) → one deal per channel in the Performance Pipeline → tickets on the deal**. Tickets are out of scope for the app.

- Channel deals are named `<Client> - <Channel>` (for example "Aussie Buckets - Google Ads"). 246 of the 256 Performance Pipeline deals follow that pattern; older ones put the website first ("Google Ads - alittlelacey.com.au") and a few have no separator ("easyaml.com Bing Ads"). **The app never reads the deal name for the channel**; it reads Performance Channel, so naming only affects what people see.
- Each channel deal is associated to one company (251 of 256). 2 deals have two companies and 3 have none. The app takes the first associated company HubSpot returns.

## Performance Pipeline

| | Aperitif (20228153) | Test account (444017610) |
| --- | --- | --- |
| Pipeline id (`HUBSPOT_PERFORMANCE_PIPELINE_ID`) | `62725408` | `2459946457` |
| Discovery call scheduled | `122889346` | `4340534775` |
| Qualified to buy | `122889347` | `4340534776` |
| Proposal Meeting Scheduled | `122889348` | `4340534777` |
| Proposal Delivered | `122889349` | `4340535738` |
| Contract sent | `122889350` | `4340535739` |
| Closed won (closed, 100%) | `122889351` | `4340535740` |
| Closed lost (closed, 0%) | `122889352` | `4340535741` |
| Cancelled (closed, 0%) | `1120565826` | `4340535742` |
| Paused (open, 50%) | `2547683776` | `4340535743` |
| Project Complete (closed, 0%) | `1120565827` | `4340535744` |

Aperitif also has Sales, SEO, Outreach Email and HubSpot Shared Selling pipelines. They are not copied; the app ignores every pipeline but this one.

## Properties

| Level | Label | Internal name | Aperitif type | Test account | App reads it as |
| --- | --- | --- | --- | --- | --- |
| Deal | Deal Name | `dealname` | text (built in) | same | `DEAL_PROPS.name`: the channel deal's display name |
| Deal | Pipeline | `pipeline` | built in | same | `DEAL_PROPS.pipeline`: only deals in the Performance Pipeline count |
| Deal | Deal Stage | `dealstage` | built in | same | `DEAL_PROPS.stage`: **the status** (see "Status comes from the deal stage" below) |
| Deal | Performance Channel | `performance_channel` | dropdown: Google Ads, Meta Ads, LinkedIn Ads, Tiktok Ads, Other, Bing Ads, ChatGPT Ads (values = labels) | same options **plus Pinterest Ads and Reddit Ads** for the two seeded clients | `DEAL_PROPS.channel` → `parseChannel`. "Bing Ads" → Microsoft, "Tiktok Ads" → TikTok, "Other" or empty → needs setup |
| Deal | Client Channel Budget | `client_channel_budget` | number | number | `DEAL_PROPS.budget`, monthly budget for the channel |
| Deal | Account Manager | `account_manager` | **HubSpot user** (dropdown of owners; the value is an owner id) | HubSpot user | `DEAL_PROPS.accountManager`; owner ids are turned into names through the owners API |
| Deal | Amount | `amount` | number: the agency retainer for the channel, **not** the media budget (confirmed by Wendlley) | left empty | **never read** (a test checks it isn't in the property list) |
| Deal | Deal owner | `hubspot_owner_id` | HubSpot user | same | not read |
| Company | Company name | `name` | built in | same | `COMPANY_PROPS.name` |
| Company | Client Total Budget | `client_total_budget` | **does not exist yet** | number | `COMPANY_PROPS.totalBudget` |
| Company | Company owner | `hubspot_owner_id` | HubSpot user | same | `COMPANY_PROPS.owner` (AM when the "company owner as AM" setting is on) |
| Company | Merged ids | `hs_merged_object_ids` | built in | same | `COMPANY_PROPS.mergedIds` |
| Company | Status | `status` | dropdown: Signed, not yet started; Current; Project; Paused; Cancelled - Winback | copied | not read |

Other Aperitif fields that hold budgets as free text and that the app does not read: on companies, Google Ads Monthly Budget (`google_ads_monthly_budget`), Monthly Meta Ads budget (`monthly_meta_ads_budget`) and Monthly media budget (`monthly_media_budget`), all single-line text. They were not copied.

## Status comes from the deal stage

Agreed with Joe on 15 Dec 2026: "Closed won in the performance marketing pipeline is an active client". There is no PPC Status field. The app reads the Performance Pipeline's stages (`GET /crm/v3/pipelines/deals/{id}`) and maps each one (`stageStatuses` in `src/lib/hubspot/fields.ts`):

| Stage | Status in the app |
| --- | --- |
| Closed won (closed, 100%) | Active: paced and alerted |
| Paused | Paused: shown, no alerts |
| Closed lost, Cancelled, Project Complete (closed, 0%) | Ended, but only for a deal the app already has; otherwise ignored |
| Discovery call scheduled to Contract sent (open) | Not a client yet: ignored |

A company is a client when it has at least one Closed won or Paused deal. Its status follows its deals: Active if any deal is, else Paused, else Ended. Pointed at Aperitif today, that brings in the companies behind the 112 Closed won and 19 Paused deals, and leaves out the 60 lost, 53 cancelled and 11 open ones.

## Seeded data in the test account

All 8 seeded companies: Status Current, owner Austin. All their deals: Performance Pipeline, Closed won, Account Manager and owner Austin (the test account has one user, so the seed's AM names can't be reproduced as owners). Deal names follow Aperitif's `<Client> - <Channel>` pattern; Microsoft uses Aperitif's current "Bing Ads" option.

| Company (id) | Client Total Budget | Channel deals (deal id): Client Channel Budget |
| --- | --- | --- |
| Aussie Buckets (`315795901937`) | 10,000 | Google Ads (`320831734216`) 6,000 · Meta Ads (`320837115323`) 3,000 · Bing Ads (`320789096909`) 1,000 |
| Bargain Car Rentals (`315742446067`) | 24,000 | Google Ads (`320837115324`) 15,000 · Meta Ads (`320778229209`) 6,000 · Tiktok Ads (`320844280305`) 3,000 |
| easyaml.com (`315810267599`) | 4,800 | Google Ads (`320835318213`) 2,000 · LinkedIn Ads (`320789096910`) 1,200 · Meta Ads (`320858679772`) 800 · ChatGPT Ads (`320783707606`) 500 · Bing Ads (`320783707608`) 300 |
| Leaselab (`315744250313`) | 14,000 | Google Ads (`320862126544`) 8,000 · Meta Ads (`320863786426`) 4,000 · Bing Ads (`320837115325`) 1,500 · ChatGPT Ads (`320856889792`) 500 |
| MUJI (`315755036109`) | 10,000 | Meta Ads (`320840650217`) 5,000 · Tiktok Ads (`320835318215`) 2,500 · Google Ads (`320785490379`) 2,500 |
| White & Co. (`315779702224`) | 15,000 | Google Ads (`320785490380`) 9,000 · Meta Ads (`320844280307`) 6,000 |
| Seeded Pinterest Co. (`315740646904`) | 2,000 | Pinterest Ads (`320842476005`) 2,000 |
| Seeded Reddit Co. (`315795901938`) | 1,500 | Reddit Ads (`320829839818`) 1,500 |

Two more companies check that the stage rule leaves the right things out: **Seeded Lost Client** (`315744250354`) with a Closed lost Google Ads deal (`320828113366`), and **Seeded Prospect** (`315728062965`) with a Contract sent Meta Ads deal (`320837117407`). Neither should appear in the app.

The test account briefly had PPC Status fields on deals and companies; they were archived once the deal stage was agreed as the status, so the test account matches Aperitif.

The two deals Aperitif still combines (Bargain Car Rentals Meta & TikTok, Leaselab Bing & ChatGPT) are seeded already split, as the seed reference and the HubSpot change request ask.

## Where Aperitif's real setup differs from what ticket #4 assumes

1. **Status.** Ticket #4 expected a PPC Status field on deals and companies. Aperitif doesn't have one, and Joe confirmed Closed won is the signal, so the app now uses the deal stage (above). Without that change the app would have brought in all 256 Performance Pipeline deals, including lost, cancelled and pre-sale ones, as live clients.
2. **Client Total Budget doesn't exist yet.** Until it does, every client shows no total and the "channel budgets add up" check can't run.
3. **Client Channel Budget exists but is empty on all 256 Performance Pipeline deals.** Budgets still live in the pacing sheets. Until they're copied in, every channel shows "no budget". Amount is the retainer and is never used instead.
4. **Performance Channel**: 87 of the 256 deals have no channel and 7 use "Other" (the Bing and ChatGPT deals). There is no Pinterest or Reddit option and no "Microsoft Ads"; Aperitif uses "Bing Ads" and "Tiktok Ads", which the app already maps. No code change is needed for the labels.
5. **Account Manager is a HubSpot user field**, so its value is an owner id, not a name. The app already turns owner ids into names (`ownerNames` in `reconcile.ts`), so this works, but it needs the `crm.objects.owners.read` scope, which the app requests.
6. **A few deals have two companies or none** (2 and 3). The app takes the first associated company HubSpot returns for a deal with two, and silently skips a deal with none (it is read per company). Worth a setup flag later.

## Connecting the app to the test account

Follow `docs/RUNBOOK.md`, "Connect HubSpot", with these values:

- Step 1 (field names): already match `src/lib/hubspot/fields.ts`; nothing to change.
- Step 2: pipeline id `2459946457`.
- Step 3: `hs account auth` against the **PPC Pacing Test Account** (444017610), not Aperitif.
- Step 7: `HUBSPOT_PERFORMANCE_PIPELINE_ID=2459946457`, plus the test app's access token and client secret.

When Aperitif's portal is connected for real, change the pipeline id to `62725408` and the token and secret to the ones from Aperitif's install.
