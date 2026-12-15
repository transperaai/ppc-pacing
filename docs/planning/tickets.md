# Tickets: full specs (draft for approval, 15 Dec 2026)

Each ticket below becomes one GitHub issue. Sections:
- **What to build**: the end-to-end behaviour.
- **Logic baked in**: every rule the code enforces, so you can see exactly what was built.
- **Acceptance criteria**: automated tests that must pass (they trace to `maintenance/acceptance-criteria.md`).
- **QA checklist**: what you (or Joe) click through on the preview link before merging, each under a minute.
- **Covers / Blocked by**.

Terminology: **client level** = HubSpot company; **channel deal level** = one Performance Pipeline deal per channel; **linked account** = a Windsor ad account confirmed against a channel deal.

---

## #1 App skeleton, Google sign-in and roles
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
**QA checklist:**
- [ ] Open the preview link, sign in with an aperitif.agency Google account: lands on the empty board.
- [ ] Try a personal Gmail: refused with the invite message.
- [ ] As Admin, switch a test user Viewer → Editor → Admin and confirm the menu changes.
- [ ] Deactivate the test user in another browser: they're signed out.
**Covers:** AC-12 (roles) · F-23 · A18, A19, A21, A22 · **Blocked by:** none

## #2 Records, settings history and change log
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
**QA checklist:**
- [ ] Change a test setting, open Change log: the row shows you, the time, old → new and your reason.
- [ ] Click Restore: the old value is back and a new log row says "Restored".
**Covers:** AC-12 · F-22 · A1, A2, A7, A23 · **Blocked by:** #1

## #3 Test mode and seeded pilot data
**What to build:** One Admin switch that runs the real app with nothing real happening.
**Logic baked in:**
- In test mode, Windsor, HubSpot and Slack calls go to saved fake responses; nothing is written to HubSpot or posted to real Slack (messages go to a test log / test channel).
- Seed data: the 6 pilot clients (Aussie Buckets, Bargain Car Rentals, easyaml.com, Leaselab, MUJI, White & Co.) with their real channel structure, plus a seeded Pinterest and Reddit client, and the edge cases every AC needs.
- Separate AI budget in test mode.
- A clear "TEST MODE" banner on every screen.
- Replay: any logged input can be re-run in test mode (used by /diagnose).
**Acceptance criteria:**
- [ ] With test mode on, no outbound call reaches HubSpot, Windsor or Slack (asserted by the HTTP layer).
- [ ] Seed loads the same data every time.
**QA checklist:**
- [ ] Switch test mode on: banner shows, board fills with the 8 seeded clients.
- [ ] Switch off: banner gone, seeded data hidden.
**Covers:** A8 · F-29 · **Blocked by:** #2

## #4 Clients from HubSpot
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
**Acceptance criteria:**
- [ ] A new seeded company + channel deals appears within 1 minute of the webhook (AC-04 part).
- [ ] Each PPC Status combination at both levels gives the right state (AC-18).
- [ ] A missed webhook is caught by the 15-minute check.
**QA checklist:**
- [ ] In test mode, fire a "new company" webhook: the client appears with its channels.
- [ ] Set a channel deal to Paused: no alerts for it; set the client to Ended: it moves to "Not active", collapsed.
- [ ] Change the Account Manager on a deal: the client shows the new AM.
- [ ] Delete a test channel deal in HubSpot (test mode): it moves to "Not active" with its history, and the next summary says "Removed in HubSpot".
**Covers:** AC-04 (part), AC-18 · F-01, F-04, F-05 · **Blocked by:** #3

## #5 Windsor daily load: Google Ads (first channel, end to end)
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
**QA checklist:**
- [ ] Open a pilot Google Ads client: yesterday's spend matches Windsor's own dashboard.
- [ ] In test mode, trigger "empty response": a No data alert appears and the figures say "out of date".
- [ ] Re-run the load: numbers don't double.
**Covers:** AC-01, AC-02, AC-03 · F-14 · **Blocked by:** #3

