# Tickets: full specs (draft for approval, 15 Dec 2026)

Each ticket below becomes one GitHub issue. Sections:
- **What was built** (added when the ticket is finished, at the top of the issue and its pull request): plain English on what Joe or a consultant can now do, which part of the vision it delivers, why it matters and what isn't there yet.
- **User stories**: who it's for, what they want and why, what it should feel like, and things to explore on your own. QA starts here.
- **What to build**: the end-to-end behaviour.
- **Logic baked in**: every rule the code enforces, so you can see exactly what was built.
- **Acceptance criteria**: automated tests that must pass (they trace to `maintenance/acceptance-criteria.md`).
- **Done looks like (scenarios)**: Given / When / Then examples on the seeded pilot data, each traced to a flow, an AC and the vision. This is the state of done you compare against; every PR shows each one working.
- **QA checklist**: what you (or Joe) click through on the preview link before merging, each under a minute.
- **Covers / Blocked by**.

**Design:** every ticket lays its screens out exactly as the matching prototype screen (placement, order, grouping, controls, columns; map and reference shots in `docs/reference/prototype/screens/`) and builds them from the design system (`docs/design-system.md`): tokens, `@/components/ui` and the app shell, checked on the Design kit page. The PR shows each built screen next to its prototype screen and lists any departure from the prototype's layout, with the reason, for Austin to approve. "What to build" names the kit components a screen uses; a ticket that needs a new component adds it to the kit in the same PR. Pacing status in tables is a pill, never a small bar; the big `ProgressBar` is for the client page. QA checklists include a quick look at new screens in dark mode and at phone width.

Terminology: **client level** = HubSpot company; **channel deal level** = one Performance Pipeline deal per channel; **linked account** = a Windsor ad account confirmed against a channel deal.

## Seed reference (used by every done scenario)

