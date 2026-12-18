# Shared services: deployed once per client, used by every build

Not copied into build repos. Built once (alongside the first build), deployed in the client's own Cloudflare account, outside the main hosting account. Each new build is registered with them.

| Service | Runs | Does | Needs |
| --- | --- | --- | --- |
| Alert router | On request | Takes alerts from the app, scheduled checks, Sentry poller and watchdog. Formats them in the four-line layout (`kit/maintenance/templates/alert.md`), assigns the reference ID, adds them to the open-alerts list, dedupes repeats, posts to Slack. Sends the one 7am digest for the whole suite. Closes alerts when the linked issue closes. | Slack app token, small database for the open-alerts list |
| Sentry poller | Every 5 to 10 min | Asks Sentry's API for new or returning issues per project. Posts each to the router. | Sentry API token (read-only) |
| Watchdog | Every minute | Plain-code rules per build: spend or call rate many times normal (OpenRouter usage), plus leaked-key and sign-in rules where switched on. Fires the cut-off: paused flag, pause hosting, sign everyone out, disable the build's OpenRouter key. Alerts by Slack and email (or text). Never switches anything back on. | OpenRouter management key, hosting API token (pause only), sign-in admin token (sign-out only) |
| Slack app + SOP helper | On mention | One Slack app for the whole suite. Answers staff "how do I" questions only from the Notion SOPs, links the SOP used, logs unanswered questions as REQ alerts. Runs through a wrapper with its own OpenRouter key and daily cap, on a cheap model. | Slack app, Notion API token (read-only), OpenRouter key |
| Suite health page (not built for Aperitif: each build has its own System health screen) | On view | One row per build: running, errors, spend, backups, tests, protections, capacity, open alerts, each green, amber or red by code. | Read access to each build's records |

## Connecting a new build to the shared services

Follow this in order. PPC Pacing (the first Aperitif build) is the worked example at every step: its own settings are shown as "PPC Pacing:". A new session should finish with a test alert landing in Slack, and needs nothing from Austin except the secrets in step 10. **Never copy or rebuild the services into the build's repo; only register with them.**

### 1. The shared repo, and why it's on Cloudflare
The services live in `transperaai/aperitif-shared-services` (it moves to Aperitif's GitHub org at handover; Aperitif's system owner owns it). One Cloudflare Worker, `aperitif-alert-router`, with a small D1 database `aperitif-alerts`, holds all of them: the alert router, the Sentry poller, the watchdog and the SOP helper for the one Slack app. Its address is `https://aperitif-alert-router.<account>.workers.dev` (PPC Pacing's pilot: `https://aperitif-alert-router.austin-5cc.workers.dev`, in Austin's Cloudflare account until handover).

Why Cloudflare: the services run in their own account, apart from Vercel and Supabase, so when a build's app or database is down, alerts still reach Slack and the watchdog still notices and can pull the plug. If they ran inside the app, the thing that's broken would also be the thing meant to tell you it's broken. That is why every build plugs into them instead of carrying its own copy.

There is no shared suite health page for Aperitif (agreed scope): each build has its own System health screen, which shows whether its router connection is set up.