## #6 Windsor: Meta, Microsoft, LinkedIn
**What to build:** The same load for three more channels.
**Logic baked in:**
- Meta: campaign / ad set / ad; budgets at campaign (Advantage) or ad set, daily or lifetime; Meta budgets arrive in cents and are converted. Frequency read.
- Microsoft: campaign / ad group / ad; daily budgets only; shared budgets treated as one pool; impression share lost to budget.
- LinkedIn: Windsor's "campaign group" is LinkedIn's "Campaign" and Windsor's "campaign" is LinkedIn's "Ad set"; the app shows LinkedIn's own names. Ad level = creative. Frequency read.
- All checks from #5 apply per channel.
**Acceptance criteria:**
- [ ] AC-02 samples pass on each of the three channels.
- [ ] Meta budgets in cents convert to dollars to the cent.
**QA checklist:**
- [ ] Open easyaml.com: LinkedIn shows LinkedIn's names; Meta and Bing spend match Windsor.
**Covers:** AC-02 · F-14 · **Blocked by:** #5

## #7 Windsor: TikTok, Pinterest, Reddit, ChatGPT ads
**What to build:** The last four channels.
**Logic baked in:**
- TikTok, Pinterest, Reddit: campaign (CBO) or ad group budgets, daily or lifetime; Pinterest ads are pin promotions; Smart+ TikTok campaigns handled as campaign level.
- ChatGPT ads: newest connector. If Windsor has no budget field, pacing uses the HubSpot budget vs spend only and budget suggestions are switched off for this channel (shown as "not available for this channel").
- All checks from #5 apply.
**Acceptance criteria:**
- [ ] AC-02 samples pass on each channel (Pinterest and Reddit on seeded data until a real client exists).
- [ ] ChatGPT with no budget field shows pacing and no suggestions.
**QA checklist:**
- [ ] Open MUJI: TikTok spend matches Windsor.
- [ ] Open easyaml.com ChatGPT: pacing shows; suggestions say "not available".
**Covers:** AC-02 · F-14 · **Blocked by:** #5

## #8 Link Windsor accounts to channel deals
**What to build:** The one place HubSpot and Windsor get joined, always confirmed by a person.
**Logic baked in:**
- Windsor's account list (`ds-accounts`) is read at every load and on "Check Windsor now", so new accounts don't wait for 6:00.
- Suggestions: for each unlinked account, the channel deal on the same channel whose client name best matches the account name (fuzzy match, score shown). Nothing links without an Editor clicking Confirm.
- A channel deal can have several linked accounts; their figures are added together.
- Flags: Unmapped (account with no deal: in the 9:00 summary until linked or ignored), Budget but nothing to pace (deal with a budget and no account), Needs setup (deal with no channel, or currency mismatch).
- Ignore account: hides it from Unmapped (logged, reversible).
- Every link, unlink and ignore is logged. Links live in the app only, never written to HubSpot.
**Acceptance criteria:**
- [ ] AC-04: every seeded case gets the right flag; two accounts on one deal are summed; no link without a confirm.
**QA checklist:**
- [ ] Clients & accounts → Needs linking: a suggested match shows with its score; Confirm links it.
- [ ] A deal with no account shows "Budget but nothing to pace".
- [ ] Ignore an account: it folds away and the log shows it.
**Covers:** AC-04 · F-01, F-02, F-03 · **Blocked by:** #4, #5

## #9 Pacing engine and pacing board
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
**Acceptance criteria:**
- [ ] AC-05 core: the worked calculation cases match to the cent (calendar month, start/end dates, dated lines, mid-month change, two accounts summed, lifetime).
- [ ] AC-06 statuses: every case just inside / outside each threshold gets the right status.
**QA checklist:**
- [ ] Pick a pilot client, work out spend ÷ expected by hand from Windsor: the board matches.
- [ ] Filter by an AM: only their clients; tab counts match the list.
- [ ] Client page shows one actual-spend figure per channel, not split.
**Covers:** AC-05 (core), AC-06 · F-14, F-24 · **Blocked by:** #8

