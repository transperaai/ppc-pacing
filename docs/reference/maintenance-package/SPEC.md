# Maintenance agent template: spec v1

Version 1 · 14 Dec 2026

## Summary

The maintenance agent is not one AI bot. It is three layers that every client build ships with, plus a small set of services shared across a client's whole suite. On a good day nobody hears from it and no AI runs. On a bad day the system owner gets one Slack message with the command to paste next.

1. **Built into the app.** Code in every build from day one: records, the AI call wrapper with spend limits, fail-safes, the cut-off, settings, test mode, dashboard and report form. A system built without these cannot be maintained this way later.
2. **Outside services.** Switched on, not built: Sentry, OpenRouter key caps, GitHub rules and Dependabot, database backups, Slack, Notion.
3. **The kit.** A `/maintenance` folder in each repo: rules, procedures, templates, scheduled check scripts and the per-build config. Plain-code checks run first, and Claude is only woken when a check finds something.

The operator flow follows the six steps on the recommendation slide: checks run, one alert, diagnose, fix brief, fix and test, approve.

Every component is specified in the same four-part shape so nothing is overbuilt:

- **Principle:** the one risk it exists to stop, which is what it is measured against.
- **Floor:** the minimum every build gets.
- **Dials:** the settings that size it to the build.
- **Scale up when / skip when:** plain rules for deciding.

Source material: the Maintenance inventory workbook (tabs 1 to 4 are the source of truth) and the recommendation slide. Where this spec differs from the workbook, the decisions below win.

## Decisions

These were agreed on 14 Dec 2026 and override the workbook where they differ.

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Claude subscription | The client buys and owns a Claude plan. Pro to start, Max once several builds are live. All scheduled work runs on it. |
| 2 | Error tracking | Free Sentry, one organisation per client, one project per build. A plain script polls Sentry's API every 5 to 10 minutes and posts new issues to Slack. Upgrade to Team (about US$26 a month for the whole suite) if errors pass 70% of the 5,000 monthly allowance or a second login is needed. |
| 3 | Job monitoring | No Healthchecks.io. Jobs log start and finish to the app's runs table, and the daily check spots missed jobs. Sentry's one free cron monitor watches the daily check itself. A missed job is noticed the next morning, not instantly. |
| 4 | Reporting | Alerts only. No scheduled health, spend or usage reports. The dashboard is the reporting. A monthly report may be discussed later. |
| 5 | Component sizing | Every component is specified as principle, floor, dials and scale-up/skip rules, so each build gets only what it needs. |
| 6 | Stacks | One stack is preferred but not guaranteed. The template is a stack-agnostic contract plus a reference build for the main stack. |
| 7 | Faults on build + agent | The acceptance-criteria check is a label, not a gate. The agent diagnoses and briefs anything broken. A fix with no matching criterion also adds a new criterion and test. The gate applies only on retainer levels. |
| 8 | Alert flow | Every alert goes through one alert router: one layout, one ID scheme, one open-alerts list, posted to Slack. |
| 9 | SOPs | SOPs live in Notion, written by Claude. Staff ask questions in Slack through one small shared helper that answers only from the SOPs. |
| 10 | Builds have screens | Every build is assumed to be an app staff click around in. No headless variant for now. |
| 11 | Hand-off document | /diagnose writes the fix brief (the PRD for the fix) and saves it as a GitHub issue, so any coding agent can carry it out. /fix is the Claude Code shortcut. |
| 12 | Slack to Claude Code | No Slack buttons. Each alert ends with one line to copy and an Open Claude Code link. Diagnosing and fixing happen in Claude Code, approval in GitHub. |
| 13 | Auto-diagnosis | The daily check runs read-only diagnosis automatically on the worst problems, up to a suite-wide daily limit, so the digest arrives with briefs attached. |
| 14 | Digest and recipients | One digest at 7am Melbourne for the whole suite. Alerts go to the one system owner and their backup, plus Transpera during the 30-day warranty. |
| 15 | Vendor watch | New item: watch each vendor's changelog, API notices, model retirements and security advisories through feeds, not page diffs. Framed as noticing and prompting key rotation, not protecting. |

**Still open**

- Hosting, database and sign-in: Vercel is likely. Supabase (database plus sign-in) is the lean over Neon plus a separate sign-in service.
- Second alert route for the cut-off: email by default, text messages for sensitive builds.
- Whether to add a monthly report later.
- Name for the brief command: keep /diagnose or rename to /brief.

## Built into the app

