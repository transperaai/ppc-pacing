# Runbook: Aperitif PPC Pacing Tool

Kept beside the code and updated by every change that makes a section wrong. A pull request check fails if code changes and neither this file nor the changelog does (unless marked "no docs change" with a reason).

## 1. Set-up
- Repo: transperaai/ppc-pacing (moving to Aperitif's org later) · Hosting: Vercel Pro, Sydney (preview per branch) · Database: Supabase Pro, Sydney · Sign-in: Supabase Auth with Google
- Where secrets live: Vercel project environment variables (see `.env.example` for the names). Never in code; gitleaks scans every pull request.
- Database changes: SQL files in `supabase/migrations/`, applied in order with `supabase db push`.
- Seeded test clients: `supabase/seed/test-clients.sql` adds the 8 clients from the seed reference (flagged `is_test`), safe to run more than once. Ticket #3 (test mode) takes it over.
- Settings (F-22): normal values and size-band values on Settings; client and channel exceptions there too until client pages arrive. Most specific wins: client + channel, client, size band, normal value, built-in default. Every save and restore is one database call (`save_setting`) that writes the value and its change-log row together; the change log is append-only. "Who can sign in without an invite" is now a setting; until an Admin saves it, `ALLOWED_SIGN_IN_DOMAINS` applies.
- Runs (A2): every job goes through `recordRun`, which writes start, finish, result and record count to `runs`. A job that loads 0 records where some are expected is marked failed and sent to Sentry with step, user, version and masked input. System health lists the last 50 runs.
- Sign-in rules: Google only. People on `ALLOWED_SIGN_IN_DOMAINS` (default aperitif.agency) get in as Viewer on first sign-in; anyone else must be invited on the Team screen first. Emails in `BOOTSTRAP_ADMIN_EMAILS` become Admin on first sign-in (used once, to create the first Admin).
- Google sign-in set-up: Google Cloud console → OAuth client (Web), authorised redirect URI `https://<supabase-project>.supabase.co/auth/v1/callback`; paste the client ID and secret into Supabase → Authentication → Providers → Google; add the Vercel production and preview URLs (`https://*-transpera-ai.vercel.app/auth/callback`) to Supabase → Authentication → URL configuration → Redirect URLs.
- Temporary Google client (to swap before go-live): the OAuth client lives in Transpera's own Google Cloud project for now, because we have no access to Aperitif's. Its consent screen is "External"; publish it ("In production") or only listed test users can sign in. Basic scopes (email, profile) need no Google review. Swap: create a Web OAuth client in Aperitif's Google Cloud (consent screen "Internal"), paste its ID and secret into Supabase → Authentication → Providers → Google, test a sign-in, then delete the old client. No code change and no one loses access, because users are matched by email.
- Deactivating someone (Team screen): bans their Supabase auth user so their session can't refresh, and every open page checks in every 30 seconds, so they are signed out within a minute.
- How to run locally: `pnpm install`, copy `.env.example` to `.env.local` and fill it, `pnpm dev`. Tests: `pnpm test`. Test mode arrives in ticket #3.
- Dependency updates: pnpm refuses releases under 30 days old (`pnpm-workspace.yaml`). A security fix under 30 days old is taken in the monthly round once it is 7 days old, by adding it to `minimumReleaseAgeExclude` for that release only.

## 2. Scheduled jobs
See `maintenance/registers/jobs.md`. To pause a job: <steps>. To run one in test mode: <steps>. Every run, with its result and record count, is listed on System health. To see a failed empty load without touching real data: System health → "Run test load (empty response)".

- HubSpot 15-minute check (ticket #4): Vercel calls `/api/cron/hubspot-check` every 15 minutes (`vercel.json`, production only) with the `CRON_SECRET` bearer token. It reads every Performance Pipeline deal and its company and brings the app in line, logging each difference on Change log as "From HubSpot (15-minute check)". Until HubSpot is connected it does nothing. On a preview, or to run it now, an Admin clicks "Run the 15-minute check now" on System health → Test HubSpot. In test mode it reads the fake HubSpot portal.

## 3. Connections
See `maintenance/registers/sources.md` and `maintenance/registers/dependencies.md`. To reconnect a source: <steps>.

### Connect HubSpot (ticket #4)
The HubSpot app (`hubspot/` in this repo) is a private app with a static token. It is **owned by the HubSpot account it is uploaded to**, and that account installs it with one click. So the app lives in Aperitif's own HubSpot from day one, and there is nothing to transfer at handover. Before then it runs in our free test account (PPC Pacing Test Account, 444017610), which copies Aperitif's structure (`docs/reference/hubspot-mapping.md`).

The field names already match Aperitif's HubSpot (`src/lib/hubspot/fields.ts`). There is no PPC Status field: the deal stage is the status (Closed won = active).

**A. Test account (now).** Austin, about 15 minutes, on a computer with Node 20 or later.
1. `npm install -g @hubspot/cli`, then `hs account auth`. Sign in and choose **PPC Pacing Test Account** (444017610). It makes a personal access key; accept the defaults.
2. `cd hubspot` in this repo, then `hs project upload`. Say yes to creating the project.
3. In the test account: Development → Projects → aperitif-ppc-pacing → the app → Distribution → **Install now**, then Connect app.
4. Copy the **access token** (Distribution tab → Show) and the **client secret** (Auth tab).
5. Vercel → ppc-pacing → Settings → Environment Variables, Preview only: `HUBSPOT_ACCESS_TOKEN`, `HUBSPOT_CLIENT_SECRET`, `HUBSPOT_PERFORMANCE_PIPELINE_ID` = `2459946457`. Redeploy the preview. (The webhook goes to production's URL, so on previews the 15-minute check does the work.)

**B. Aperitif's HubSpot (go-live).** Joe is Super Admin, so only he can give the access in step 1 and approve the install in step 4.
1. **Joe:** Settings → Users & Teams → Austin → Edit permissions → Account tab → switch on **Developer tools** (it covers Projects and Personal access keys). If that toggle isn't there, Joe does steps 2 and 3 himself.
2. **Austin:** `hs account auth`, sign in, choose **Aperitif Digital Marketing Agency** (20228153).
3. **Austin:** `cd hubspot`, then `hs project upload`. The app now belongs to Aperitif's account.
4. **Joe:** Development → Projects → aperitif-ppc-pacing → the app → Distribution → **Install now**. Check the scopes (read companies, deals and owners; write companies and deals), then click **Connect app**.
5. **Joe or Austin:** copy the access token (Distribution → Show) and the client secret (Auth tab). Put them in Vercel for Production and Preview as `HUBSPOT_ACCESS_TOKEN` and `HUBSPOT_CLIENT_SECRET`, and set `HUBSPOT_PERFORMANCE_PIPELINE_ID` = `62725408`. Redeploy production.
6. **Check the webhook.** In the app's Webhooks tab the target is `https://ppc-pacing.vercel.app/api/hubspot/webhook` and the subscriptions are on. Production must not be behind Vercel's login (Settings → Deployment Protection covers previews only), because HubSpot can't sign in.
7. **Try it with test mode off.** On System health → Test HubSpot, click "Run the 15-minute check now". Clients should fill with every company that has a Closed won or Paused deal in the Performance Pipeline; lost, cancelled and not-yet-won deals are left out. Then move a deal from Closed won to Paused in HubSpot. Within a minute the client's page should show it, and Change log should say "From HubSpot (webhook)".
8. Rotate the token every 6 months (Distribution → Rotate) and record it in `maintenance/registers/keys.md`. At handover (section 10, step 6), Austin's developer access in Aperitif's HubSpot can be removed; the app stays.

If a webhook is refused (Runs shows nothing, HubSpot's webhook log shows 401), the client secret in Vercel doesn't match the app's. The 15-minute check keeps the app right meanwhile.

## 4. Restore steps
Backups (A20, ticket #23): Supabase Pro takes a daily backup, kept 7 days. Every Sunday the Backups workflow in GitHub Actions copies every table outside Vercel and Supabase (a workflow artifact, kept 90 days), restores that copy into a test schema and checks every table's row count. A daily run checks the Supabase backup is under 30 hours old and the weekly copy under 8 days. Results show on System health → Checks → Backups. The workflow needs the repository secret `SUPABASE_ACCESS_TOKEN` (Supabase → Account → Access tokens); until it is set, its steps skip and the Backups light stays amber ("Not reported").

To restore after data loss:
1. Pick the backup: Supabase → Database → Backups (daily, last 7 days), or the newest "ppc-pacing-backup-…" artifact on the Backups workflow in GitHub Actions (weekly, last 90 days).
2. Prove it first in a test environment: `SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=trlerrzghbznesqnhthf node scripts/maintenance/restore.mjs --file <artifact>.json.gz --schema restore_test --keep`. It restores every table into the `restore_test` schema and compares each table's row count with the count recorded at backup time (exit code 1 if any differ). Look at the rows there.
3. Restore for real: a daily backup from Supabase → Database → Backups → Restore (the whole database goes back to that day). From a weekly copy: cut off the app first (section 5), then copy the rows you need from `restore_test` into `public` table by table (`insert into public.<t> select * from restore_test.<t> on conflict do nothing`), then drop `restore_test`.
4. No AI index to rebuild (the app keeps none).
5. Run the regression set (`pnpm test`) and check System health is green.
Retention: Supabase 7 days; weekly copies 90 days. Outside copy location: GitHub Actions artifacts on transperaai/ppc-pacing (moves with the repo at handover).

## 5. The cut-off
- What it does (F-28, A17, AC-13; ticket #23): disables the keys a program can (the OpenRouter key, through OpenRouter's management API), tells the alerts channel through the alert router (a Critical CUT- alert), sets the paused flag, and signs everyone out (ends every Supabase session; sign-ins from before the cut-off no longer count). `src/proxy.ts` checks the flag on every request: pages go to `/paused`, every API call, schedule and webhook gets 503. Hosting stays up so the paused page and the switch-back-on button work; pause the Vercel project by hand only if the app itself is the threat.
- How a person triggers it: an Admin opens System health → Protections → Cut off system, types CUT OFF and presses Cut off now. In test mode it is a drill (17 Dec 2026), because previews and production share one database: nothing is paused and nobody is signed out. The keys are answered by fake responses, the test channel gets a "Drill:" CUT- alert, a `cutoff_drill` health check records it, and only the person who pressed it sees the paused page (`/paused?drill=1`). Only a cut-off in live mode pauses the app.
- How to switch the system back on (only the approver, `CUTOFF_APPROVER_EMAILS` in Vercel, default joe@aperitif.agency, from `maintenance.config.yaml`): do the manual key steps in section 6 if a key may have leaked, sign in, and press Switch back on on the paused page. The OpenRouter key is enabled again by the app; everyone signs in again.
- The watchdog (ticket #25) runs every minute in Aperitif's shared services on Cloudflare, outside Vercel. When AI spend (read from the OpenRouter key) or AI calls (reported by the app) run 10 times normal over 15 minutes, it disables the OpenRouter key itself, then calls `POST /api/system/watchdog-cut-off` (signed with the router secret), which pauses the app and signs everyone out like the button, without a second Slack post. Its own Critical SEC- alert goes to the alerts channel, with what it did as a reply under it. It never switches anything back on; the approver does, as above. It doesn't pause the Vercel project (same reason as above). Until the AI features (#20) the app has no OpenRouter key and reports no AI calls, so the live watchdog has nothing to read and stays silent.
- Watchdog drill (quarterly cut-off test, and QA): in test mode, System health → Test mode → Watchdog: AI spike drill → Start an AI spike. Within a minute the watchdog runs its cut-off as a drill: the app records that the drill reached it (System health check `watchdog_drill`) but pauses nothing and signs nobody out, because previews and production share the database. The SEC alert goes to the test channel saying what would have happened.

## 6. Keys that need manual steps
Keys a program cannot disable (from `maintenance/registers/keys.md`), with the manual steps for each. The paused page lists the same steps.
| Key | Vendor | Manual steps to disable | Manual steps to replace |
| --- | --- | --- | --- |
| Windsor.ai API key | Windsor.ai | No API to disable it: Windsor.ai → Settings → API key → regenerate (the old key stops working) | Put the new key in Vercel `WINDSOR_API_KEY`, redeploy |
| HubSpot app token | HubSpot | No API to revoke a private app token: HubSpot → Settings → Integrations → Private apps → PPC Pacing → Rotate token | Put the new token in Vercel `HUBSPOT_ACCESS_TOKEN`, redeploy |
| Slack bot token | Slack | api.slack.com → Your apps → PPC Pacing → OAuth & Permissions → Revoke (or uninstall) | Reinstall the app, put the new token in Vercel `SLACK_BOT_TOKEN` |
| Alert router secret | Cloudflare | Only if leaked: set a new `BUILD_SECRET_PPC_PACING` in Cloudflare | Same value as `ALERT_ROUTER_SECRET` in Vercel |
| Supabase service key | Supabase | Supabase → Project settings → API → Roll the service role key | Put the new key in Vercel `SUPABASE_SERVICE_ROLE_KEY`, redeploy |

## 7. Known issues
| Issue | Workaround | Brief or issue link |
| --- | --- | --- |

## 8. Where each register lives
All in `maintenance/registers/`: jobs, sources, keys, credentials, dependencies, limits, features. Acceptance criteria: `maintenance/acceptance-criteria.md`.

## 9. Rollback
In Vercel → the project → Deployments, open the previous production deployment and choose Promote (Instant Rollback). Then raise an alert so the cause is diagnosed.

## 10. Handover to Aperitif's accounts
Built on Transpera's accounts for now. At handover, move each piece in this order, then test a sign-in end to end on production. Nobody loses access, because app users are matched by email.

Current set-up: Supabase project `ppc-pacing` (ref `trlerrzghbznesqnhthf`, Sydney) in the Transpera AI org · Vercel project `ppc-pacing` in Transpera's team · Sentry project `ppc-pacing` in the `transpera` org · Google OAuth client in Transpera's Google Cloud (External consent screen).

1. **Google sign-in.** In Aperitif's Google Cloud, set the consent screen to "Internal" and create a Web OAuth client with the redirect URI `https://trlerrzghbznesqnhthf.supabase.co/auth/v1/callback` (unchanged by the Supabase transfer, since the project ref stays). Paste its ID and secret into Supabase → Authentication → Providers → Google, test a sign-in, then delete Transpera's client.
2. **Supabase.** Supabase → Project settings → General → Transfer project, to Aperitif's org (the person transferring must be Owner of both orgs; check Aperitif's org is on Pro first). The URL, keys, data and auth users carry over, so no env var changes. Then remove Transpera's members from Aperitif's org if they no longer need access.
3. **Repository.** Transfer transperaai/ppc-pacing to Aperitif's GitHub org, then reconnect the Git repository in Vercel → Project → Settings → Git.
4. **Vercel.** Vercel → Project → Settings → General → Transfer, to Aperitif's team (Pro). Afterwards check: every variable in `.env.example` is still set for production and preview; domains are attached and verified; preview URLs follow the new team's pattern, so update `https://*-<team>.vercel.app/auth/callback` in Supabase → Authentication → URL configuration and the Site URL.
5. **Sentry.** Create a Next.js project in Aperitif's Sentry org (history in Transpera's project stays behind). In Vercel, replace `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` with the new project's values, redeploy, and check a test error arrives. Then delete Transpera's project.
6. **Rotate every key.** Supabase: roll the service role key (and JWT secret if anon is rolled), update `SUPABASE_SERVICE_ROLE_KEY` in Vercel. Revoke the Transpera Sentry auth token. Re-issue any Slack, Windsor, HubSpot and OpenRouter keys under Aperitif's accounts. Record each in `maintenance/registers/keys.md` and `credentials.md`.
7. Redeploy production, sign in as the first Admin, and check the sign-in log shows it.
8. **Deferred QA from ticket #1:** sign in with a real aperitif.agency Google account that has not been invited. It should land on the Pacing board as a Viewer without an invite, and the sign-in log should show it. This couldn't be tried before handover because no aperitif.agency account was available; automated tests cover it until then.