## #10 Alerts engine and Alerts log
**What to build:** One alert per issue, kept open until it's resolved.
**Logic baked in:**
- Alert types and default routing (A3): critical overspend, spend stopped (no spend yesterday, budget left, spent in prior 3 days), no data, spend with no budget → immediate; underpacing, overpacing → summary + AM thread; critical underpacing → AM thread, highlighted; unmapped → summary until linked; budget missing (day 1) → summary.
- Each alert has a reference ID (prefix by type) and a link to the matching view.
- An alert opens once per issue (dedupe key = client + channel + type), stays open until the condition clears on a load (auto-closes) or someone resolves it.
- "Mark known" needs a note and stops repeats until the status changes.
- Open critical alerts repeat in the AM's thread each morning until resolved or known; no escalation.
- Paused channels and muted clients raise no alerts, except spend on a paused channel raises "spend with no budget".
- Alerts log: Open / Known / Closed tabs, Mine / All, filters, search by client or reference; row opens the client's Activity tab.
**Acceptance criteria:**
- [ ] AC-06: every seeded alert case opens exactly one alert with the right routing; none inside its range.
- [ ] Alerts close on the next load once back in range.
**QA checklist:**
- [ ] In test mode, push a client over +15%: one critical overspend alert with a reference ID.
- [ ] Mark it known with a note: it moves to Known.
- [ ] Bring it back in range and run the load: it closes.
**Covers:** AC-06, AC-18 (alerts) · F-15 · **Blocked by:** #9

## #11 Alert router and Slack app (shared services repo)
**What to build:** The shared Cloudflare alert router and the one Slack app for Aperitif's suite.
**Logic baked in:**
- Every alert from any build goes through the router: four-line layout ending in the one command to paste, reference ID, dedupe of repeats, open-alerts list, posted to Slack.
- One Slack app for the suite (slash commands, posting, the SOP helper later).
- Messages always start with the build name.
- Router runs outside Vercel (Cloudflare Workers) so it works if the app is down.
**Acceptance criteria:**
- [ ] A test alert posts once in the four-line layout; a duplicate within the window doesn't post again.
**QA checklist:**
- [ ] Send a test alert from the app: it appears once in the test Slack channel with the build name and a reference ID.
**Covers:** A14 · F-15, F-25 · **Blocked by:** #1 · **Repo:** shared services

## #12 Slack: immediate alerts, 9:00 summary, AM threads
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
**QA checklist:**
- [ ] Next weekday at 9:00, check the test channel: one summary, one thread per AM.
- [ ] Click 3 links: each opens the right client with the same numbers.
- [ ] Toggle the Monday recap off and on in test mode: the Monday summary changes.
**Covers:** AC-10 · F-15, F-16 · **Blocked by:** #10, #11

## #13 Edit budget in the app, with HubSpot write-back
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
**Acceptance criteria:**
- [ ] AC-15: all 10 seeded edits behave as specified, including the stale-form block, the rejected write and write-back off.
**QA checklist:**
- [ ] Change a test client's Meta budget: you must type a reason and retype the amount; pasting is blocked.
- [ ] Open the form, change the value in HubSpot (test mode), then save: blocked with the new value shown.
- [ ] With write-back on in a sandbox, save: HubSpot shows the new value and Change log has the row.
- [ ] Hold a big HubSpot change on a channel, then open Edit budget on it: blocked with a link to Budget changes.
**Covers:** AC-15 · F-06, F-09, F-10 · **Blocked by:** #4, #9

## #14 HubSpot budget changes: apply or hold
**What to build:** Budget changes made in HubSpot, handled by the big/small rules.
**Logic baked in:**
- Size bands (setting): Small < $5k a month, Medium $5k–$20k, Large > $20k, auto-assigned from the client total.
- Small change: applied within a minute, logged "from HubSpot", FYI in the budget-alerts channel tagging the AM, listed in the 9:00 summary.
- Big change: held; pacing keeps the current budget; alert tags the AM; listed on Budget changes. Confirm needs the reason and the retyped amount; "Keep $old" writes the old value back to HubSpot.
- Unconfirmed after 24 h: escalates to the escalation contacts (setting; Sophie and Wendlley for now); reminders every 3 days.
- A HubSpot change is turned into app values with the same rules as Edit budget (channel change moves the client total; client-only change shared across channels in proportion).
- A HubSpot change to a channel that has a future-dated app change scheduled is always held (whatever its size), flagged "Conflicts with a scheduled change", so the AM picks which one stands.
**Acceptance criteria:**
- [ ] AC-16: every seeded change just under / over the rule per band behaves as specified, including escalation timing and no echo loop.
**QA checklist:**
- [ ] In test mode, raise a Small client's channel by 20%: applied, FYI in budget-alerts.
- [ ] Raise it by 150% and $2k: held on Budget changes; Confirm needs the retype.
- [ ] Leave one held for 24 h (time travel in test mode): escalation message tags the contacts.
**Covers:** AC-16 · F-07 · **Blocked by:** #12, #13