Every build starts from the starter app, which carries these components. Codes match tab 2 of the workbook. A1, A2, A4, A5, A6, A11 and A12 form one records module that is identical in every build.

| Code | Component | Principle | Floor (every build) | Dials | Scale up when / skip when | Client group |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Error and run records | The agent can only diagnose what the app wrote down. | Sentry in web app, jobs and workers, with step, user, version and masked input. A runs table logging every run's start, finish and result. | Expected runs per day per job. | Never skip. | Faults and fixes |
| A2 | Job register and check-ins | A job that never starts raises no error, so silence must be caught. | Job register file (schedule, deadline, maximum run time). Each job writes start and finish to the runs table. Zero records where some are expected is a failure. | Deadline and maximum run time per job. | Never skip. | Faults and fixes |
| A3 | Data checks and freshness | Never act confidently on bad or missing data without saying so. | Every source call checks the response is not empty and has the expected fields. A failure stops the step and logs an error. | Maximum age per source, set from how often it really changes. None for static sources. | Scale up: decisions on current figures (stock, bookings, money), several sources feeding one brain (source register), staff connecting their own accounts (reconnect button). Skip: no outside data. | Faults and fixes |
| A4 | AI call wrapper and cost log | One door for every AI call, so it can be capped, switched and costed. | One function for all AI calls. Model read from settings. Cost logged from OpenRouter's response. One OpenRouter key per build. | Model per step. | Never skip. | Costs and usage |
| A5 | Daily spend limit | The AI bill can never run away overnight. | Daily budget checked before every call. Slack warning at 80%. Stop at 100% with a plain message. A higher cap on the OpenRouter key itself. | Budget, warning %, reset time zone, test budget. | Scale up: per-user or per-step caps when one dominates. Never skip. | Costs and usage |
| A6 | Loop fail-safes | One bad run cannot eat the day's budget and lock everyone out. | Maximum steps, cost and time per run. Retry limit with growing waits. | Each limit at a few times a measured normal run. | Scale up for agent-like builds: tool-call limit, repeat detection, chain depth, circuit breaker. Skip extras for one-call builds. | Costs and usage |
| A7 | Settings screen | Tuning never needs code, and a bad change is undone in one click. | Prompts, models, limits and thresholds in a settings table. Every save recorded. One-click restore. Admin-only edits. | Which settings are exposed. | Scale up when the client tunes: drafts tried in test mode, tests run on save. Skip extras when there are one or two fixed prompts. | AI answer quality |
| A8 | Test mode | Run the real system with nothing real happening. | One switch. Saved fake responses per connected tool. Sample data, test login, separate test budget. | None. | Replay of logged inputs in almost every build, because /diagnose relies on it. Never skip. | Faults and fixes |
| A9 | Acceptance criteria and regression tests | A fault is a failed written criterion, and green tests are the approval signal. | Criteria file with IDs and numbers. At least one test per criterion. Runs on every pull request and weekly. AI answers judged by pass rate, checked by code. | Pass rates, sample sizes. | Never skip. Each plain-language SoW criterion gets a checkable twin. | Faults and fixes |
| A10 | Dashboard | Nobody works blind, and it is the one source of every figure. | Health panel (green, amber, red by code): running, errors, spend, backups, tests, protections, capacity, open alerts. Spend and run detail below. | Level of detail on people (default totals). | Scale up: usage by feature, capacity, quality scores. | Costs and usage |
| A11 | Feature events | Show which features go unused. | One event per user action. | None. | Skip only if usage is never wanted. | Costs and usage |
| A12 | AI run records | Bad answers can be traced and quality scored later. | Store input, tool calls, retrieved source text and output per AI run. | Retention and who can read. | Build even if quality checks stay off, because history cannot be added later. | AI answer quality |
| A13 | Report-a-problem form | One place to report, with details auto-filled. | Button on every page plus a Slack link. Auto-adds user, time, version, page, recent errors. Saved with a REQ ID and sent through the alert router. | None. | Never skip (all builds have screens). | Faults and fixes |
| A14 | Alert layout and open-alerts list | Every alert is one paste away from action, and none gets lost. | Four-line layout ending in the command. ID prefixes. Open-alerts list in the router's database. | Severity rules per build. | Never skip. Shared alert router across the suite. | Faults and fixes |
| A15 | SOP helper | Staff get how-do-I answers from the SOPs, in Slack. | One shared Slack helper reading SOPs from Notion, answering only from them, linking the SOP, logging unanswered questions. Cheap model through a wrapper key. | Model. | Shared across the suite, not per build. | Reporting and support |
| A16 | SOPs and screenshots | The know-how stays with the client. | One SOP per staff task in Notion, with screenshots from test mode. | None. | Scale up: screenshot scripts when screens change often. | Reporting and support |
| A17 | Emergency cut-off and watchdog | A breach is stopped at 3am without a person or AI. | Paused flag on every request. Cut-off button: pause app, sign everyone out, disable keys. Watchdog rule for spend or call rate many times normal. | Multiples and windows. | Scale up: leaked-key and sign-in rules for external users or sensitive data, text alerts. Keys no program can disable go in the runbook. | Security and updates |
| A18 | Access and roles | Users see only what their role allows. Staff text is data, never instructions. | Server-side role checks, sign-in log, user admin screen with deactivate. | Roles. | Scale up: strict data separation when one build holds several companies' or departments' data. | Security and updates |
| A19 | Secrets and key register | No secret in code, and every key can be rotated or killed. | Hosting secrets store. gitleaks scanning in GitHub Actions. Least permissions. Key and credential registers without values. | Expiry warning window. | Scale up: two valid keys at once when a build cannot pause for a swap. | Security and updates |
| A20 | Backups and restore | Anything that cannot be recreated can be restored, and that is proven. | Database backups on. Weekly copy outside the account. Daily freshness check. Restore script tested quarterly. No backup of the AI index: one rebuild command. | Retention. | Scale up: versioned file storage when files are stored. | Backups and recovery |
| A21 | Dependencies and updates | Stay one step behind on releases. | Lockfile with exact versions. pnpm with a minimum release age. Dependabot with a 30-day cooldown. Vulnerability alerts on. | Wait periods. | Never skip. The 7-day security wait comes from pnpm or the monthly check, because Dependabot cooldown skips security updates. | Security and updates |
| A22 | Repo rules | The safe way is the only way. | Only the operator merges to main. Tests run on every pull request. Vercel preview per branch and one-click rollback. Version tag per deploy sent to Sentry. | None. | Never skip. Pure set-up. | Faults and fixes |
| A23 | Runbook, changelog and registers | Someone else could pick it up tomorrow. | Runbook with fixed headings. Changelog from pull requests and settings history. Registers as repo files. A check fails if code changed and docs did not. | None. | Never skip. | Backups and recovery |
| A24 | Capacity warnings | No surprise plan-limit outage. | Limits register. Warn at 70% of a limit or 90 days away. Vendor usage alerts on. Includes the shared Sentry error allowance. | Warning levels. | Scale up: monthly trend check when data grows fast. | Backups and recovery |
| A25 | Wording rules | The app never promises more than the contract. | No secure, no response times, no prices. Checklist item on every pull request. | None. | Never skip. | Reporting and support |