### 2. Cloudflare access (once per client, and whenever a session needs to deploy)
Make the token the deploy uses:
1. In Cloudflare go to My Profile → API Tokens → Create Token, and start from the **Edit Cloudflare Workers** template.
2. Add the permission **Account → D1 → Edit** (the open-alerts list lives in D1).
3. In the template's Zone resources, set the policy to **All zones**, or remove the Zone line. Leaving it blank makes the token fail.
4. Copy the token **in full** the moment it's shown. A partial copy gives "Invalid API Token", which looks like a permissions problem when it isn't.
5. Store it as `CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID` (on the account's Workers overview page), in the Claude environment's secrets (where build sessions deploy from). The shared repo has no deploy workflow yet; if one is added, the same two go in its GitHub Actions secrets. Never paste either into a chat or commit it.
6. Check it: `pnpm wrangler whoami` in the shared repo names the account, and `pnpm deploy` works first time.

### 3. Before you start
The new build needs: its Sentry project; its alerts channel and test channel in Slack; its records and settings tables with the paused flag and test mode; its AI wrapper with its own OpenRouter key; and a signed cut-off endpoint (step 7). PPC Pacing: Sentry project `ppc-pacing`, channels `#ppc-pacing` and `#ppc-pacing-test`, settings table `settings` (`system.testMode`), cut-off `POST /api/system/watchdog-cut-off`.

### 4. Give the build an ID and name
A short lowercase build ID (used in the `x-aperitif-build` header and the secret's name) and the name every Slack message starts with. Set them in the `BUILDS` entry in the shared repo's `wrangler.toml`, and in the build's `maintenance/maintenance.config.yaml` under `shared_services`. PPC Pacing: `ppc-pacing`, "PPC Pacing" (also in `src/lib/alert-router.ts`).

### 5. Register with the alert router
1. Add the build to `BUILDS` in `wrangler.toml`: `name`, `channel`, `testChannel`, `dedupeMinutes` (repeats inside this window are counted, not posted again), `timeZone`, and `githubRepo` (lets the build's GitHub Actions call the router with GitHub's own sign-in token, so no router secret is kept in GitHub).
2. Make a long random secret. Set it in Cloudflare as `BUILD_SECRET_<ID>` (PPC Pacing: `BUILD_SECRET_PPC_PACING`) and in the build's hosting as its router secret (PPC Pacing: `ALERT_ROUTER_SECRET` in Vercel, with `ALERT_ROUTER_URL`).
3. Send alerts from the build with `POST /v1/alerts`, close them with `POST /v1/alerts/close`, and plain messages (summaries, thread replies) with `POST /v1/messages`. Each call is signed: headers `x-aperitif-build`, `x-aperitif-timestamp` (Unix seconds, refused if over 5 minutes off) and `x-aperitif-signature` (`v1=` + hex HMAC-SHA256 of `<timestamp>.<METHOD>.<path and query>.<body>` with the build secret). The alert's fields: `title`, `severity` (critical, high, medium, low), `ref` (the build's own, such as `PA-123`) or `prefix` (a kit prefix such as `ERR`), `link`, `command`, `mentions`, `test`, `source` (app, scheduled-check, sentry, watchdog, report, test), optional `dedupeKey` and `layout`. The full API is in the shared repo's README. PPC Pacing's code: `src/lib/alert-router.ts`, `src/server/connectors.ts`, `src/server/outbound/http.ts`, and `scripts/maintenance/router.mjs` for GitHub Actions.
4. In test mode the build sends with `test: true` and the router posts to the test channel. (PPC Pacing goes further: in test mode nothing leaves the app, which answers for the router itself.)
5. What comes through the router: the app's own alerts, its scheduled checks, the Sentry poller's `ERR` alerts, the watchdog's `SEC` alerts and the SOP helper's `REQ` alerts. There is no 7am digest in the router yet; PPC Pacing sends its own 9:00 summary through `/v1/messages`.

### 6. Register with the Sentry poller
Add a `sentry` block to the build's `BUILDS` entry: `org`, `project`, `api` (the region, such as `https://us.sentry.io`), `liveEnvironments` (posted to the alerts channel) and `testEnvironments` (posted to the test channel). The read-only Sentry token (`SENTRY_AUTH_TOKEN`, Issue & Event: Read) is shared and lives only in Cloudflare; it isn't copied into the build for the poller. The poller runs every 5 minutes and never posts the older backlog. PPC Pacing: org `transpera`, project `ppc-pacing`, live `production`, test `preview` and `development`.

### 7. Register with the watchdog
Add a `watchdog` block: `openRouterKeyHash` (the build's OpenRouter key, so it can read the spend and disable the key), `spendMultiple` and `callMultiple` (10 times normal), `windowMinutes` (15), `normalSpendPerHour` and `normalCallsPerHour` (the floor for "normal"), `cutOffUrl` and `testCutOffUrl` (the build's signed cut-off endpoint on production and on a preview), and `mentions` (who is tagged). Optional: `vercelProjectId` with the `VERCEL_TOKEN` secret to pause the hosting too (off for PPC Pacing, whose paused page has to stay up). A build can report its AI calls with `POST /v1/usage { calls }`.

In a cut-off the watchdog disables the build's OpenRouter key, calls the build's cut-off address (the app pauses and signs everyone out), and posts a Critical `SEC-n` alert. **It never switches anything back on**: only the build's named approver does that, in the app. PPC Pacing: cut-off `https://ppc-pacing.vercel.app/api/system/watchdog-cut-off`, tags Joe Romeo; `openRouterKeyHash` is still empty, so the spend rule starts once the key hash is set.

### 8. Slack
Use the one Slack app for the suite; don't create a new one. It is called **Polly Pacing** for the pilot (`slack/manifest.yaml` in the shared repo). Invite it to the build's alerts and test channels. Add the build's slash commands to the manifest if it has any (PPC Pacing: `/pacing`, `/performance`), then paste the manifest into the app's Manifest page and reinstall. Point the SOP helper at the build's Notion SOPs: the `SOP_HELPER` block in `wrangler.toml` (`notionPageId`, `build`, `model`, `dailyCapUsd`, `testChannelIds`, `ownerName`), and share that Notion page with the read-only Notion integration. PPC Pacing: the "PPC Pacing SOPs" page, US$0.50 a day; staff ask "@Polly Pacing how do I…".

### 9. Health
There is no suite health page (step 1). The build's own System health screen shows the router connection (connected, or "not connected" until `ALERT_ROUTER_URL` is set) and its watchdog drill. Anyone can check the router itself at `GET /health` (no secrets, no signature), which lists the registered builds; the signed `GET /v1/watchdog` gives the build's latest watchdog and Sentry poll.

### 10. Env vars and secrets, and where each lives
Names only, never values. Secrets are created and pasted in by Austin or Aperitif's admin, straight into the setting, never sent in a chat or committed to either repo.

| Name | Where it's set | What it is, who makes it | Rotate by |
| --- | --- | --- | --- |
| `ALERT_ROUTER_URL` | The build's hosting (Vercel, each environment) | The router's address | Only if the Worker moves |
| `ALERT_ROUTER_SECRET` | The build's hosting | The build's router secret; same value as `BUILD_SECRET_<ID>` | Make a new one, set both places, redeploy the build |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | The build's hosting | From the build's Sentry project | New key in Sentry |
| `OPENROUTER_API_KEY` | The build's hosting | The build's own OpenRouter key, with a daily cap | New key in OpenRouter; update `openRouterKeyHash` |
| `CRON_SECRET` | The build's hosting | Protects its scheduled jobs | Replace and redeploy |
| `BUILD_SECRET_<ID>` | Cloudflare Worker (`wrangler secret put`) | One per build, so the router knows who's calling | As `ALERT_ROUTER_SECRET` |
| `SLACK_BOT_TOKEN` | Cloudflare Worker | The Slack app's Bot User OAuth Token | Reinstall the app, put the new token |
| `SLACK_SIGNING_SECRET` | Cloudflare Worker (and the build's hosting if it has slash commands) | The Slack app's signing secret | Regenerate in the app's Basic Information |
| `SENTRY_AUTH_TOKEN` | Cloudflare Worker | Read-only Sentry token for the poller | New token in Sentry |
| `OPENROUTER_MANAGEMENT_KEY` | Cloudflare Worker | Lets the watchdog read usage and disable a build's key | New management key |
| `VERCEL_TOKEN` | Cloudflare Worker (optional) | Hosting pause in a cut-off | New token in Vercel |
| `VERCEL_BYPASS_<ID>` | Cloudflare Worker (optional) | Lets the watchdog drill reach a protected preview | New bypass secret in Vercel |
| `NOTION_TOKEN` | Cloudflare Worker | SOP helper: read-only Notion integration | New integration secret |
| `SOP_HELPER_OPENROUTER_KEY` | Cloudflare Worker | SOP helper's own OpenRouter key with a daily limit | New key in OpenRouter |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Claude environment secrets (and GitHub Actions if a deploy workflow is added) | For deploying the Worker (step 2) | New token in Cloudflare |

The build may also keep its own copies of some of these for its own features (PPC Pacing keeps `SLACK_BOT_TOKEN`, `SENTRY_AUTH_TOKEN` and `OPENROUTER_MANAGEMENT_KEY` in Vercel for its System health checks); the shared services never read the build's copies.

### 11. OpenRouter key and Claude task
Create the build's own OpenRouter key with a daily cap, and put its hash in the watchdog block. Attach the build's repo to Aperitif's Claude scheduled task, and give the build the task's fire address and token (PPC Pacing: `CLAUDE_TASK_FIRE_URL`, `CLAUDE_TASK_TOKEN`).

### 12. Prove it
Run `pnpm db:migrate` (if `migrations/` has a new file) and `pnpm deploy` in the shared repo, then `GET /health` lists the new build. Then run the build's acceptance drill (PPC Pacing: `docs/ACCEPTANCE-DRILL.md`) in test mode: fire one of every alert type and check each arrives once in the test channel with the build's name, a reference ID and a working command; send the same alert twice and see it counted, not posted again; start a watchdog drill (`POST /v1/watchdog/simulate`) and check only the new build gets "Drill: … would now be paused".

### 13. Record it
Add the build to the "Registered builds" table in the shared repo's README, and note it in the build's runbook (`docs/RUNBOOK.md`, set-up and handover).