## #15 Budget mismatch and nightly reconcile
**What to build:** Keeping the client total and channel budgets honest, and the app and HubSpot in step.
**Logic baked in:**
- Whenever the client total ≠ sum of active channel deal budgets (from either side): one "Budget mismatch" alert tagging the AM; client page shows both figures; pacing uses the channel budgets; alert closes when they match.
- Nightly (02:00) reconcile compares every budget and status in the app with HubSpot; each difference raises an out-of-sync alert naming the client, field and both values. Nothing is changed automatically.
**Acceptance criteria:**
- [ ] AC-17 and AC-19: every seeded case alerts correctly; reconcile changes nothing.
**QA checklist:**
- [ ] Set a test client's total $500 above the channel sum: mismatch alert and both figures on the client page.
- [ ] Fix it: alert closes.
**Covers:** AC-17, AC-19 · F-08, F-09 · **Blocked by:** #13

## #16 Flights: Extras and month rollover
**What to build:** Planned non-linear months that don't raise false alerts.
**Logic baked in:**
- Flight planner jobs: Add an Extra (name, amount, dates, reason, "client approved", retype) and Edit Extras (change or remove; ended Extras read-only).
- Extras live in the app only; HubSpot keeps the normal monthly budget.
- Expected line = normal budget line + each Extra spread evenly over its dates, stacked; status judged on the combined line; actual spend combined.
- When an Extra ends: one line "Extra 'name' ended, $X underspent (combined)" in the summary and AM thread; the rest of the month paces on the normal budget only; unspent Extra money is not carried forward.
- Forecast follows the plan (flight-aware).
- Slack status lines inside a flight show its name and reason.
- Month rollover on the 1st: normal budgets carry over, Extras and dated lines end, scheduled changes apply; "Budget missing" for any channel that spent last month with no budget now.
**Acceptance criteria:**
- [ ] AC-05 flights cases (Extra, Extra ending, rollover) match the worked calculation to the cent.
- [ ] AC-06 budget missing fires on day 1 only for channels that spent last month.
**QA checklist:**
- [ ] Add a $2k Extra for 10 days on a test client: the expected line steps up for those days only.
- [ ] Time-travel past its end: the underspend line appears and pacing drops back to the normal budget.
**Covers:** AC-05 (flights), AC-06 (budget missing) · F-11, F-12 · **Blocked by:** #9

## #17 KPI alerts and KPI targets
**What to build:** Performance alerts on each client's own KPIs.
**Logic baked in:**
- KPIs: CPA, ROAS, CPM, CPC, CTR, conversions, conversion rate, conversion value, impression share lost to budget (Google, Microsoft), frequency (Meta, LinkedIn, Pinterest, Reddit). Higher is worse for CPA, CPM, CPC, IS lost and frequency; lower is worse for the rest.
- Rule (settings G/CC): worse than target, or than its previous 4-week average, by more than 20%, for 2 days in a row, measured over the last 7 days; no alert below 10 conversions (1,000 impressions for CTR and CPM).
- Baseline-only: a KPI switched on with no target alerts only against its 4-week average.
- No KPIs set = pacing alerts only.
- Client types (Lead gen, Ecommerce, Awareness, custom) with default main KPI and KPIs on. Bulk "Apply template" fills only missing KPIs and keeps existing targets; needs a preview and a reason.
- KPI targets screen: "N of 67 complete" progress, Incomplete / Complete / All, Set up opens on the first missing channel. Every change logged.
- KPI alert counts are the same everywhere (board, client page, Alerts log). Overall (all-channel) KPIs show on the client page but don't alert.
**Acceptance criteria:**
- [ ] AC-07: KPIs match to 2 decimals; an alert for every seeded breach and no other case; changes recorded.
**QA checklist:**
- [ ] Apply the Lead gen template to a test client: CPA, conversions, CVR and CTR switch on.
- [ ] Set a CPA target 30% better than actual: after 2 seeded days, a KPI alert in the AM thread.
**Covers:** AC-07 · F-17, F-18 · **Blocked by:** #9, #10