Test mode loads the 6 pilot clients with their real HubSpot channel deals and AMs, plus two seeded clients for the channels no pilot uses. Channels and AMs come from the HubSpot export; the budgets are seeded figures (HubSpot's Amount is the retainer, not the budget), so the scenarios can quote exact numbers. "Today" in a scenario is 15 Dec 2026 (morning load has spend to 14 Dec; December has 31 days) unless it says otherwise.

| Client (size band) | AM | Channel deals: Client Channel Budget / month | Client Total Budget |
| --- | --- | --- | --- |
| Aussie Buckets (Medium) | Shrishti | Google Ads $6,000 · Meta $3,000 · Microsoft $1,000 | $10,000 |
| Bargain Car Rentals (Large) | Wendlley | Google Ads $15,000 · Meta $6,000 · TikTok $3,000 | $24,000 |
| easyaml.com (Small) | Shrishti | Google Ads $2,000 · LinkedIn $1,200 · Meta $800 · ChatGPT $500 · Microsoft $300 | $4,800 |
| Leaselab (Medium) | Wendlley | Google Ads $8,000 · Meta $4,000 · Microsoft $1,500 · ChatGPT $500 | $14,000 |
| MUJI (Medium) | Wendlley | Meta $5,000 · TikTok $2,500 · Google Ads $2,500 | $10,000 |
| White & Co. (Medium) | Sophie | Google Ads $9,000 · Meta $6,000 | $15,000 |
| Seeded Pinterest Co. (Small) | Sophie | Pinterest $2,000 | $2,000 |
| Seeded Reddit Co. (Small) | Sophie | Reddit $1,500 | $1,500 |

Worked figures used below: Aussie Buckets Google expected to 14 Dec = $6,000 × 14/31 = $2,709.68.

Windsor accounts (ticket #8): every deal above has its own Windsor account, linked as if an AM had confirmed it (Aussie Buckets' Google account is named "Aussie Buckets AU" in Windsor). Windsor also lists three accounts no deal claims, so they start in Needs linking: easyaml.com US (Google, USD), Bargain Car Rentals NZ (Google, $200 on 14 Dec; Bargain Car Rentals' own Google account spent $300 that day) and Harbour Physio (Meta, no client). "MUJI Online Store" (Google) isn't in Windsor until "Connect in Windsor" on System health. Resetting the seed puts all of this back.

---

## #1 App skeleton, Google sign-in and roles
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an Aperitif staff member, I want to sign in with my work Google account in one click, so that I never manage another password and only our team can see client spend.  
_Flows F-23 · proved by done scenarios 1, 3_

**What it should feel like:** It should feel like opening any Google Workspace tool: one click, straight onto the board. Someone outside Aperitif should hit a polite dead end, not an error page. When someone leaves, you should feel sure their access is gone that minute.

**Explore on your own:**
- Try every Google account you have, personal and work, and see which get in.
- Deactivate yourself as a test user mid-task in another browser and see how quickly it bites.

**Story 2.** As the Admin (Joe), I want each person to only be able to change what their role allows, so that a Viewer can't accidentally move a client's budget.  
_Flows F-23 · proved by done scenarios 2, 4_

**What it should feel like:** Viewers should never even see buttons they can't use, so nothing tempts them. If something slips through, the server should still say no. You should trust the roles without having to police them.

**Explore on your own:**
- Sign in as a Viewer and hunt for any way to change anything.
- Switch a user's role and see whether the menu changes straight away or needs a refresh.

**What to build:** A Next.js app on Vercel (preview per branch) with Supabase, Google sign-in restricted to Aperitif's Google Workspace, and three roles checked on the server.
**Logic baked in:**
- Sign-in only with Google (Supabase Auth Google OAuth). Only emails on the allowed domain(s) (setting; default aperitif.agency) and invited users can sign in; anyone else sees "Ask an Admin to invite you".
- New invited users are Viewer. Roles: Viewer (see all except Settings, System health, Team), Editor (+ budgets, links, KPI targets, flights, client status), Admin (everything).
- Every write endpoint checks the role on the server; hiding buttons is cosmetic only.
- Every sign-in and sign-out is written to a sign-in log. Deactivated users are signed out at once and can't sign back in.
- Repo rules: tests run on every PR, gitleaks secret scan, Sentry with a release tag per deploy, pnpm minimum release age (7 days security / 30 days other via monthly round), Dependabot with 30-day cooldown, only the operator merges to main.
**Acceptance criteria:**
- [ ] A Viewer, Editor and Admin calling each write endpoint directly get allowed/denied exactly per the role table (AC-12 roles part).
- [ ] A non-allowed Google account can't sign in.
- [ ] A deactivated user's session ends within 1 minute.
- [ ] CI blocks a PR with a failing test or a committed secret.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Only Aperitif staff get in** (F-23 · AC-12 · Vision §10 (your team runs it))  
   Given Joe has been invited as Admin and a personal Gmail has not.  
   When each signs in with Google on the preview link.  
   Then Joe lands on the empty pacing board with his name and role in the menu; the Gmail sees "Ask an Admin to invite you" and gets no further.
2. **Roles decide what each person can change** (F-23 · AC-12)  
   Given Shrishti is a Viewer.  
   When she opens a client, and someone calls the budget-save endpoint directly with her session.  
   Then she sees no Edit budget, Settings or Team; the direct call is refused by the server and logged.
3. **Leaving the team ends access at once** (F-23 · AC-12)  
   Given Wendlley is signed in on another browser.  
   When Joe deactivates him on Team.  
   Then Wendlley's next click signs him out within 1 minute and he can't sign back in; the sign-in log shows both events.
4. **Bad code can't reach main** (Maintenance kit A18–A22)  
   Given a PR with a failing test, and one with a committed API key.  
   When CI runs.  
   Then both PRs show a red check and can't be merged.
**QA checklist:**
- [ ] Open the preview link, sign in with an aperitif.agency Google account: lands on the empty board.
- [ ] Try a personal Gmail: refused with the invite message.
- [ ] As Admin, switch a test user Viewer → Editor → Admin and confirm the menu changes.
- [ ] Deactivate the test user in another browser: they're signed out.
**Covers:** AC-12 (roles) · F-23 · A18, A19, A21, A22 · **Blocked by:** none

## #2 Records, settings history and change log
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As the Admin (Joe), I want every change in the app recorded with who, when, what and why, and to undo any of them in one click, so that I can always answer "who changed this?" and fix mistakes without a developer.  
_Flows F-22 · proved by done scenarios 1, 2, 3_

**What it should feel like:** The change log should read like a plain diary, not a database dump. Undo should feel safe and boring: one click, the old value is back, and the undo itself is recorded. You should never wonder where a number came from.

**Explore on your own:**
- Change a setting three times, then try to get back to the very first value.
- Set a value globally and for one client, then ask the app which one MUJI is using and why.

**Story 2.** As the Admin (Joe), I want a job that quietly loads nothing to show as failed, not green, so that a silent failure can never pass as a quiet day.  
_Flows F-25 · proved by done scenarios 4_

**What it should feel like:** Green should always mean it really worked. An empty run where data was expected should look as broken as a crash.

**Explore on your own:**
- Make a load return nothing in test mode and see how the runs list shows it.

**What to build:** The shared records every feature writes into.
**Logic baked in:**
- Runs table: every job writes start, finish, result, record count; a job with zero records where some are expected is marked failed.
- Error records go to Sentry with step, user, version and masked input.
- Settings table with four scopes: global (G), size band (B), client (C), client + channel (CC). The most specific value wins. Each read returns the value and where it came from.
- Every settings save writes who, when, old, new, reason. Restore puts any earlier version back in one click (and is itself logged).
- Change log: one row per change across the app (budgets, links, statuses, KPI targets, settings), with filters All / App / HubSpot / System, and a detail pop-up with before/after, why and Restore where restorable.
**Acceptance criteria:**
- [ ] Restoring a setting puts the old value back at each scope (AC-12 restore).
- [ ] The effective value resolves C over B over G, and CC over C.
- [ ] A job that writes zero records where some are expected shows as failed.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Every setting change is traceable** (F-22 · AC-12 · Vision §6 (every change logged))  
   Given the global critical-overspend threshold is +15%.  
   When Joe changes it to +20% with reason "Testing".  
   Then Change log shows Joe, the time, +15% → +20% and "Testing"; Settings shows +20% with "Normal value".
2. **One click puts it back** (F-22 · AC-12)  
   Given the change above.  
   When Joe clicks Restore on that row.  
   Then the threshold is +15% again and a new row says "Restored" by Joe.
3. **The most specific value wins** (F-22 · AC-12)  
   Given global +15%, Medium band +12%, and an Aussie Buckets client exception +10%.  
   When Joe looks at the effective value for Aussie Buckets and for MUJI (Medium, no exception).  
   Then Aussie Buckets shows +10% "from client"; MUJI shows +12% "from size band".
4. **A job that loads nothing is a failure, not a success** (F-25 · Maintenance kit A2)  
   Given a seeded load that returns zero rows for accounts that should have spend.  
   When the run finishes.  
   Then the runs table marks it failed with the record count 0, not green.
**QA checklist:**
- [ ] Change a test setting, open Change log: the row shows you, the time, old → new and your reason.
- [ ] Click Restore: the old value is back and a new log row says "Restored".
**Covers:** AC-12 · F-22 · A1, A2, A7, A23 · **Blocked by:** #1

## #3 Test mode and seeded pilot data
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As Austin or Joe testing the app, I want a test mode that runs the real app on fake but realistic pilot data, so that I can try anything, including breaking it, without touching HubSpot, Windsor, Slack or a real client.  
_Flows F-29 · proved by done scenarios 1, 2, 3, 4_

**What it should feel like:** It should feel like a flight simulator. It's obviously test mode (the banner never lets you forget), it behaves exactly like the real thing, and you can be reckless. The seeded pilots should look like the clients you know, so a wrong number jumps out at you.

**Explore on your own:**
- Do the most damaging thing you can think of in test mode, then check HubSpot and Slack for any trace.
- Reset the seed and see whether everything comes back exactly the same.

**What to build:** One Admin switch that runs the real app with nothing real happening.
**Logic baked in:**
- In test mode, Windsor, HubSpot and Slack calls go to saved fake responses; nothing is written to HubSpot or posted to real Slack (messages go to a test log / test channel).
- Seed data: the 6 pilot clients (Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI, White & Co.) with their real channel structure, plus a seeded Pinterest and Reddit client, and the edge cases every AC needs.
- Seeded budgets, AMs and size bands exactly as the seed reference table in `docs/planning/tickets.md`, so every ticket's done scenarios give the same numbers.
- Separate AI budget in test mode.
- A clear "TEST MODE" banner on every screen.
- Replay: any logged input can be re-run in test mode (used by /diagnose).
**Acceptance criteria:**
- [ ] With test mode on, no outbound call reaches HubSpot, Windsor or Slack (asserted by the HTTP layer).
- [ ] Seed loads the same data every time.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Test mode is the real app with nothing real happening** (F-29 · Maintenance kit A8)  
   Given test mode is switched on by Joe.  
   When he opens the board.  
   Then a "TEST MODE" banner is on every screen and the board shows the 8 seeded clients from the seed reference with their channels and AMs.
2. **Nothing leaves the building** (F-29)  
   Given test mode is on.  
   When a budget save, a Slack summary and a Windsor load all run.  
   Then no call reaches HubSpot, Windsor or real Slack (the HTTP log shows only fake responses); Slack messages appear in the test log/channel.
3. **The seed is the same every time** (F-29)  
   Given the seed has loaded once.  
   When Joe resets and reloads it.  
   Then every client, budget and edge case is identical, so every later scenario gives the same numbers.
4. **Switching off hides the test world** (F-29)  
   Given test mode is on.  
   When Joe switches it off.  
   Then the banner and seeded clients are gone; only real data shows.
**QA checklist:**
- [ ] Switch test mode on: banner shows, board fills with the 8 seeded clients.
- [ ] Switch off: banner gone, seeded data hidden.
**Covers:** A8 · F-29 · **Blocked by:** #2

## #4 Clients from HubSpot
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want a new client to appear in the app as soon as it's set up in HubSpot, so that I never key a client in twice and HubSpot stays the one record.  
_Flows F-01, F-05 · proved by done scenarios 1, 2, 5, 6_

**What it should feel like:** It should feel like the app is listening to HubSpot. You add the deals, and by the time you switch tabs the client is there with its channels, budget and AM. Anything half set up in HubSpot should be called out clearly, not silently ignored.

**Explore on your own:**
- Set up a client in HubSpot with one deal missing its channel, and see what the app tells you.
- Change a client's AM in HubSpot and see how long it takes to be reflected.

**Story 2.** As an account manager, I want to pause, end or bring back a channel or client from HubSpot or the app, so that the board only shows live work and nothing I've done before is lost.  
_Flows F-04 · proved by done scenarios 3, 4_

**What it should feel like:** Pausing should feel safe: the client stays visible and quiet. Ending should feel like archiving: out of the way but never deleted. Bringing a client back should feel like it never left, with its history intact.

**Explore on your own:**
- End a client, bring it back a week later (time travel) and check its history.
- Delete a deal in HubSpot and see whether the app loses anything.

**What to build:** Clients and their channels arrive from HubSpot automatically.
**Logic baked in:**
- A HubSpot app (new developer platform) subscribes to company and deal changes by webhook; a 15-minute check catches anything missed.
- A client = a company with at least one deal in the Performance Pipeline that has Performance Channel set. Other companies (SEO-only etc.) are ignored.
- Each channel deal = one channel line. Read: Performance Channel, Client Channel Budget, PPC Status, Account Manager. At client level: Client Total Budget, PPC Status.
- A channel deal with no Performance Channel, or "Other", is flagged "Needs setup" and isn't paced.
- PPC Status: Active = paced and alerted; Paused = shown, no alerts; Ended = moved to the always-collapsed "Not active" list, history kept. Client level wins: a Paused or Ended client overrides its channel deals.
- AM = the deal's Account Manager field (setting can switch to company owner). A change in HubSpot reassigns from the next summary.
- Mute alerts until a date: app only, per client.
- Removed in HubSpot: a channel deal deleted or moved out of the Performance Pipeline, or a company deleted, is treated as Ended (history kept, links kept for the record) and listed once in the next summary as "Removed in HubSpot". A merged company follows the surviving company ID, keeping both histories.
- Clients screen per the prototype: Mine / All, status filter, search, channel icons, monthly budget, AM.
- Client page (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): the HubSpot number under the client's name links to the company in HubSpot.
**Acceptance criteria:**
- [ ] A new seeded company + channel deals appears within 1 minute of the webhook (AC-04 part).
- [ ] Each PPC Status combination at both levels gives the right state (AC-18).
- [ ] A missed webhook is caught by the 15-minute check.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A new client arrives from HubSpot on its own** (F-01 · AC-04 · Vision §6 (client and account register))  
   Given Aussie Buckets is created in HubSpot with three Performance Pipeline deals (Google Ads $6,000, Meta $3,000, Microsoft $1,000, all PPC Status Active) and Client Total Budget $10,000.  
   When the webhook arrives.  
   Then within 1 minute Aussie Buckets is on Clients with three channel icons, $10,000/month, AM Shrishti, and "Waiting for data" until accounts are linked.
2. **A deal that isn't set up properly is flagged, not paced** (F-01 · AC-04)  
   Given Leaselab still has its combined "Bing Ads & ChatGPT Ads" deal with Performance Channel "Other".  
   When HubSpot syncs.  
   Then that deal shows "Needs setup" and isn't paced; Leaselab's other channels pace normally.
3. **Pause, end and bring back** (F-04 · AC-18 · Vision §4 (covering every channel))  
   Given MUJI's TikTok deal is set to Paused, and then MUJI's company PPC Status to Ended.  
   When HubSpot syncs each change.  
   Then Paused: TikTok still shows but raises no alerts. Ended: MUJI moves to the collapsed "Not active" list with its history; setting the company back to Active returns it with history intact.
4. **Removed in HubSpot** (F-04 · AC-18)  
   Given White & Co.'s Meta deal is deleted in HubSpot.  
   When the webhook arrives.  
   Then White & Co. Meta moves to "Not active" with its history, and the next summary says "Removed in HubSpot: White & Co. Meta" once.
5. **A new AM takes over** (F-05 · AC-04)  
   Given Aussie Buckets' Account Manager changes from Shrishti to Sophie in HubSpot.  
   When the next 9:00 summary posts.  
   Then Aussie Buckets appears in Sophie's thread and not in Shrishti's; the client page shows Sophie.
6. **A missed webhook is still caught** (F-01 · AC-04)  
   Given a HubSpot change whose webhook is dropped (test mode).  
   When the 15-minute check runs.  
   Then the change appears within 15 minutes, logged "from HubSpot".
**QA checklist:**
- [ ] In test mode, fire a "new company" webhook: the client appears with its channels.
- [ ] Set a channel deal to Paused: no alerts for it; set the client to Ended: it moves to "Not active", collapsed.
- [ ] Change the Account Manager on a deal: the client shows the new AM.
- [ ] Delete a test channel deal in HubSpot (test mode): it moves to "Not active" with its history, and the next summary says "Removed in HubSpot".
**Covers:** AC-04 (part), AC-18 · F-01, F-04, F-05 · **Blocked by:** #3

## #5 Windsor daily load: Google Ads (first channel, end to end)
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want yesterday's Google Ads spend in the app before I start work, so that I'm working from today's facts, not last week's sheet.  
_Flows F-14 · proved by done scenarios 1, 4_

**What it should feel like:** By 7:00 the numbers should just be there and match Google to the dollar. You should never feel you need to check Windsor to be sure.

**Explore on your own:**
- Compare three campaigns in the app with Windsor's own dashboard.
- Run the load twice and see if anything doubles.

**Story 2.** As an account manager, I want to be told loudly when data is missing or wrong, so that I never make a decision on a stale or empty number.  
_Flows F-14, F-03 · proved by done scenarios 2, 3, 5_

**What it should feel like:** A failed feed should feel impossible to miss: an alert with your name on it, and "out of date" on every screen that shows the old numbers. The broken Meta sheet problem should feel solved for good.

**Explore on your own:**
- Make Windsor return nothing, zeros or an over-quota response in test mode and look for anywhere old numbers show without a warning.

**What to build:** The 6:00 load for Google Ads, with checks that never let bad data through.
**Logic baked in:**
- One call per connector (never the `all` endpoint, because one failing source fails the whole request), filtered to linked accounts with `select_accounts`.
- Loads yesterday plus the 2 days before (late corrections), upserting by account + day + level, so re-running is safe.
- Levels: campaign, ad group, ad (and Performance Max at campaign level only). Fields: spend, impressions, clicks, conversions, conversion value, impression share lost to budget, campaign status and budget. Exact field IDs come from Windsor's field discovery at build time and are recorded in the dependency register.
- Google's `budget_amount` is for the date range, so it's converted to daily.
- Data checks on every response, before anything is calculated: not empty; expected fields present; **not Windsor's over-quota placeholder row** (Windsor returns HTTP 200 with zeros and a plan message when over quota); each linked account has a row for yesterday; data newer than the stale threshold (30 h).
- A failed check stops that channel only, raises one No data alert (tagging the AM) and labels old figures "out of date" everywhere.
- Account currency is read; if it differs from the client's currency the channel is flagged "Needs setup" (no silent conversion).
- Runs table record per run; retries with growing waits on 429/`retry_later`; respects Windsor's 600 requests a minute and 100 concurrent.
- Windsor write actions stay disabled (checked at start; the run refuses to continue if they're on).
**Acceptance criteria:**
- [ ] AC-01: loaded by 07:00 for 98% of account-days (measured in pilot).
- [ ] AC-02: 20 sampled account-days and campaigns match Windsor within 1% or $1; status and budget match.
- [ ] AC-03: empty response, failed connection, stale data and the over-quota placeholder each stop the run, raise one No data alert and label old figures.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Yesterday's Google spend is there by 7:00 and matches Windsor** (F-14 · AC-01, AC-02 · Vision §4 (covering every channel))  
   Given Aussie Buckets' Google Ads account is linked.  
   When the 6:00 load runs.  
   Then by 7:00 the client page shows yesterday's spend, campaigns and ad groups matching Windsor's own dashboard within 1% or $1, with the last 2 days reloaded.
2. **Missing data is never silent** (F-14 · AC-03)  
   Given in test mode, Windsor returns an empty response for Bargain Car Rentals' Google account.  
   When the load runs.  
   Then Google stops for that client only, one No data alert tags Wendlley, and the old figures say "out of date" on the board, the client page and Slack.
3. **Windsor's over-quota trick is caught** (F-14 · AC-03)  
   Given Windsor returns its HTTP 200 placeholder row of zeros (over quota).  
   When the load runs.  
   Then it's treated as no data (alert, "out of date"), never as $0 spend.
4. **Re-running is safe** (F-14 · AC-02)  
   Given the load has already run today.  
   When it's run again.  
   Then spend figures are unchanged, not doubled.
5. **Wrong currency is flagged** (F-03 · AC-04)  
   Given a seeded Google account reporting in USD for an AUD client.  
   When the load runs.  
   Then the channel shows "Needs setup: currency" and nothing is converted.
**QA checklist:**
- [ ] Open a pilot Google Ads client: yesterday's spend matches Windsor's own dashboard.
- [ ] In test mode, trigger "empty response": a No data alert appears and the figures say "out of date".
- [ ] Re-run the load: numbers don't double.
**Covers:** AC-01, AC-02, AC-03 · F-14 · **Blocked by:** #3

## #6 Windsor: Meta, Microsoft, LinkedIn
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager on easyaml.com, I want Meta, Microsoft and LinkedIn spend in the same place as Google, so that I can see the whole client without opening four platforms.  
_Flows F-14 · proved by done scenarios 1, 2, 3, 4_

**What it should feel like:** Each channel should feel native. LinkedIn uses LinkedIn's names, Meta budgets are in dollars not cents, and one channel failing doesn't take the others down. You should be able to talk to the client about LinkedIn without translating.

**Explore on your own:**
- Open easyaml.com's LinkedIn and see if the names match what you'd see in Campaign Manager.
- Break Meta in test mode and check the other channels still loaded.

**What to build:** The same load for three more channels.
**Logic baked in:**
- Meta: campaign / ad set / ad; budgets at campaign (Advantage) or ad set, daily or lifetime; Meta budgets arrive in cents and are converted. Frequency read.
- Microsoft: campaign / ad group / ad; daily budgets only; shared budgets treated as one pool; impression share lost to budget.
- LinkedIn: Windsor's "campaign group" is LinkedIn's "Campaign" and Windsor's "campaign" is LinkedIn's "Ad set"; the app shows LinkedIn's own names. Ad level = creative. Frequency read.
- All checks from #5 apply per channel.
**Acceptance criteria:**
- [ ] AC-02 samples pass on each of the three channels.
- [ ] Meta budgets in cents convert to dollars to the cent.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Meta, Microsoft and LinkedIn load like Google** (F-14 · AC-02 · Vision §4 (LinkedIn isn't tracked today))  
   Given easyaml.com has Meta, Microsoft and LinkedIn linked.  
   When the 6:00 load runs.  
   Then each channel shows yesterday's spend matching Windsor within 1% or $1.
2. **LinkedIn speaks LinkedIn** (F-14 · AC-02)  
   Given easyaml.com's LinkedIn campaign group "AML Compliance" with campaigns under it.  
   When Shrishti opens the Campaigns tab.  
   Then it shows LinkedIn's names (Campaign = Windsor's campaign group, Ad set = Windsor's campaign), not Windsor's.
3. **Meta budgets in cents are right to the cent** (F-14 · AC-02)  
   Given a Meta ad set whose budget arrives as 15000 (cents).  
   When the load runs.  
   Then the budget shows $150.00/day.
4. **A failure on one channel leaves the others running** (F-14 · AC-03)  
   Given Meta fails for easyaml.com (test mode).  
   When the load runs.  
   Then Meta raises No data; LinkedIn, Microsoft and Google still load.
**QA checklist:**
- [ ] Open easyaml.com: LinkedIn shows LinkedIn's names; Meta and Bing spend match Windsor.
**Covers:** AC-02 · F-14 · **Blocked by:** #5

## #7 Windsor: TikTok, Pinterest, Reddit, ChatGPT ads
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want every channel we run, including TikTok, Pinterest, Reddit and ChatGPT ads, on the board, so that no channel is ever untracked again.  
_Flows F-14, F-20 · proved by done scenarios 1, 2, 3_

**What it should feel like:** The newer channels should feel like first-class citizens, not afterthoughts. Where a channel genuinely can't do something, like ChatGPT having no budget field, the app should say so plainly instead of showing a blank or a guess.

**Explore on your own:**
- Look at easyaml.com's ChatGPT: is it obvious what you can and can't rely on?
- Find a lifetime-budget campaign and see if you understand its daily figure.

**What to build:** The last four channels.
**Logic baked in:**
- TikTok, Pinterest, Reddit: campaign (CBO) or ad group budgets, daily or lifetime; Pinterest ads are pin promotions; Smart+ TikTok campaigns handled as campaign level.
- ChatGPT ads: newest connector. If Windsor has no budget field, pacing uses the HubSpot budget vs spend only and budget suggestions are switched off for this channel (shown as "not available for this channel").
- All checks from #5 apply.
**Acceptance criteria:**
- [ ] AC-02 samples pass on each channel (Pinterest and Reddit on seeded data until a real client exists).
- [ ] ChatGPT with no budget field shows pacing and no suggestions.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **TikTok, Pinterest and Reddit load** (F-14 · AC-02 · Vision §6 (all eight channels))  
   Given MUJI's TikTok, Seeded Pinterest Co. and Seeded Reddit Co. are linked.  
   When the 6:00 load runs.  
   Then each shows yesterday's spend matching Windsor (seeded data for Pinterest and Reddit).
2. **ChatGPT paces even without a budget field** (F-14 · F-20 · AC-09)  
   Given easyaml.com's ChatGPT deal at $500/month and Windsor has no budget field for it.  
   When Shrishti opens the client.  
   Then ChatGPT has a pacing line and status from HubSpot budget vs spend; Campaigns says "Suggestions not available for this channel".
3. **A lifetime-budget TikTok campaign is read correctly** (F-14 · AC-02)  
   Given a seeded MUJI TikTok campaign with a $1,500 lifetime budget over 30 days.  
   When the load runs.  
   Then the campaign shows its lifetime budget labelled "lifetime" and its per-day equivalent.
**QA checklist:**
- [ ] Open MUJI: TikTok spend matches Windsor.
- [ ] Open easyaml.com ChatGPT: pacing shows; suggestions say "not available".
**Covers:** AC-02 · F-14 · **Blocked by:** #5

## #8 Link Windsor accounts to channel deals
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want the app to suggest which Windsor account belongs to which client channel, and to confirm it myself, so that linking is quick but nothing is linked behind my back.  
_Flows F-01 · proved by done scenarios 1, 4, 5_

**What it should feel like:** Linking should take seconds: a suggestion, a score, a confirm. You should feel in control. Nothing goes live until you click.

**Explore on your own:**
- Connect an account with a slightly different name from the client and see if the suggestion is right.
- Try to get an account linked without clicking Confirm.

**Story 2.** As an account manager, I want to be nagged about accounts with no client and clients with no account, so that spend never goes untracked like LinkedIn did.  
_Flows F-02, F-03 · proved by done scenarios 2, 3_

**What it should feel like:** The gaps should feel like a short to-do list that won't go away until you deal with them, not a wall of warnings.

**Explore on your own:**
- Leave an account unmapped for a few days (time travel) and see how often you hear about it.
- Ignore an account, then find it again and undo that.

**What to build:** The one place HubSpot and Windsor get joined, always confirmed by a person.
**Logic baked in:**
- Windsor's account list (`ds-accounts`) is read one connector at a time (never `datasource=all`) at every daily load and on "Check Windsor now", so new accounts don't wait for 6:00. Each read is a run ("Windsor account check"); a connector that can't be read is named and the rest still count. An account missing from a later list is never removed (Windsor answers an empty list when the key is wrong).
- Suggestions: for each unlinked account, the live channel deal on the same channel whose client name best matches the account name (platform words like "Google Ads" and punctuation ignored; every word of the client's name in the account's name counts as a strong match). The score is shown as a %; below 60% there's no suggestion and the person chooses. Nothing links without an Editor or Admin clicking Confirm; checking Windsor and the daily load never link.
- An account links only to a deal on its own channel whose client and deal aren't Ended or removed. An account already linked can't be linked again until it's unlinked.
- A channel deal can have several linked accounts; their figures are added together.
- Flags: Unmapped (account with no deal and not ignored: in Needs linking and in every summary until linked; Ignore only pauses it), Budget but nothing to pace (live deal with a budget and no account: on the client page, the Clients list, under Needs linking and in the summary), Needs setup (deal with no channel, or currency mismatch, unchanged).
- Ignore account: hides it from Needs linking and the summary for 7 days only, then it's back to be linked (Austin, 16 Dec 2026: Ignore never stops the reminder for good). Ignored accounts show the date they come back; Stop ignoring brings one back now; it can be ignored again once back. Logged. A linked account can't be ignored.
- Unlink: needs a reason; figures already loaded stay with the client; new spend stops counting and the account goes back to Needs linking.
- Every link, unlink and ignore is logged on Change log (kind "Linked accounts", with who and why). Links live in the app only, never written to HubSpot or Windsor.
- Viewers see everything but can't link, unlink, ignore or check Windsor (checked on the server).
- Screen: Clients & accounts → Ad accounts, laid out as the prototype's Ad accounts tab: Needs linking (a row per account with its suggested deal, Confirm and Ignore), then Budget but nothing to pace, then the toolbar (channel filter, count, search, Check Windsor now) and the linked accounts (Ad account, Client, Spend this month, Last load, Edit with Unlink), then Ignored accounts, folded.
**Acceptance criteria:**
- [ ] AC-04: every seeded case gets the right flag; two accounts on one deal are summed; no link without a confirm.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **The app suggests, a person confirms** (F-01 · AC-04 · Vision §6 (which ad accounts belong to which client))  
   Given Windsor has the account "Aussie Buckets AU" (Google) and Aussie Buckets' Google deal has no linked account (in test mode: unlink it from Ad accounts → Edit).  
   When Shrishti opens Clients & accounts → Ad accounts → Needs linking.  
   Then the account is suggested against the Aussie Buckets Google deal with its match score; nothing is linked until she clicks Confirm, and then pacing starts at the next load.
2. **Spend never goes untracked** (F-02 · AC-04)  
   Given Harbour Physio, a Windsor Meta account that no deal claims.  
   When the 9:00 summary posts.  
   Then it's listed as Unmapped every weekday until someone links it. Ignore only hides it for 7 days (logged), then it's back in Needs linking and the summary.
3. **A budget with nothing to pace is caught** (F-03 · AC-04 · Vision §3 (LinkedIn wasn't tracked))  
   Given easyaml.com's LinkedIn deal has $1,200 but no linked account (in test mode: unlink it).  
   When Shrishti opens the client.  
   Then LinkedIn shows "Budget but nothing to pace" and it's in the summary.
4. **Two accounts on one channel add up** (F-01 · AC-04)  
   Given Bargain Car Rentals NZ confirmed on Bargain Car Rentals' Google deal beside its own account, $200 and $300 yesterday.  
   When the load runs.  
   Then Google shows $500 for yesterday against the one $15,000 budget.
5. **Check Windsor now** (F-01)  
   Given "MUJI Online Store" was connected in Windsor at 11:00 (System health → Connect in Windsor).  
   When Shrishti clicks "Check Windsor now".  
   Then it appears in Needs linking straight away, suggested for MUJI's Google deal, without waiting for 6:00.
**QA checklist:**
- [ ] Clients & accounts → Ad accounts: Needs linking shows Bargain Car Rentals NZ suggested for Bargain Car Rentals · Google Ads with its score; Confirm links it and it moves to the linked list.
- [ ] Edit Aussie Buckets AU → Unlink with a reason: it comes back in Needs linking with its suggestion; Confirm puts it back. Change log shows both.
- [ ] Unlink easyaml.com's LinkedIn: the client page shows "Budget but nothing to pace", and so does the list under Needs linking.
- [ ] Ignore Harbour Physio: the toast says it's ignored for 7 days, it folds into Ignored accounts with the date it comes back, and Change log shows "Ignored until …"; Stop ignoring brings it back now.
- [ ] System health → Connect "MUJI Online Store" in Windsor, then Check Windsor now: it's in Needs linking straight away.
- [ ] Send the Slack summary (System health): it lists the Unmapped accounts and Budget but nothing to pace.
- [ ] As a Viewer: the buttons are greyed out.
- [ ] Quick look at Ad accounts in dark mode and at phone width.
**Covers:** AC-04 · F-01, F-02, F-03 · **Blocked by:** #4, #5

## #9 Pacing engine and pacing board
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want every client channel to have a pacing line, a forecast and a clear status, so that I know in seconds who is on track and who isn't.  
_Flows F-14 · proved by done scenarios 1, 2, 3, 5_

**What it should feel like:** The board should feel calm. Most rows are green, and the ones that aren't jump out. Any number should be one you could work out on a calculator and get the same answer.

**Explore on your own:**
- Pick any channel and check its expected spend by hand.
- Change a budget mid-month and see if the new line makes sense to you.

**Story 2.** As leadership (Joe), I want to filter the board by AM or channel, so that I can see each person's book at a glance.  
_Flows F-24 · proved by done scenarios 4_

**What it should feel like:** Filtering should be instant, and the counts should always match what's listed. You should be able to run a quick 1:1 from this screen alone.

**Explore on your own:**
- Filter by each AM and check the tab counts add up.
- Filter to one channel and see if anything is missing.

**What to build:** The numbers, calculated in code, on the board and the client page.
**Logic baked in:**
- Per client + channel: budget, spend to date, expected to date, variance, % used, month-end forecast, status.
- Expected spend = straight line from each budget line's start to end. Consecutive dated lines each have their own line.
- Mid-month change: spend so far is kept; the remaining budget is spread over the remaining days from the change's start date (across a channel's remaining dated lines by remaining days).
- Forecast = spend to date + last 7 days' average × days left (flight-aware once #16 lands).
- Status thresholds (settings, G/B/C/CC): on track −10% to +5%; underpacing −10% to −25%; critical underpacing below −25%; overpacing +5% to +15%; critical overspend above +15% or forecast over 110% of budget.
- Pacing runs on channel budgets (client total is checked separately in #15).
- Actual spend is always shown combined (no estimated split between normal budget and Extras).
- Board: filter by AM and channel, status tabs, client rows that expand to channels, counts that use the same filter as the sidebar. Client page: Plan & pacing tab per the prototype.
- All money in the client's currency, to the cent in storage.
- Board layout per the prototype (approved by Austin 16 Dec; see `docs/reference/prototype/screens/board-mapping.md`). Already built in the prototype layout PR (#37), with dashed placeholders for the figures below: AM switch, channel filter, client search, group by Account manager / None, Expand all / Collapse all, sort by Spent / budget. This ticket replaces the Pace and Forecast placeholders with real figures and switches on the status tabs.
- Title shows the morning load's time ("Thursday 10 December, 6:04 am").
- Pace column: a channel row shows its own status and variance ("Critical −32%"); a client row shows its worst channel ("Critical · G −32%", channel short name) or "On track"; a missing feed shows "No data". A "?" beside Pace shows the status bands, read from Settings.
- Forecast column on client and channel rows. Pace and Forecast headings sort, as Spent / budget does; the default order is worst first (status, then size of variance).
- Client rows that need attention (not on track, or with a KPI alert) start open; on-track rows start closed.
- Each channel logo under a client name says that channel's pace in its tooltip.
- Group headers (grouped by AM) show "N clients · N critical · N over · N under".
- Each status tab has its own empty message ("No critical clients for Wendlley. Nice.") with Clear filters.
- Client page Plan & pacing (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`); the layout and placeholders were built in the prototype layout PR (#37), and this ticket fills them in:
  - Pace pill beside the client's name, worded as on the board (worst channel).
  - Overall pace tile (status and variance, "Expected by today $X") and Month-end forecast tile ("$X of $budget", with heading over / heading under / on track to spend N% by month end).
  - Each channel block: pace pill, forecast, the spend bar coloured by pace with a "Plan for today $X" tick, "$X ahead of / behind plan", and the daily suggestion ("Keep at / Raise to / Lower to ~$X/day", the spend per day needed to land on budget, to the nearest $5).
  - Spend trend chart per the prototype: a tab per channel with its pace dot, a one-line finding ("Meta is heading $261 over budget by 31 Dec"), plan, spend and forecast lines, the budget line, Today, a "Went over pace / Fell behind" marker, hover figures. Clicking a channel block shows it in the chart ("Showing in trend").
**Acceptance criteria:**
- [ ] AC-05 core: the worked calculation cases match to the cent (calendar month, start/end dates, dated lines, mid-month change, two accounts summed, lifetime).
- [ ] AC-06 statuses: every case just inside / outside each threshold gets the right status.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **The number is right, and you can check it by hand** (F-14 · AC-05 · Vision §4 (knowing the budget))  
   Given Aussie Buckets Google $6,000, spend to 14 Dec $2,650.  
   When Shrishti opens Plan & pacing.  
   Then expected to date $2,709.68, variance −2.2%, status On track.
2. **Every status lands exactly at its threshold** (F-14 · AC-06)  
   Given the same channel with spend $2,900 (+7.0%) and then $3,200 (+18.1%).  
   When the load runs each time.  
   Then $2,900 is Overpacing; $3,200 is Critical overspend.
3. **A mid-month change keeps what's been spent** (F-06 · AC-05)  
   Given Aussie Buckets Google rises from $6,000 to $7,500 from 15 Dec, with $2,700 spent to 14 Dec.  
   When the load runs.  
   Then the expected line runs at $282.35/day for the remaining 17 days (($7,500 − $2,700) ÷ 17).
4. **The board shows only what needs attention, per AM** (F-24 · AC-06 · Vision §4 (checking accounts))  
   Given the seeded board.  
   When Wendlley filters by his name.  
   Then only Bargain Car Rentals, Leaselab and MUJI show; the status tab counts match the rows.
5. **Spend is shown as one figure** (F-14 · AC-05)  
   Given any channel.  
   When Sophie opens White & Co.  
   Then each channel shows one actual-spend figure, never an estimated split.
**QA checklist:**
- [ ] Pick a pilot client, work out spend ÷ expected by hand from Windsor: the board matches.
- [ ] Filter by an AM: only their clients; tab counts match the list.
- [ ] Client page shows one actual-spend figure per channel, not split.
**Covers:** AC-05 (core), AC-06 · F-14, F-24 · **Blocked by:** #8

## #10 Alerts engine and Alerts log
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want one alert per real problem, which stays until it's fixed and stops when I say I know about it, so that I trust alerts instead of learning to ignore them.  
_Flows F-15, F-04 · proved by done scenarios 1, 2, 3, 4, 5_

**What it should feel like:** Alerts should feel like a good colleague tapping your shoulder: once, with the reference and the link, and they leave you alone once you've said "I know, client approved it". They should never pile up as duplicates.

**Explore on your own:**
- Leave an overspend alone for three mornings (time travel) and count how many times you hear about it.
- Mark something Known, then make it worse, and see if it speaks up again.

**What to build:** One alert per issue, kept open until it's resolved.
**Logic baked in:**
- Alert types and default routing (A3): critical overspend, spend stopped (no spend yesterday, budget left, spent in prior 3 days), no data, spend with no budget → immediate; underpacing, overpacing → summary + AM thread; critical underpacing → AM thread, highlighted; unmapped → summary until linked; budget missing (day 1) → summary.
- Each alert has a reference ID (prefix by type) and a link to the matching view.
- An alert opens once per issue (dedupe key = client + channel + type), stays open until the condition clears on a load (auto-closes) or someone resolves it.
- "Mark known" needs a note and stops repeats until the status changes.
- Open critical alerts repeat in the AM's thread each morning until resolved or known; no escalation.
- Paused channels and muted clients raise no alerts, except spend on a paused channel raises "spend with no budget".
- Alerts log: Open / Known / Closed tabs, Mine / All, filters, search by client or reference; row opens the client's Activity tab.
- Client page Activity tab (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): a "Needs attention" list of the client's open alerts (Mark known, Resolve) above "What has happened"; the tab's count is the open alerts.
**Acceptance criteria:**
- [ ] AC-06: every seeded alert case opens exactly one alert with the right routing; none inside its range.
- [ ] Alerts close on the next load once back in range.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **One alert per problem, with a reference** (F-15 · AC-06 · Vision §4 (catching overspend))  
   Given Aussie Buckets Google at +18.1%.  
   When the load runs twice.  
   Then exactly one Critical overspend alert with a reference ID and a link to the client; the second load doesn't open a duplicate.
2. **Known stops the nagging** (F-15 · AC-06)  
   Given that alert is open.  
   When Shrishti marks it Known with the note "Client approved a push week".  
   Then it moves to Known with her note and stops repeating until the status changes.
3. **Alerts close themselves when fixed** (F-15 · AC-06)  
   Given the spend comes back to −2% on the next load.  
   When the load runs.  
   Then the alert moves to Closed with the time it closed.
4. **Paused means quiet, except for spend** (F-04 · AC-18)  
   Given MUJI TikTok is Paused and spends $80 yesterday.  
   When the load runs.  
   Then no pacing alert, but one "Spend with no budget" alert tags Wendlley.
5. **Spend stopped is caught** (F-15 · AC-06)  
   Given White & Co. Meta spent in the 3 days before but $0 yesterday, with budget left.  
   When the load runs.  
   Then one Spend stopped alert tags Sophie.
**QA checklist:**
- [ ] In test mode, push a client over +15%: one critical overspend alert with a reference ID.
- [ ] Mark it known with a note: it moves to Known.
- [ ] Bring it back in range and run the load: it closes.
**Covers:** AC-06, AC-18 (alerts) · F-15 · **Blocked by:** #9

## #11 Alert router and Slack app (shared services repo)
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As anyone on the team, I want every alert from every Aperitif tool to look the same in Slack and arrive once, so that I can read any alert at a glance and know what to do.  
_Flows F-15, F-25 · proved by done scenarios 1, 2_

**What it should feel like:** Every message should feel familiar: the build name, what happened, the reference, and the one command to paste. Even if the app is down, the alert should still get through.

**Explore on your own:**
- Fire the same test alert several times quickly and count the posts.

**What to build:** The shared Cloudflare alert router and the one Slack app for Aperitif's suite.
**Logic baked in:**
- Every alert from any build goes through the router: four-line layout ending in the one command to paste, reference ID, dedupe of repeats, open-alerts list, posted to Slack.
- One Slack app for the suite (slash commands, posting, the SOP helper later).
- Messages always start with the build name.
- Router runs outside Vercel (Cloudflare Workers) so it works if the app is down.
**Acceptance criteria:**
- [ ] A test alert posts once in the four-line layout; a duplicate within the window doesn't post again.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Every alert looks the same and posts once** (F-15 · F-25 · Maintenance kit A14)  
   Given the app sends a test Critical overspend alert for Aussie Buckets twice within the dedupe window.  
   When the router receives both.  
   Then the test Slack channel shows one message, starting with the build name, in the four-line layout ending in the one command to paste, with its reference ID.
2. **Alerts still get out if the app is down** (F-25)  
   Given the Vercel app is stopped (test).  
   When a watchdog or Sentry alert is sent.  
   Then the router (on Cloudflare) still posts it to Slack.
**QA checklist:**
- [ ] Send a test alert from the app: it appears once in the test Slack channel with the build name and a reference ID.
**Covers:** A14 · F-15, F-25 · **Blocked by:** #1 · **Repo:** shared services

## #12 Slack: immediate alerts, 9:00 summary, AM threads
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want a 9:00 Slack summary and my own thread with only my clients that need attention, so that I only open an account when something is actually flagged.  
_Flows F-16 · proved by done scenarios 1, 2, 4, 5_

**What it should feel like:** Reading the summary should take under a minute with coffee. Your thread is yours: no scrolling past other people's clients. Clicking any line should open exactly what the message said, with the same numbers.

**Explore on your own:**
- Read the summary as if you were Wendlley: is anything there not his business, or missing?
- Click every link in one morning's messages and compare the numbers.

**Story 2.** As an account manager, I want critical problems straight away, not at 9:00, so that an overspend is caught the morning it starts, not at month-end.  
_Flows F-15 · proved by done scenarios 3_

**What it should feel like:** A critical message should feel urgent but calm: your name, the client, what's wrong, a link. It repeats each morning until resolved, so it can't slip.

**Explore on your own:**
- Push a client into critical overspend on a Saturday (time travel) and see what reaches you.

**What to build:** The Slack messages the team reads every day.
**Logic baked in:**
- Immediate alerts post straight after the morning load, tagging the client's AM, with reference ID and link.
- 9:00 summary (time is a setting) on weekdays only: clients needing attention, counts by status, budget changes, Extras ended, unmapped accounts, mismatches.
- One thread reply per AM listing only their clients: pacing alerts, KPI alerts, flight name and reason where a flight is running, winners on Mondays.
- Monday weekend-recap toggle (setting): on = Monday's summary covers Sat and Sun; off = Monday covers Sunday's load only.
- Weekend immediate alerts still post.
- Every message links to the matching dashboard view; figures in Slack come from the same calculation as the dashboard.
- Posting is guarded by date key, so a re-run never posts twice.
**Acceptance criteria:**
- [ ] AC-10: on 3 consecutive pilot days, the summary posts on time, each AM thread has only their clients, immediate alerts tag the right AM, and 20 sampled links open matching views.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **The 9:00 summary lists only what needs attention** (F-16 · AC-10 · Vision §4 (checking accounts))  
   Given the seeded board on a weekday with Aussie Buckets Google critical and Bargain Car Rentals Meta underpacing.  
   When 9:00 arrives.  
   Then one summary in the channel: clients needing attention, counts by status, budget changes, Extras ended, unmapped accounts and mismatches.
2. **Each AM gets only their clients** (F-16 · AC-10)  
   Given the summary above.  
   When Wendlley and Shrishti read their threads.  
   Then Wendlley's lists only Bargain Car Rentals, Leaselab and MUJI; Shrishti's only Aussie Buckets and easyaml.com.
3. **Critical problems don't wait for 9:00** (F-15 · AC-10 · Vision §4 (catching overspend))  
   Given the 6:00 load finds Aussie Buckets Google at +18.1%.  
   When the load finishes.  
   Then an immediate message tags Shrishti with the reference ID and a link that opens Aussie Buckets with the same numbers; it repeats in her thread each morning until resolved or Known.
4. **Links open the same numbers** (F-16 · AC-10)  
   Given any summary line.  
   When Sophie clicks it.  
   Then the dashboard view opens with the same figures as the message.
5. **Monday recap follows the toggle** (F-16 · AC-10)  
   Given the weekend-recap toggle on, then off (time travel to Monday).  
   When Monday's summary posts.  
   Then on: it covers Saturday and Sunday; off: Sunday's load only. A re-run never posts twice.
**QA checklist:**
- [ ] Next weekday at 9:00, check the test channel: one summary, one thread per AM.
- [ ] Click 3 links: each opens the right client with the same numbers.
- [ ] Toggle the Monday recap off and on in test mode: the Monday summary changes.
**Covers:** AC-10 · F-15, F-16 · **Blocked by:** #10, #11

## #13 Edit budget in the app, with HubSpot write-back
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want to change a client's budget in the app and have HubSpot updated, so that there's one budget, in one place, that everyone agrees on.  
_Flows F-06, F-10 · proved by done scenarios 1, 3, 6_

**What it should feel like:** Changing a budget should feel deliberate, like confirming a bank transfer: you give a reason and retype the amount, and big changes need the client's OK. It shouldn't feel like bureaucracy for small tweaks. Afterwards you should be certain HubSpot says the same thing.

**Explore on your own:**
- Try every way you can think of to change a budget without typing a reason or retyping the amount.
- Make a change, then go and look in HubSpot yourself.

**Story 2.** As an account manager, I want the app to stop me if someone else changed the same budget while I was editing, so that two people can never overwrite each other and cost a client credit.  
_Flows F-06, F-07 · proved by done scenarios 2, 4, 5_

**What it should feel like:** Collisions should be rare, and when they happen it should feel like a helpful stop: "this changed to $X while you were editing". It should never be a silent overwrite.

**Explore on your own:**
- Open the same budget in two browsers and save both.
- Change it in HubSpot while the form is open, then save.

**What to build:** Changing a budget in the app, safely, with HubSpot kept in step.
**Logic baked in:**
- Edit budget pop-up: "What's changing?" → Whole client (new client total, shared across channels in proportion, any channel adjustable, must add up before Save) or One channel (its dated lines: "Change from a date" splits a line, ✕ merges, past lines locked, can't go below what's been planned before today).
- Starts: today or a future date (future changes are held and written on that date).
- Friction on **every** save: reason required; retype the new amount to confirm (paste blocked); big changes (per size band: Small 100% and $1k, Medium 75% and $3k, Large 50% and $5k, both reached) also need the "client approved" tick.
- Stale-form check: if HubSpot's value, or the app's own value (another person saved), changed after the form opened, the save is blocked and shows the new value.
- One change at a time: a channel with a held HubSpot change (F-07) can't be edited until that change is confirmed or kept; the form says so and links to Budget changes.
- Write: only Client Channel Budget (channel deal level), Client Total Budget (client level) and PPC Status. Each write is read back; a mismatch or failure raises an out-of-sync alert, and pacing keeps the last confirmed value.
- Every save is logged (who, when, old, new, why, HubSpot result).
- The app's own writes are tagged, so the webhook echo isn't treated as a new HubSpot change.
- Admin switch "HubSpot write-back off": the app saves locally and shows "not written to HubSpot" (on for the pilot).
- Mid-month: spend so far kept, rest spread over the remaining days.
- Client page (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): the Edit budget buttons (header and Budget split) open Edit budget; the header shows the "Locked / Flexible split" badge; a failed HubSpot write shows in the header's attention banner with Retry.
**Acceptance criteria:**
- [ ] AC-15: all 10 seeded edits behave as specified, including the stale-form block, the rejected write and write-back off.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Changing a budget takes deliberate effort** (F-06 · AC-15 · Vision §3 (one missed budget change cost $10,000))  
   Given Shrishti opens Edit budget on Aussie Buckets Google ($6,000).  
   When she enters $6,600 and tries to paste the amount into the retype box.  
   Then paste is blocked; Save stays disabled until she types a reason and retypes 6,600.
2. **A big change needs the client's OK** (F-06 · AC-15)  
   Given Aussie Buckets is Medium (big = 75% and $3,000).  
   When Shrishti changes Google from $6,000 to $10,500.  
   Then Save also needs the "client approved" tick; $6,600 doesn't.
3. **HubSpot and the app stay the same** (F-06 · AC-15)  
   Given write-back on in the sandbox.  
   When Shrishti saves Google $6,600.  
   Then HubSpot shows Client Channel Budget $6,600 on the Google deal and Client Total Budget $10,600 on the company; the app read both back; Change log shows who, when, $6,000 → $6,600, the reason and "HubSpot: written".
4. **Two edits can't collide** (F-06 · AC-15)  
   Given Shrishti has the form open and someone changes the Google budget in HubSpot (or another person saves in the app).  
   When Shrishti clicks Save.  
   Then it's blocked and shows the new value; nothing is written.
5. **A held HubSpot change blocks edits on that channel** (F-06 · F-07 · AC-15)  
   Given Aussie Buckets Google has a big HubSpot change waiting on Budget changes.  
   When Shrishti opens Edit budget on it.  
   Then the form says the change must be confirmed or kept first and links to Budget changes.
6. **Dated lines and pilot read-only mode** (F-10 · F-09 · AC-15)  
   Given write-back off (pilot) and White & Co. Meta $6,000.  
   When Sophie uses "Change from a date" to set $4,000 from 20 Dec with a reason.  
   Then the month shows two lines (1–19 Dec and 20–31 Dec), past days locked; nothing is written to HubSpot and the save says "not written to HubSpot".
**QA checklist:**
- [ ] Change a test client's Meta budget: you must type a reason and retype the amount; pasting is blocked.
- [ ] Open the form, change the value in HubSpot (test mode), then save: blocked with the new value shown.
- [ ] With write-back on in a sandbox, save: HubSpot shows the new value and Change log has the row.
- [ ] Hold a big HubSpot change on a channel, then open Edit budget on it: blocked with a link to Budget changes.
**Covers:** AC-15 · F-06, F-09, F-10 · **Blocked by:** #4, #9

## #14 HubSpot budget changes: apply or hold
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want small budget changes made in HubSpot to just flow through, and big ones held for me to confirm, so that a typo in HubSpot can't quietly change pacing.  
_Flows F-07 · proved by done scenarios 1, 2, 3, 5_

**What it should feel like:** Small changes should feel invisible apart from an FYI. Big ones should feel like a safety catch: pacing stays put, you're asked, and "Keep old" really does put HubSpot back.

**Explore on your own:**
- Make a change just under and just over the big-change rule and see which way each goes.
- Press Keep old, then check HubSpot and the change log.

**Story 2.** As an escalation contact (Sophie or Wendlley), I want to be told when a held change has sat for a day, so that nothing gets stuck because one person is away.  
_Flows F-07 · proved by done scenarios 4_

**What it should feel like:** Escalation should feel like a backstop, not noise: once at 24 hours, then a gentle reminder every 3 days.

**Explore on your own:**
- Leave a held change for a week (time travel) and count the messages.

**What to build:** Budget changes made in HubSpot, handled by the big/small rules.
**Logic baked in:**
- Size bands (setting): Small < $5k a month, Medium $5k–$20k, Large > $20k, auto-assigned from the client total.
- Small change: applied within a minute, logged "from HubSpot", FYI in the budget-alerts channel tagging the AM, listed in the 9:00 summary.
- Big change: held; pacing keeps the current budget; alert tags the AM; listed on Budget changes. Confirm needs the reason and the retyped amount; "Keep $old" writes the old value back to HubSpot.
- Unconfirmed after 24 h: escalates to the escalation contacts (setting; Sophie and Wendlley for now); reminders every 3 days.
- A HubSpot change is turned into app values with the same rules as Edit budget (channel change moves the client total; client-only change shared across channels in proportion).
- A HubSpot change to a channel that has a future-dated app change scheduled is always held (whatever its size), flagged "Conflicts with a scheduled change", so the AM picks which one stands.
- Pacing board (approved by Austin 16 Dec): the "N budget changes waiting →" link at the right of the status tabs opens Budget changes, and a client with a change waiting shows an inbox icon beside its name. Replaces the placeholder from the prototype layout PR (#37).
- Client page (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): a big HubSpot change waiting shows in the header's attention banner with Confirm.
**Acceptance criteria:**
- [ ] AC-16: every seeded change just under / over the rule per band behaves as specified, including escalation timing and no echo loop.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A small HubSpot change just happens** (F-07 · AC-16)  
   Given Aussie Buckets (Medium) Google $6,000.  
   When someone changes it to $7,200 in HubSpot (+20%, $1,200).  
   Then within 1 minute it's applied, logged "from HubSpot", and an FYI in budget-alerts tags Shrishti.
2. **A big HubSpot change is held** (F-07 · AC-16 · Vision §3 (a mistyped number can't quietly change pacing))  
   Given the same channel.  
   When someone changes it to $10,500 in HubSpot (+75%, $4,500).  
   Then pacing stays on $6,000; an alert tags Shrishti; Budget changes shows it waiting with Confirm (reason and retype) and "Keep $6,000".
3. **Keep old puts HubSpot back** (F-07 · AC-16)  
   Given the held change above.  
   When Shrishti clicks "Keep $6,000".  
   Then HubSpot's Google deal is back to $6,000, logged, and no new "change from HubSpot" comes back (no echo loop).
4. **Nobody answers, it escalates** (F-07 · AC-16)  
   Given a held change left alone (time travel).  
   When 24 hours pass, then 3 more days.  
   Then at 24 h Sophie and Wendlley are tagged; a reminder follows every 3 days until it's decided.
5. **Conflicts with a scheduled change** (F-07 · AC-16)  
   Given White & Co. Meta has an app change to $4,000 scheduled for 20 Dec.  
   When someone changes Meta in HubSpot to $6,300 (small).  
   Then it's held as "Conflicts with a scheduled change" so Sophie picks which one stands.
**QA checklist:**
- [ ] In test mode, raise a Small client's channel by 20%: applied, FYI in budget-alerts.
- [ ] Raise it by 150% and $2k: held on Budget changes; Confirm needs the retype.
- [ ] Leave one held for 24 h (time travel in test mode): escalation message tags the contacts.
**Covers:** AC-16 · F-07 · **Blocked by:** #12, #13

## #15 Budget mismatch and nightly reconcile
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want to be told when the client total and the channel budgets don't add up, so that the two budget levels never quietly disagree.  
_Flows F-08 · proved by done scenarios 1, 2_

**What it should feel like:** A mismatch should feel like a clear sum on the page: here's the total, here's the channels, here's the gap. It should disappear the moment you fix either side.

**Explore on your own:**
- Make the numbers disagree from HubSpot, then fix them from the app.

**Story 2.** As the Admin (Joe), I want the app and HubSpot checked against each other every night, so that any drift is found the next morning and nothing is ever changed behind my back.  
_Flows F-09 · proved by done scenarios 3, 4_

**What it should feel like:** You should wake to either nothing or a precise list: client, field, both values. Nothing is auto-fixed, so you're always the one deciding.

**Explore on your own:**
- Change a budget directly in HubSpot while write-back is off and see what the morning says.

**What to build:** Keeping the client total and channel budgets honest, and the app and HubSpot in step.
**Logic baked in:**
- Whenever the client total ≠ sum of active channel deal budgets (from either side): one "Budget mismatch" alert tagging the AM; client page shows both figures; pacing uses the channel budgets; alert closes when they match.
- Nightly (02:00) reconcile compares every budget and status in the app with HubSpot; each difference raises an out-of-sync alert naming the client, field and both values. Nothing is changed automatically.
**Acceptance criteria:**
- [ ] AC-17 and AC-19: every seeded case alerts correctly; reconcile changes nothing.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Client total and channels must add up** (F-08 · AC-17)  
   Given Aussie Buckets' channels add to $10,000.  
   When someone sets the Client Total Budget in HubSpot to $10,500.  
   Then one Budget mismatch alert tags Shrishti; the client page shows $10,500 total vs $10,000 channels; pacing stays on the channel budgets.
2. **Fixing it clears it** (F-08 · AC-17)  
   Given the mismatch above.  
   When the total goes back to $10,000 (or a channel goes up by $500).  
   Then the alert closes.
3. **Drift overnight is reported, never auto-fixed** (F-09 · AC-19)  
   Given the app has MUJI Meta $5,000 but HubSpot says $5,200 (seeded drift).  
   When the 02:00 reconcile runs.  
   Then an out-of-sync alert names MUJI, Meta, Client Channel Budget, $5,000 vs $5,200; neither value is changed.
4. **A failed write is visible with Retry** (F-09 · AC-15)  
   Given HubSpot rejects a write (test mode).  
   When Wendlley saves a budget.  
   Then an out-of-sync alert with a plain-English reason and a Retry button; pacing keeps the last confirmed value.
**QA checklist:**
- [ ] Set a test client's total $500 above the channel sum: mismatch alert and both figures on the client page.
- [ ] Fix it: alert closes.
**Covers:** AC-17, AC-19 · F-08, F-09 · **Blocked by:** #13

## #16 Flights: Extras and month rollover
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want to add an Extra on top of a client's normal budget for set dates, so that a planned push doesn't raise false overspend alerts.  
_Flows F-11 · proved by done scenarios 1, 2, 3_

**What it should feel like:** Adding an Extra should feel like adding a calendar event: a name, dates, an amount. The pacing line visibly steps up for those dates only, and when it ends you're told what was left over.

**Explore on your own:**
- Add an Extra that overlaps a dated budget line and see if the chart still makes sense.
- Let an Extra end underspent and see where you hear about it.

**Story 2.** As an account manager, I want the month to roll over on the 1st without me doing anything, so that January starts clean and I'm told about anything missing.  
_Flows F-12 · proved by done scenarios 4_

**What it should feel like:** The 1st should feel like nothing happened, except a short list of anything that needs a budget.

**Explore on your own:**
- Time-travel across a month end with Extras, dated lines and a scheduled change all in play.

**What to build:** Planned non-linear months that don't raise false alerts.
**Logic baked in:**
- Flight planner jobs: Add an Extra (name, amount, dates, reason, "client approved", retype) and Edit Extras (change or remove; ended Extras read-only).
- Extras live in the app only; HubSpot keeps the normal monthly budget.
- Expected line = normal budget line + each Extra spread evenly over its dates, stacked; status judged on the combined line; actual spend combined.
- When an Extra ends: one line "Extra 'name' ended, $X underspent (combined)" in the summary and AM thread; the rest of the month paces on the normal budget only; unspent Extra money is not carried forward.
- Forecast follows the plan (flight-aware).
- Slack status lines inside a flight show its name and reason.
- Month rollover on the 1st: normal budgets carry over, Extras and dated lines end, scheduled changes apply; "Budget missing" for any channel that spent last month with no budget now.
- Pacing board (approved by Austin 16 Dec): a client with a flight or Extra running today shows a tag under its name ("Extra: Black Friday"), its reason in the tooltip.
- Client page (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): the Flight planner button opens the planner; each channel block shows a Total bar plus one bar per flight or Extra (ended ones greyed); "flights no longer add up" shows in the header's attention banner with Re-spread; the Spend trend shows Extras in a lane under the chart.
**Acceptance criteria:**
- [ ] AC-05 flights cases (Extra, Extra ending, rollover) match the worked calculation to the cent.
- [ ] AC-06 budget missing fires on day 1 only for channels that spent last month.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **An Extra lifts the line only for its dates** (F-11 · AC-05 · Vision §6 (back-to-back lines set a simple flight plan))  
   Given White & Co. Meta $6,000 ($193.55/day).  
   When Sophie adds an Extra "Boxing Day push", $2,000, 10–19 Dec, reason, client approved, retyped.  
   Then the expected line is $393.55/day on 10–19 Dec and $193.55 on the other days; HubSpot still says $6,000.
2. **When an Extra ends, you hear what was left** (F-11 · AC-05)  
   Given the Extra above underspends by $300 combined.  
   When the 20 Dec load runs.  
   Then the summary and Sophie's thread say "Extra 'Boxing Day push' ended, $300.00 underspent"; the rest of the month paces on the normal budget only.
3. **Flights show their name in Slack** (F-10 · F-11 · AC-10)  
   Given a channel inside a flight or Extra.  
   When the summary posts.  
   Then its status line shows the flight's name and reason.
4. **The 1st of the month resets cleanly** (F-12 · AC-05, AC-06)  
   Given on 31 Dec: an Extra, a dated line, a $4,000 change scheduled for 1 Jan, and Seeded Reddit Co. spent in December but its January budget is blank.  
   When the 1 Jan load runs.  
   Then normal budgets carry over, the Extra and dated lines end, the scheduled change applies, and one Budget missing alert covers Reddit.
**QA checklist:**
- [ ] Add a $2k Extra for 10 days on a test client: the expected line steps up for those days only.
- [ ] Time-travel past its end: the underspend line appears and pacing drops back to the normal budget.
**Covers:** AC-05 (flights), AC-06 (budget missing) · F-11, F-12 · **Blocked by:** #9

## #17 KPI alerts and KPI targets
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want to set each client's KPIs and targets quickly, with sensible defaults by client type, so that performance problems are caught without hours of setup.  
_Flows F-18 · proved by done scenarios 1_

**What it should feel like:** Setting up should feel fast: pick a template, check the preview, done, with a progress count that makes the remaining clients feel finishable.

**Explore on your own:**
- Apply a template to a client that already has some targets and see what changes.

**Story 2.** As an account manager, I want to hear when a KPI drifts past its target for two days, so that I catch a drop before the client notices.  
_Flows F-17 · proved by done scenarios 2, 3, 4_

**What it should feel like:** KPI alerts should feel earned: real drifts with enough volume, never one bad day on 3 conversions.

**Explore on your own:**
- Make a KPI bad for one day, then two, then with tiny volume, and see which ones alert.

**What to build:** Performance alerts on each client's own KPIs.
**Logic baked in:**
- KPIs: CPA, ROAS, CPM, CPC, CTR, conversions, conversion rate, conversion value, impression share lost to budget (Google, Microsoft), frequency (Meta, LinkedIn, Pinterest, Reddit). Higher is worse for CPA, CPM, CPC, IS lost and frequency; lower is worse for the rest.
- Rule (settings G/CC): worse than target, or than its previous 4-week average, by more than 20%, for 2 days in a row, measured over the last 7 days; no alert below 10 conversions (1,000 impressions for CTR and CPM).
- Baseline-only: a KPI switched on with no target alerts only against its 4-week average.
- No KPIs set = pacing alerts only.
- Client types (Lead gen, Ecommerce, Awareness, custom) with default main KPI and KPIs on. Bulk "Apply template" fills only missing KPIs and keeps existing targets; needs a preview and a reason.
- KPI targets screen: "N of 67 complete" progress, Incomplete / Complete / All, Set up opens on the first missing channel. Every change logged.
- KPI alert counts are the same everywhere (board, client page, Alerts log). Overall (all-channel) KPIs show on the client page but don't alert.
- Pacing board KPIs column (approved by Austin 16 Dec; replaces the placeholders from the prototype layout PR #37): a client row shows "KPIs ok", "N KPI alerts" (the alerts listed in its tooltip) or "No KPIs"; each channel row shows each KPI that's on, with its value and the change against target or 4-week average ("ROAS 2.58× ▲1% vs target"), or "No KPIs set".
- The "N KPI alerts" shortcut at the right of the board's status tabs filters the board to clients with a KPI alert.
- Client page (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): the Main KPI tile (value, target and change), KPI chips vs target in each channel block, and the client's KPIs tab per the prototype.
**Acceptance criteria:**
- [ ] AC-07: KPIs match to 2 decimals; an alert for every seeded breach and no other case; changes recorded.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A template sets up KPIs in one go** (F-18 · AC-07 · Vision §4 (spotting a drop))  
   Given easyaml.com has no KPIs.  
   When Shrishti applies the Lead gen template with a reason (after the preview).  
   Then CPA, conversions, conversion rate and CTR switch on for each channel; any existing targets are kept; KPI targets shows the progress count go up.
2. **A drift past target alerts after 2 days** (F-17 · AC-07)  
   Given Leaselab Google CPA target $80, actual $100 (25% worse) on 2 days in a row, 15 conversions.  
   When the second load runs.  
   Then one KPI alert in Wendlley's thread naming Leaselab, Google, CPA $100 vs $80.
3. **Low volume doesn't cry wolf** (F-17 · AC-07)  
   Given the same breach with only 6 conversions.  
   When the load runs.  
   Then no alert.
4. **No target still watches the trend** (F-17 · AC-07)  
   Given MUJI Meta CTR is on with no target and drops 25% below its 4-week average for 2 days.  
   When the load runs.  
   Then a KPI alert against the 4-week average.
**QA checklist:**
- [ ] Apply the Lead gen template to a test client: CPA, conversions, CVR and CTR switch on.
- [ ] Set a CPA target 30% better than actual: after 2 seeded days, a KPI alert in the AM thread.
**Covers:** AC-07 · F-17, F-18 · **Blocked by:** #9, #10

## #18 Winners scan
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want a Monday list of the campaigns, ad sets and ads clearly beating their peers, so that I scale winners sooner and have good news for clients.  
_Flows F-19 · proved by done scenarios 1, 2, 3_

**What it should feel like:** Winners should feel trustworthy: each says what it beat and by how much. Brand and thin data never sneak in.

**Explore on your own:**
- Look at each winner and decide whether you'd actually put more money behind it.

**What to build:** Every Monday, what's working that should get more budget.
**Logic baked in:**
- Runs Monday after the load, over the last 14 days.
- Campaigns vs the client's channel average excluding brand (brand = name contains a keyword from an editable list, default "Brand"); ad sets / ad groups vs other ad sets in the same campaign; ads vs other ads in the same ad set.
- Winner = more than 30% better on the main KPI with enough volume: 10 conversions or $500 spend (ads: 5 conversions or $250).
- Performance Max can only win at campaign level. Too little volume in the peer group = no winner, never a false one.
- Badge on the client page and Campaigns tab, Winners page (rebuilt each Monday, no history), lines in each AM's Monday thread, near-misses folded as "almost winners".
**Acceptance criteria:**
- [ ] AC-08: only qualifying seeded winners flagged.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Monday shows what to scale** (F-19 · AC-08 · Vision §4 (finding winners))  
   Given seeded Bargain Car Rentals Google campaigns over the last 14 days, one 40% better on CPA with 25 conversions.  
   When Monday's load runs.  
   Then it's on the Winners page with what it was compared against, a badge on the Campaigns tab, and a line in Wendlley's Monday thread.
2. **Brand and thin data never win** (F-19 · AC-08)  
   Given a "Brand" campaign 60% better, and an ad set 50% better but with 3 conversions.  
   When the scan runs.  
   Then neither is flagged; the thin one may appear under "almost winners".
3. **Performance Max only at campaign level** (F-19 · AC-08)  
   Given a PMax campaign.  
   When the scan runs.  
   Then it can win as a campaign but none of its parts are compared.
**QA checklist:**
- [ ] Monday (or time-travel): Winners page lists seeded winners with what they were compared against; brand campaigns absent.
**Covers:** AC-08 · F-19 · **Blocked by:** #6, #7, #12

## #19 Budget suggestions and Campaigns tab
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager, I want a suggested daily budget for each campaign or ad set to land on plan, so that deciding a budget change takes seconds, not a spreadsheet.  
_Flows F-20 · proved by done scenarios 1, 2, 3_

**What it should feel like:** Suggestions should feel like a sensible colleague's maths: they move the right way for the status, add up to what's needed, and are rounded to numbers you'd actually type into the platform.

**Explore on your own:**
- Check a client's footer total against the platform's own budgets.
- Find a channel where a suggestion would be wrong and see if the app holds back.

**What to build:** A suggested daily budget for each campaign or ad set, for staff to apply in the platform.
**Logic baked in:**
- Daily needed = remaining budget ÷ days left.
- Current total = sum of active daily budgets plus each lifetime budget's per-day equivalent (remaining ÷ days left in its flight) (the prototype's bug fix).
- The difference is shared across active budgets in proportion to their current budgets, at whichever level holds the budget (campaign or ad set). Shared budgets are one pool. Rounded to the nearest $5 (setting).
- Campaigns tab: channel → campaign → ad set / ad group → ad, with spend, KPIs, status, current budget (labelled daily / lifetime / shared and its level), suggested budget, winner badges, and a footer "Active budgets $X/day vs $Y/day needed".
- No suggestion where the channel has no budget field (ChatGPT fallback).
- The app never writes to ad platforms.
- Client page Campaigns tab (client page, approved by Austin 16 Dec; see `docs/reference/prototype/screens/client-page-mapping.md`): one channel at a time with a channel picker, and the suggestions per the prototype.
**Acceptance criteria:**
- [ ] AC-09: 10 seeded suggestion cases match to the cent.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A suggested daily budget to land on plan** (F-20 · AC-09 · Vision §4 (deciding a budget change))  
   Given Bargain Car Rentals Google $15,000, spent $6,000 to 14 Dec, three active campaigns at $200, $150 and $100/day.  
   When Wendlley opens the Campaigns tab.  
   Then footer: "Active budgets $450/day vs $529.41/day needed"; suggestions $235, $175 and $120 (shared in proportion, rounded to $5).
2. **Lifetime budgets count properly** (F-20 · AC-09)  
   Given MUJI TikTok with a lifetime-budget campaign.  
   When Wendlley opens Campaigns.  
   Then its per-day equivalent (remaining ÷ days left) is in the active total and labelled lifetime.
3. **No budget field, no guess** (F-20 · AC-09)  
   Given easyaml.com ChatGPT.  
   When Shrishti opens Campaigns.  
   Then "Suggestions not available for this channel"; nothing is written to any ad platform.
**QA checklist:**
- [ ] Open a pilot client's Campaigns tab: footer total matches the sum of active budgets; suggestions move in the right direction for its status.
**Covers:** AC-09 · F-20 · **Blocked by:** #6, #7, #9

## #20 Slack commands
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager in Slack, I want to ask /pacing or /performance for a client or an AM, so that I get an answer without leaving Slack.  
_Flows F-21 · proved by done scenarios 1, 2, 3, 4_

**What it should feel like:** It should feel like asking a colleague who always knows: misspell a name and it still understands, and it's back in seconds with the same numbers as the board.

**Explore on your own:**
- Misspell every client name as badly as you can.
- Try to get Slack to change a budget.

**What to build:** Quick answers in Slack.
**Logic baked in:**
- /pacing: all clients, attention first, with a dashboard link. /pacing [client]: that client across channels. /pacing [AM]: their clients.
- /performance: the same forms, for KPIs vs targets.
- Name matching allows misspellings (fuzzy match; asks "Did you mean…" if two are close).
- /pacing refresh [client]: reloads that client from Windsor now with `force_refresh` (needs a Standard plan or higher), shows today's spend so far separately; one client at a time; may still be up to the plan's refresh interval old.
- Only Viewers and above (linked Slack users) can use commands. No command changes anything.
**Acceptance criteria:**
- [ ] AC-11 commands: every form correct for each pilot client and AM, 5 misspelled names matched, 3 refreshes show spend newer than the morning load.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A quick check from Slack** (F-21 · AC-11 · Vision §4 (a quick question))  
   Given the seeded board.  
   When someone types `/pacing aussie bukets`.  
   Then Aussie Buckets' channels, statuses and a dashboard link come back, matching the board.
2. **By AM, and performance** (F-21 · AC-11)  
   Given the seeded board.  
   When someone types `/pacing wendlley` and `/performance leaselab`.  
   Then Wendlley's three clients, attention first; Leaselab's KPIs vs targets.
3. **Today's spend on demand** (F-21 · AC-11)  
   Given MUJI after the morning load.  
   When someone types `/pacing refresh MUJI`.  
   Then today's spend so far shows separately from the morning figures.
4. **Slack can't change budgets** (F-21 · AC-11)  
   Given any command.  
   When someone tries to change a budget from Slack.  
   Then there's no command for it; the reply points to the app.
**QA checklist:**
- [ ] Type `/pacing aussie bukets`: Aussie Buckets' pacing comes back.
- [ ] `/pacing refresh MUJI`: today's spend appears separately.
**Covers:** AC-11 (commands) · F-21 · **Blocked by:** #12, #17

## #21 AI wrapper and /pacing ask
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As an account manager or leadership in Slack, I want to ask a plain-English question about pacing, so that I get a straight answer I can trust without building a report.  
_Flows F-21 · proved by done scenarios 1, 2, 3_

**What it should feel like:** Answers should feel short and certain. If the AI can't back a figure with the database, it says so instead of guessing. It should never feel like it might run up a bill.

**Explore on your own:**
- Ask questions you already know the answer to and try to catch it out.
- Ask something it shouldn't answer, such as changing a budget.

**What to build:** Plain-English questions, cheaply and safely.
**Logic baked in:**
- One function for every AI call, through OpenRouter, model read from settings (Haiku-class default, Sonnet selectable).
- Daily cap US$0.50 (setting): checked before every call; Slack warning at 80%; stop at 100% with a plain message. OpenRouter key's own cap US$1.50.
- Cost logged per call from OpenRouter's response. Loop fail-safes: max steps, cost and time per run; retries with growing waits.
- The AI can only call a fixed set of read-only queries (no SQL of its own, no Windsor MCP writes).
- Every figure in an answer is checked against the database by code before it's sent; an answer with a mismatching figure isn't sent ("I couldn't verify that, see the dashboard").
- AI run records: question, tool calls, data returned, answer; kept 90 days, Admins only.
- Staff text is treated as data, never instructions.
**Acceptance criteria:**
- [ ] AC-11 questions: at least 18 of 20 correct; no answer sent with a figure that doesn't match.
- [ ] AC-13 (AI part): calls stop at the cap; a looping run ends.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Plain-English questions get checked answers** (F-21 · AC-11 · Vision §4 (a quick question))  
   Given the seeded board with Aussie Buckets Google critical.  
   When someone asks `/pacing ask "which of Shrishti's clients are overspending?"`.  
   Then the answer names Aussie Buckets Google with the same figures as the board.
2. **A figure it can't verify isn't sent** (F-21 · AC-11)  
   Given a test answer containing a wrong figure (test mode).  
   When the check runs.  
   Then the user gets "I couldn't verify that, see the dashboard" instead.
3. **The AI can't run up a bill** (F-21 · AC-13 · Vision §1 (running costs))  
   Given the daily cap set to 1c in test mode.  
   When someone asks a question.  
   Then they get the plain "limit reached" message and no AI call is made; at 80% a Slack warning went first.
**QA checklist:**
- [ ] Ask "which of Wendlley's clients are overspending?": the answer matches the board.
- [ ] In test mode, set the cap to 1c: the next question gets the plain "limit reached" message.
**Covers:** AC-11 (questions), AC-13 (AI cap, loop) · F-21 · A4, A5, A6, A12 · **Blocked by:** #20

## #22 Settings and Team screens
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As the Admin (Joe), I want to set normal rules once and make exceptions per client where needed, so that the rules fit each client without a sea of special cases.  
_Flows F-22 · proved by done scenarios 1, 2_

**What it should feel like:** Settings should feel tidy: the everyday ones first, exceptions visible on the client and listed in one place, and "Use normal" always one click away.

**Explore on your own:**
- Find a setting by searching for it, change it, then find every client it affects.

**Story 2.** As the Admin (Joe), I want to add people, set their role and mark who's an AM or escalation contact, so that the right people get the right messages.  
_Flows F-23 · proved by done scenarios 3_

**What it should feel like:** Team setup should take a minute per person, and the next summary should reflect it.

**Explore on your own:**
- Add a new AM and check they get their own thread the next morning.

**What to build:** The admin screens per the prototype redesign.
**Logic baked in:**
- Settings in 6 groups (Pacing · KPI alerts · Budgets · Winners and suggestions · Slack and alerts · Connections and safety), everyday settings first, "More settings" folded, "Find a setting" search, "Only changed".
- Normal values and size bands on Settings; client and channel exceptions on the client's Settings tab ("Change" / "Use normal"); Overrides lists every exception.
- Team: role cards, people rows (role, Slack user, AM and escalation toggles), deactivate.
- Admin-only edits; Editors can set client-level exceptions.
**Acceptance criteria:**
- [ ] AC-12: role checks per screen; restore works from both places.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Normal values in one place, exceptions in another** (F-22 · AC-12)  
   Given the global critical-overspend threshold +15%.  
   When Wendlley (Editor) sets +25% for MUJI on its Settings tab.  
   Then MUJI shows +25% "Changed"; Overrides lists it with +15% beside it; "Use normal" undoes it, logged.
2. **Editors can't change the normal values** (F-22 · AC-12)  
   Given Wendlley is an Editor.  
   When he opens Settings.  
   Then everything is read-only.
3. **Team set-up** (F-23 · AC-12)  
   Given Sophie is invited.  
   When Joe makes her Editor, links her Slack user and marks her AM and escalation contact.  
   Then she appears in escalation messages and gets her own AM thread from the next summary.
**QA checklist:**
- [ ] Set a client exception on its Settings tab: it shows in Overrides with the normal value beside it.
- [ ] As an Editor, open Settings: read-only.
**Covers:** AC-12 · F-22, F-23 · **Blocked by:** #2, #9

## #23 System health, report form and cut-off
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As anyone on the team, I want to report a problem from the page I'm on in one click, so that I don't have to explain where I was or what I saw.  
_Flows F-26 · proved by done scenarios 2_

**What it should feel like:** Reporting should feel effortless: type one line, get a reference back, done.

**Explore on your own:**
- Report a problem from three different pages and check what was captured.

**Story 2.** As the Admin (Joe), I want to see the app's health at a glance and stop everything in an emergency, so that I'm never in the dark and can always pull the plug.  
_Flows F-25, F-28 · proved by done scenarios 1, 3, 4_

**What it should feel like:** Health should feel like a dashboard light: green means relax. The cut-off should feel serious (you type CUT OFF) and total.

**Explore on your own:**
- Make something go stale in test mode and see how health shows it.
- Try to switch the app back on after a cut-off as someone who isn't the approver.

**What to build:** The in-app safety and health parts of the maintenance standard.
**Logic baked in:**
- System health panel (green / amber / red by code): running, errors, AI spend, backups, tests, protections, capacity, open alerts, data freshness per channel, HubSpot sync.
- Report-a-problem button on every page and a Slack link: auto-fills user, time, version, page, recent errors; saved with a REQ ID and sent through the router.
- Paused flag checked on every request. Cut-off (Admin types CUT OFF): pause the app, sign everyone out, disable the OpenRouter, Windsor and HubSpot keys where a program can; keys that can't be disabled by program are listed in the runbook. Only the named approver switches it back on.
- Backups: Supabase daily backups, weekly copy outside the hosting account, daily freshness check, restore script.
- Capacity warnings at 70% of any limit in the limits register (Windsor accounts and sources, HubSpot API, Sentry, database).
**Acceptance criteria:**
- [ ] AC-13: cut-off pauses, signs out and disables keys; restored row counts match.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Health at a glance** (F-25 · AC-13)  
   Given a seeded stale Meta load and a failed HubSpot sync.  
   When Joe opens System health.  
   Then data freshness for Meta is amber/red and HubSpot sync is red, each with the reason; everything else green.
2. **Reporting a problem takes one click** (F-26 · AC-13)  
   Given Shrishti is on Aussie Buckets.  
   When she clicks Report a problem and types "numbers look off".  
   Then a REQ reference comes back and the alerts channel shows it with her name, the page, time, version and recent errors filled in.
3. **The emergency stop works** (F-28 · AC-13)  
   Given test mode.  
   When Joe types CUT OFF.  
   Then everyone is signed out, the app shows "paused", the keys that can be disabled are, and only the approver can switch it back on.
4. **Backups can be restored** (AC-13)  
   Given the latest backup.  
   When the restore script runs into the test environment.  
   Then row counts match.
**QA checklist:**
- [ ] Click Report a problem: the alert channel gets a REQ with your page filled in.
- [ ] In test mode, type CUT OFF: you're signed out and the app shows "paused".
**Covers:** AC-13 · F-26, F-28 · A10, A13, A17, A20, A24 · **Blocked by:** #2, #11

## #24 Maintenance checks and the Claude task
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As the Admin (Joe), I want the maintenance agent to stay silent on good days and wake up on bad ones, so that I only hear about maintenance when something needs attention.  
_Flows F-25 · proved by done scenarios 1, 2, 3_

**What it should feel like:** Most days should feel like nothing: no messages, no AI spend. A bad day should bring one clear message with the finding.

**Explore on your own:**
- Break one job in test mode and see what you get, and when.

**What to build:** The checks that wake the maintenance agent only on a bad day.
**Logic baked in:**
- Daily checks run in the app's own jobs at 07:00: missed or failed jobs vs the job register, data-check failures, Sentry issues, AI spend stops, backup freshness, alerts without a brief.
- Weekly checks in GitHub Actions: regression tests, expiring keys, vendor feeds, vulnerability scan.
- A clean day: no AI, no message. A finding: the alert goes through the router and the Claude scheduled task is fired with build, run type and findings.
- Smoke test: a GitHub Action fires the task and the task posts to Slack.
- kit config, registers and acceptance criteria kept current; a check fails if code changed and docs didn't.
**Acceptance criteria:**
- [ ] Seeded missed job → one alert and one task fire; clean day → nothing.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **A clean day is silent** (F-25 · Maintenance kit A2, A9)  
   Given every job ran and every check passes.  
   When the 07:00 daily checks run.  
   Then no message, no AI call.
2. **A bad day wakes the maintenance agent** (F-25)  
   Given a seeded missed 6:00 load.  
   When the 07:00 checks run.  
   Then one alert through the router and one Claude task fired with the build, run type and finding.
3. **The agent can actually be reached** (F-25)  
   Given the smoke-test GitHub Action.  
   When it runs.  
   Then a message from the Claude task arrives in the system channel.
**QA checklist:**
- [ ] Run the smoke test: a message arrives in the system channel from the Claude task.
**Covers:** A2, A9, A23 · F-25 · **Blocked by:** #11, #23

## #25 Sentry poller, watchdog and SOP helper (shared services repo)
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As the Admin (Joe), I want a watchdog that stops runaway AI spend and tells me, so that a bug can never cost us real money overnight.  
_Flows F-28, F-25 · proved by done scenarios 1, 2_

**What it should feel like:** It should feel like a smoke alarm: silent until it matters, then loud on Slack and email, and it never turns things back on by itself.

**Explore on your own:**
- Simulate a spending spike in test mode and see what's switched off and who hears about it.

**Story 2.** As anyone on the team, I want to ask the Slack app how to do something and get our own SOP, so that I don't have to find the right Notion page.  
_Flows F-27 · proved by done scenarios 3_

**What it should feel like:** It should feel like asking the person who wrote the SOP: a short answer and the link. If it doesn't know, it says so rather than inventing an answer.

**Explore on your own:**
- Ask it things the SOPs don't cover and see what it does.

**What to build:** The remaining shared services.
**Logic baked in:**
- Sentry poller every 5–10 min: new or returning issues to the router.
- Watchdog every minute: AI spend or call rate many times normal fires the cut-off and alerts by Slack and email; never switches anything back on.
- SOP helper: answers "how do I…" in Slack only from the Notion SOPs, links the SOP used, logs unanswered questions as REQ alerts; its own OpenRouter key and daily cap.
**Acceptance criteria:**
- [ ] AC-13 (watchdog): breaking the spend rule in test mode fires the cut-off.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Runaway AI spend pulls the plug** (F-28 · AC-13)  
   Given test mode, AI call rate many times normal.  
   When the watchdog runs.  
   Then the cut-off fires and Joe gets Slack and email; nothing switches back on by itself.
2. **New errors reach the team** (F-25)  
   Given a new Sentry issue.  
   When the poller runs.  
   Then it's posted through the router with a reference.
3. **How do I…? answers from the SOPs only** (F-27)  
   Given the Notion SOPs are written.  
   When Sophie asks the Slack app "how do I change a budget?", then "what's the weather?".  
   Then the first gets the answer with the SOP link; the second is logged as unanswered.
**QA checklist:**
- [ ] Ask the Slack app "how do I change a budget?": it answers with the SOP link.
**Covers:** AC-13 (watchdog) · F-27, F-28 · **Blocked by:** #11, #23 · **Repo:** shared services

## #26 Budget sheet import (only if Joe wants it)
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As the Admin (Joe), I want to load the current budget sheets once at go-live, with a preview first, so that we don't hand-type 67 clients' budgets into HubSpot.  
_Flows F-13 · proved by done scenarios 1, 2_

**What it should feel like:** Importing should feel like a careful mail merge: you see every match and problem before anything is written.

**Explore on your own:**
- Upload a sheet with deliberate mistakes and see if each is caught.

**What to build:** A one-off import from the pacing sheets into HubSpot, if the team doesn't fill the fields themselves.
**Logic baked in:**
- Upload, preview of matches (client + channel) and problems (unknown client, missing channel, totals not adding up), fix or skip, confirm.
- Writes through the same guarded path as #13, one client at a time, all logged.
**Acceptance criteria:**
- [ ] Every imported line matches the source sheet (SOW AC-04 import part).
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Nothing is written until it's previewed** (F-13 · SOW AC-04 (import))  
   Given a test sheet with the 6 pilot clients, one misspelled client and one row where channels don't add to the total.  
   When Joe uploads it.  
   Then the preview lists matches and both problems; nothing is written until he confirms.
2. **Import goes through the same safe path** (F-13 · AC-15)  
   Given the confirmed import.  
   When it runs.  
   Then each client is written through the Edit budget path one at a time, logged, and every line matches the sheet.
**QA checklist:**
- [ ] Upload a test sheet: the preview lists matches and problems before anything is written.
**Covers:** F-13 · **Blocked by:** #13

## #27 Handover pack
**User stories:** what this ticket is for, in the team's words. QA against these first: use it as that person and judge whether it does the job and feels the way it should. The scenarios further down are the exact proof.

**Story 1.** As Joe and Aperitif's team, I want everything we need to run the tool without Transpera, so that we own it from day one.  
_Flows all · proved by done scenarios 1, 2_

**What it should feel like:** Handover should feel like moving into a house with the manuals in the drawer: every alert has a page, every task has an SOP, and the drill proves it.

**Explore on your own:**
- Pick any alert type and follow the runbook cold, without asking anyone.

**What to build:** Everything Aperitif needs to run it.
**Logic baked in:** Runbook (fixed headings filled), SOPs from the feature register written to Notion with test-mode screenshots, UAT checklist from AC-01 to AC-19, acceptance drill (fire every alert type), training notes per role, accepted version tagged.
**Acceptance criteria:**
- [ ] AC-14: documents delivered; the champion completes each SOP task without help.
**Done looks like (scenarios):** the state of done for this ticket. Each one is checked on the preview in test mode against the seed reference in `docs/planning/tickets.md`, and the PR shows each one working (screenshot or short recording, in this order).

1. **Aperitif can run it without us** (AC-14 · Vision §10 (who does what))  
   Given the handover pack.  
   When Joe walks the acceptance drill.  
   Then every alert type fires and arrives with a working command; the champion completes each SOP without help.
2. **Every AC has its UAT line** (AC-14)  
   Given the UAT checklist.  
   When Joe reads it.  
   Then there's a line for each of AC-01 to AC-19, each pointing to the done scenarios that prove it.
**QA checklist:**
- [ ] Walk the acceptance drill with Joe: every alert arrives with a working command.
**Covers:** AC-14 · **Blocked by:** all others
