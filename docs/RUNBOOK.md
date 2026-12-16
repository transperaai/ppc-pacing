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
1. <Create a test environment>
2. <Restore the latest database backup from ...>
3. <Restore files from ...>
4. <Rebuild the search index: one command>
5. Compare counts with those recorded at backup time. Run the regression set.
Retention: <days>. Outside copy location: <where>.

## 5. The cut-off
- What it does: sets the paused flag, pauses hosting, signs everyone out, disables the build's keys.
- How a person triggers it: <steps>.
- How to switch the system back on (only the approver in `maintenance.config.yaml`): <steps>.

## 6. Keys that need manual steps
Keys a program cannot disable (from `maintenance/registers/keys.md`), with the manual steps for each:
| Key | Vendor | Manual steps to disable | Manual steps to replace |
| --- | --- | --- | --- |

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