## #18 Winners scan
**What to build:** Every Monday, what's working that should get more budget.
**Logic baked in:**
- Runs Monday after the load, over the last 14 days.
- Campaigns vs the client's channel average excluding brand (brand = name contains a keyword from an editable list, default "Brand"); ad sets / ad groups vs other ad sets in the same campaign; ads vs other ads in the same ad set.
- Winner = more than 30% better on the main KPI with enough volume: 10 conversions or $500 spend (ads: 5 conversions or $250).
- Performance Max can only win at campaign level. Too little volume in the peer group = no winner, never a false one.
- Badge on the client page and Campaigns tab, Winners page (rebuilt each Monday, no history), lines in each AM's Monday thread, near-misses folded as "almost winners".
**Acceptance criteria:**
- [ ] AC-08: only qualifying seeded winners flagged.
**QA checklist:**
- [ ] Monday (or time-travel): Winners page lists seeded winners with what they were compared against; brand campaigns absent.
**Covers:** AC-08 · F-19 · **Blocked by:** #6, #7, #12

## #19 Budget suggestions and Campaigns tab
**What to build:** A suggested daily budget for each campaign or ad set, for staff to apply in the platform.
**Logic baked in:**
- Daily needed = remaining budget ÷ days left.
- Current total = sum of active daily budgets plus each lifetime budget's per-day equivalent (remaining ÷ days left in its flight) (the prototype's bug fix).
- The difference is shared across active budgets in proportion to their current budgets, at whichever level holds the budget (campaign or ad set). Shared budgets are one pool. Rounded to the nearest $5 (setting).
- Campaigns tab: channel → campaign → ad set / ad group → ad, with spend, KPIs, status, current budget (labelled daily / lifetime / shared and its level), suggested budget, winner badges, and a footer "Active budgets $X/day vs $Y/day needed".
- No suggestion where the channel has no budget field (ChatGPT fallback).
- The app never writes to ad platforms.
**Acceptance criteria:**
- [ ] AC-09: 10 seeded suggestion cases match to the cent.
**QA checklist:**
- [ ] Open a pilot client's Campaigns tab: footer total matches the sum of active budgets; suggestions move in the right direction for its status.
**Covers:** AC-09 · F-20 · **Blocked by:** #6, #7, #9

## #20 Slack commands
**What to build:** Quick answers in Slack.
**Logic baked in:**
- /pacing: all clients, attention first, with a dashboard link. /pacing [client]: that client across channels. /pacing [AM]: their clients.
- /performance: the same forms, for KPIs vs targets.
- Name matching allows misspellings (fuzzy match; asks "Did you mean…" if two are close).
- /pacing refresh [client]: reloads that client from Windsor now with `force_refresh` (needs a Standard plan or higher), shows today's spend so far separately; one client at a time; may still be up to the plan's refresh interval old.
- Only Viewers and above (linked Slack users) can use commands. No command changes anything.
**Acceptance criteria:**
- [ ] AC-11 commands: every form correct for each pilot client and AM, 5 misspelled names matched, 3 refreshes show spend newer than the morning load.
**QA checklist:**
- [ ] Type `/pacing aussie bukets`: Aussie Buckets' pacing comes back.
- [ ] `/pacing refresh MUJI`: today's spend appears separately.
**Covers:** AC-11 (commands) · F-21 · **Blocked by:** #12, #17

## #21 AI wrapper and /pacing ask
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
**QA checklist:**
- [ ] Ask "which of Wendlley's clients are overspending?": the answer matches the board.
- [ ] In test mode, set the cap to 1c: the next question gets the plain "limit reached" message.
**Covers:** AC-11 (questions), AC-13 (AI cap, loop) · F-21 · A4, A5, A6, A12 · **Blocked by:** #20

## #22 Settings and Team screens
**What to build:** The admin screens per the prototype redesign.
**Logic baked in:**
- Settings in 6 groups (Pacing · KPI alerts · Budgets · Winners and suggestions · Slack and alerts · Connections and safety), everyday settings first, "More settings" folded, "Find a setting" search, "Only changed".
- Normal values and size bands on Settings; client and channel exceptions on the client's Settings tab ("Change" / "Use normal"); Overrides lists every exception.
- Team: role cards, people rows (role, Slack user, AM and escalation toggles), deactivate.
- Admin-only edits; Editors can set client-level exceptions.
**Acceptance criteria:**
- [ ] AC-12: role checks per screen; restore works from both places.
**QA checklist:**
- [ ] Set a client exception on its Settings tab: it shows in Overrides with the normal value beside it.
- [ ] As an Editor, open Settings: read-only.
**Covers:** AC-12 · F-22, F-23 · **Blocked by:** #2, #9