## Outside services

The client pays for all of these in its own accounts. Before AI usage, running costs are roughly US$20 to $250 a month for the whole suite, plus about $10 to $25 per build for the database. Prices were checked on 14 Dec 2026 and change often.

| Service | Role in the design | Plan | Approx. cost (US$ a month) | Shared or per build |
| --- | --- | --- | --- | --- |
| [Sentry](https://www.bugsink.com/blog/does-sentry-free-plan-support-slack-alerts/) | Error capture and grouping. Read by /diagnose through its API. | Developer (free): 5,000 errors a month, 1 user, email-only alerts, 1 cron monitor | 0 (Team about 26 if upgraded) | One organisation per client, one project per build |
| [Vercel](https://vercel.com/docs/plans/hobby) | Hosting, preview per branch, one-click rollback, pause by API for the cut-off. | Pro (Hobby is non-commercial) | 20 per developer seat. Viewer seats free. | One team, one project per build |
| [Supabase](https://supabase.com/pricing) or [Neon](https://neon.com/pricing) | Database, and sign-in if Supabase. | Supabase Pro: daily backups kept 7 days, no inactivity pausing. Neon Launch: restore up to 7 days. Free plans are not fit for live systems. | Supabase from 25. Neon usage-based. | One project per build |
| [OpenRouter](https://openrouter.ai/docs/guides/overview/auth/management-api-keys.md) | Every AI call. Per-key daily limits and disabling keys by program. | Pay as you go on prepaid credit, auto top-up off | AI usage plus a 5.5% fee on credit purchases | One account, one key per build |
| GitHub | Repo rules, Actions for tests and scheduled checks, Dependabot, gitleaks. | Free organisation | 0 within the included Actions minutes | One organisation, one repo per build |
| Slack | Alerts channel, support channel, one Slack app. | Free: 90 days of history, 10 apps | 0 | Shared |
| Notion | SOP library read by the Slack helper. | Client's existing plan | Existing | Shared |
| Cloudflare Workers | Alert router, Sentry poller, watchdog. Runs outside the main hosting account. | Free | 0 | Shared |
| Claude | Scheduled task and Claude Code sessions for diagnosis and fixes. | Pro, then Max | 20 to 200 | Shared, owned by the system owner |
| Email or text messages | Second alert route for the cut-off. | Email default. Texts per message. | 0 or cents per text | Shared |

## The kit

The kit is a `/maintenance` folder copied into every build's repo. Plain scripts in GitHub Actions do the checking. Claude is woken through its scheduled task's API trigger only when a script finds something.

### Scheduled checks

| When | Plain-code check | Claude does, only if something is found | Client group |
| --- | --- | --- | --- |
| Every 5 to 10 min | Sentry poller: new or returning issues | Nothing. The script posts the alert. | Faults and fixes |
| Every minute | Watchdog: spend or call rate against normal | Nothing. Fires the cut-off and alerts by Slack and email. | Security and updates |
| Daily, 7am Melbourne | New errors, missed or failed jobs, spend and fail-safe stops, data-check failures, backup freshness, alerts without a brief | Groups shared causes, diagnoses the worst up to the suite-wide limit, writes briefs, posts one digest. On a clean day: no AI, no message. | Faults and fixes |
| Weekly | Regression tests, expiring keys and logins, vulnerability scan (including actively exploited list), vendor feeds (changelogs, API notices, model retirements, security advisories) | Research pack on any vendor change: what, when, which builds and tests. | Faults and fixes, Security and updates |
| Monthly | Updates due (respecting 7 and 30-day waits), capacity against limits | One update branch, tests run, failures dropped, pull request with QA checklist. Capacity note. | Security and updates |
| Quarterly | Access review lists, restore test, cut-off test in test mode, register check, cheaper-model estimate from real usage | Access checklist for the system owner. Restore and cut-off results. Model case tested against the criteria. | Security and updates, Backups and recovery, Costs and usage |

Off by default on build + agent: written reports, meeting prep, weekly quality scoring and the monthly improvement plan. The system owner can switch the last two on.

### Commands

| Command | What it does | Changes code? |
| --- | --- | --- |
| /diagnose \[ID\] | Fetches the record, reproduces in test mode, states the cause, labels it, writes the fix brief as a file and a GitHub issue. | No. Enforced by a read-only database login and no deploy access. |
| /fix \[BRIEF-ID\] | New branch, failing test first, fix, all tests, changelog and runbook, pull request with QA checklist and preview link. | On a branch only. Never merges. |
| /incident \[SEC-ID\] | Timeline after a cut-off, keys to replace, draft incident report. | No. Never switches the system back on. |
| /vendor-change \[ID\] | Research pack, then an update on a branch once approved. | On a branch after approval. |
| /model-switch \[ID\] | Draft settings with the new model, tests on both, side-by-side comparison. | Settings draft only. |
| /tune \[ID\] | One settings change as a draft, compared on test pass rates. | Settings draft only. |
| /sop \[REQ-ID\] | Writes or updates an SOP in Notion from the system owner's answer. | No. |

The commercial commands from the workbook (cost-review, model-request, scope, meeting-notes) are kept for retainer clients only.

One guardrail is stressed to the system owner: any change to a test or acceptance criterion is listed separately at the top of the pull request. If that section appears, they don't merge without asking.

### Folder layout

```
/maintenance
  RULES.md            standing rules, read by every session
  /procedures         diagnose, fix, incident, vendor-change, model-switch, tune, sop
  /templates          alert, fix brief, QA checklist, digest, research pack, incident report
  /checks             daily, weekly, monthly, quarterly scripts
  /registers          jobs, sources, keys, credentials, dependencies, limits, features
  maintenance.config  per-build settings
/briefs               saved fix briefs (also GitHub issues)
CLAUDE.md, AGENTS.md  point Claude Code and Codex at RULES.md
.claude/commands      thin /diagnose, /fix etc. that open the matching procedure
```

The procedures are plain English and tool-neutral, so Claude Code, Codex or a person can follow the same brief.

The config holds everything that varies per build:

- build name, repo, Sentry project and level
- severity rules
- whether the criteria check is a label or a gate
- daily diagnosis limit and digest time
- vendor feeds to watch
- approved models
- key-age and dormant-user periods
- contacts
- which optional checks are on

### The system owner's path

```
SLACK                      CLAUDE CODE                    GITHUB
Instant alert  ──────────▶ /diagnose ERR-1042  ─────────▶ Fix brief = issue #12
(copy /diagnose)           (read-only, finds cause)               │
                                                                  ▼
7am digest     ──────────▶ /fix BRIEF-12  ◀──────────────────────┘
(brief attached,           (branch, failing test first, fix)
 copy /fix)                        │
                                   └─────────────────────────▶ Pull request
                                                               (tests, preview, QA list)
                                                                       │
                           Re-run /fix with the failure  ◀── no ── Tests green?
                           (or ask for paid help)                      │ yes
                                                                       ▼
                                                               Owner merges, Vercel deploys
                                                               (one-click rollback)
```

An urgent alert starts at /diagnose. A digest line already has its brief, so it starts at /fix. Every alert and every Claude reply ends with exactly one thing to copy next.

## Template and suite

Each build is self-contained, and each client gets one control centre shared by all its builds. Any build can be handed over or switched off without touching the others.

### Three template packages

All three live in Transpera's own master repos, so reusable work stays apart from client content (operating rule 15).

1. **Starter app.** A GitHub template repo: the stack-agnostic contract plus a reference build of every component in the app table. Every new build starts from it. A new stack gets a new reference build written from the same contract.
2. **The kit.** The `/maintenance` folder, the same in every build. Each build records its kit version (for example v1.3). An update command pulls a newer kit into a pull request without touching config, registers or criteria, and the system owner approves it like any change.
3. **Shared services.** Alert router, Sentry poller, watchdog, Slack app with SOP helper, and the suite health page. Deployed once per client.

### What is shared and what is per build

| Piece | Scope | Notes |
| --- | --- | --- |
| App, database, tests, kit, scheduled check scripts | Per build | Checks run in the build's own GitHub Actions. |
| OpenRouter key with daily cap | Per build | Disabled by the watchdog in a cut-off. |
| Sentry project | Per build | Inside the client's one Sentry organisation. |
| Config, registers, acceptance criteria, SOP content | Written per build | The only parts edited per build. |
| Slack alerts channel and support channel | Shared | One system owner, so one channel. Every alert starts with the build name. |
| 7am digest | Shared | One message grouped by build. |
| Open-alerts list | Shared | In the alert router's database, one list per client. |
| Watchdog | Shared | Rules per build. |
| Suite health page | Shared | One row per build with green, amber and red lights. |
| Claude scheduled task | Shared | One task with all build repos attached. Checks tell it which build to look at. |
| Slack helper and Notion SOPs | Shared | One Slack app keeps the suite under the 10-app limit. |

### Spend and shared allowances

- **Per build:** the in-app daily budget and the cap on the build's OpenRouter key.
- **Whole suite:** OpenRouter runs on prepaid credit with auto top-up off, so the balance is the hard ceiling.
- **Claude usage:** all builds share one subscription, so the daily auto-diagnosis limit is suite-wide (start at 5 to 10 a day, worst problems first).
- **Sentry:** the 5,000-error monthly allowance is shared across builds, so the capacity check watches it at suite level.

### New build checklist

1. Create the repo from the starter app.
2. Fill in the config and registers.
3. Write the acceptance criteria and their tests.
4. Register the build with the shared services (router, watchdog, health page, Sentry project, OpenRouter key).
5. Run the acceptance drill: fire every alert on purpose and confirm each arrives with a working command.

## Assumptions to prove

Items 1, 3, 4 and 5 should be proven in a 1 to 2 day trial on a throwaway build before the first real build. Item 8 is done with the client's actual system owner before handover.

| # | Assumption | How to prove it | If it fails |
| --- | --- | --- | --- |
| 1 | A Claude scheduled task in the client's account can clone the repos, read Sentry and the database read-only, post to Slack, and be woken by GitHub Actions through its API trigger. The feature is in research preview ([docs](https://code.claude.com/docs/en/routines)). | One test task on a throwaway build, fired from a GitHub Action. | Run the AI step inside GitHub Actions with Claude Code there, billed through an API key instead of the subscription. |
| 2 | A diagnosis uses an acceptable share of the Claude plan. | Run 5 to 10 real diagnoses and measure usage. | Lower the suite-wide daily limit, or move to Max sooner. |
| 3 | Sentry's free-plan API returns new issues with stack traces. | Poll a test project after forcing errors. | Parse Sentry's alert emails instead, or upgrade to Team. |
| 4 | Every key can be disabled by program. OpenRouter is confirmed. Still to check: Supabase or Neon, Vercel, Google sign-in, Slack and each client system the build connects to. | Disable and re-enable each key from a script. | List manual steps for that key in the runbook. |
| 5 | The watchdog on Cloudflare can read OpenRouter spend, pause the Vercel project and sign everyone out. | Break the spend rule in test mode. | Host the watchdog elsewhere outside the main account. |
| 6 | The test runner can repeat each AI test case and report a pass rate such as 9 of 10. | Run one AI criterion ten times. | Wrap the runner in a small repeat script. |
| 7 | Supabase Pro's daily backup and the weekly outside copy restore into a test copy with tests passing. | Run the restore script once. | Fix the script before go-live. Never go live without a proven restore. |
| 8 | A non-developer can go from alert to diagnose, fix, QA, merge and rollback using only the alerts and checklists. | Walk the client's system owner through a planted fault. | Simplify the step they got stuck on and repeat. |

## Category index

Every maintenance item from the workbook, plus the new vendor security watch, by client-facing group and by where it lives. Item numbers match the workbook's Current tab. Where it lives: App = built into the app, Service = switched on in an outside service, Check = scheduled plain-code check, Command = agent command, Shared = shared service.

| # | Item | Client group | Where it lives | On build + agent |
| --- | --- | --- | --- | --- |
| 1 | Error capture | Faults and fixes | App (A1), Service (Sentry), Shared (poller) | Included |
| 2 | Run check | Faults and fixes | App (A2), Check (daily) | Included |
| 5 | Daily log review | Faults and fixes | Check (daily), Command (/diagnose) | Included |
| 6 | Weekly regression test | Faults and fixes | App (A9), Check (weekly) | Included |
| 8 | Knowledge freshness check | Faults and fixes | App (A3), Check (daily) | Included, sized per build |
| 9 | Fault diagnosis and fix | Faults and fixes | Command (/diagnose, /fix), App (A22) | Included |
| 21 | Support channel | Faults and fixes | App (A13), Shared (router, Slack) | Included |
| 7 | Connection and vendor notice check | Security and updates | Check (weekly) | Included |
| new | Vendor security watch | Security and updates | Check (weekly) | Included |
| 11 | Vendor API changes | Security and updates | Command (/vendor-change) | Included |
| 12 | Model retirements | Security and updates | Check (weekly), Command (/model-switch) | Included |
| 13 | Security and dependency patches | Security and updates | App (A21), Service (Dependabot), Check (monthly) | Included |
| 15 | Access review and key rotation | Security and updates | App (A18, A19), Check (quarterly) | Included, done by the system owner |
| 47 | Security incident handling | Security and updates | App (A17), Shared (watchdog), Command (/incident) | Included |
| 49 | Vulnerability scan | Security and updates | Check (weekly) | Included |
| 16 | Backups and restore tests | Backups and recovery | App (A20), Service (database), Check (daily, quarterly) | Included |
| 17 | Capacity check | Backups and recovery | App (A24), Check (monthly) | Included |
| 19 | Runbook and changelog upkeep | Backups and recovery | App (A23), Command (every fix) | Included |
| 4 | Spend guard | Costs and usage | App (A4, A5, A6), Service (OpenRouter caps) | Included |
| 27 | Spend analysis | Costs and usage | App (A10 dashboard) | Dashboard only |
| 29 | Usage report | Costs and usage | App (A10, A11) | Dashboard only |
| 39 | New model watch | Costs and usage | Check (quarterly), Command (/model-switch) | Included |
| 25 | AI output quality check | AI answer quality | App (A12), Check (weekly) | Optional, off by default |
| 32 | Prompt tuning | AI answer quality | App (A7), Command (/tune) | Included, by the client |
| 51 | Monthly improvement cycle | AI answer quality | Check (monthly), Command (/improve) | Optional, off by default |
| 20 | Health report | Reporting and support | App (A10 dashboard) | Dashboard only |
| 23 | Champion support | Reporting and support | Shared (Slack SOP helper), Notion | Included |
| 24 | Staff training | Reporting and support | App (A16), build deliverable | One session at build |
| 22 | Review meeting | Extra | None | Paid help |
| 37 | Deep cost reduction | Extra | None | Quoted |
| 40 | Model upgrades by choice | Extra | Command (/model-switch) | Quoted |
| 41 | New capabilities | Extra | None | Quoted |