## #23 System health, report form and cut-off
**What to build:** The in-app safety and health parts of the maintenance standard.
**Logic baked in:**
- System health panel (green / amber / red by code): running, errors, AI spend, backups, tests, protections, capacity, open alerts, data freshness per channel, HubSpot sync.
- Report-a-problem button on every page and a Slack link: auto-fills user, time, version, page, recent errors; saved with a REQ ID and sent through the router.
- Paused flag checked on every request. Cut-off (Admin types CUT OFF): pause the app, sign everyone out, disable the OpenRouter, Windsor and HubSpot keys where a program can; keys that can't be disabled by program are listed in the runbook. Only the named approver switches it back on.
- Backups: Supabase daily backups, weekly copy outside the hosting account, daily freshness check, restore script.
- Capacity warnings at 70% of any limit in the limits register (Windsor accounts and sources, HubSpot API, Sentry, database).
**Acceptance criteria:**
- [ ] AC-13: cut-off pauses, signs out and disables keys; restored row counts match.
**QA checklist:**
- [ ] Click Report a problem: the alert channel gets a REQ with your page filled in.
- [ ] In test mode, type CUT OFF: you're signed out and the app shows "paused".
**Covers:** AC-13 · F-26, F-28 · A10, A13, A17, A20, A24 · **Blocked by:** #2, #11

## #24 Maintenance checks and the Claude task
**What to build:** The checks that wake the maintenance agent only on a bad day.
**Logic baked in:**
- Daily checks run in the app's own jobs at 07:00: missed or failed jobs vs the job register, data-check failures, Sentry issues, AI spend stops, backup freshness, alerts without a brief.
- Weekly checks in GitHub Actions: regression tests, expiring keys, vendor feeds, vulnerability scan.
- A clean day: no AI, no message. A finding: the alert goes through the router and the Claude scheduled task is fired with build, run type and findings.
- Smoke test: a GitHub Action fires the task and the task posts to Slack.
- kit config, registers and acceptance criteria kept current; a check fails if code changed and docs didn't.
**Acceptance criteria:**
- [ ] Seeded missed job → one alert and one task fire; clean day → nothing.
**QA checklist:**
- [ ] Run the smoke test: a message arrives in the system channel from the Claude task.
**Covers:** A2, A9, A23 · F-25 · **Blocked by:** #11, #23

## #25 Sentry poller, watchdog and SOP helper (shared services repo)
**What to build:** The remaining shared services.
**Logic baked in:**
- Sentry poller every 5–10 min: new or returning issues to the router.
- Watchdog every minute: AI spend or call rate many times normal fires the cut-off and alerts by Slack and email; never switches anything back on.
- SOP helper: answers "how do I…" in Slack only from the Notion SOPs, links the SOP used, logs unanswered questions as REQ alerts; its own OpenRouter key and daily cap.
**Acceptance criteria:**
- [ ] AC-13 (watchdog): breaking the spend rule in test mode fires the cut-off.
**QA checklist:**
- [ ] Ask the Slack app "how do I change a budget?": it answers with the SOP link.
**Covers:** AC-13 (watchdog) · F-27, F-28 · **Blocked by:** #11, #23 · **Repo:** shared services

## #26 Budget sheet import (only if Joe wants it)
**What to build:** A one-off import from the pacing sheets into HubSpot, if the team doesn't fill the fields themselves.
**Logic baked in:**
- Upload, preview of matches (client + channel) and problems (unknown client, missing channel, totals not adding up), fix or skip, confirm.
- Writes through the same guarded path as #13, one client at a time, all logged.
**Acceptance criteria:**
- [ ] Every imported line matches the source sheet (SOW AC-04 import part).
**QA checklist:**
- [ ] Upload a test sheet: the preview lists matches and problems before anything is written.
**Covers:** F-13 · **Blocked by:** #13

## #27 Handover pack
**What to build:** Everything Aperitif needs to run it.
**Logic baked in:** Runbook (fixed headings filled), SOPs from the feature register written to Notion with test-mode screenshots, UAT checklist from AC-01 to AC-19, acceptance drill (fire every alert type), training notes per role, accepted version tagged.
**Acceptance criteria:**
- [ ] AC-14: documents delivered; the champion completes each SOP task without help.
**QA checklist:**
- [ ] Walk the acceptance drill with Joe: every alert arrives with a working command.
**Covers:** AC-14 · **Blocked by:** all others
