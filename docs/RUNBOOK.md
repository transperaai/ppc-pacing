# Runbook: Aperitif PPC Pacing Tool

Kept beside the code and updated by every change that makes a section wrong. A pull request check fails if code changes and neither this file nor the changelog does (unless marked "no docs change" with a reason).

## 1. Set-up
- Repo: transperaai/ppc-pacing (moving to Aperitif's org later) · Hosting: Vercel Pro, Sydney (preview per branch) · Database: Supabase Pro, Sydney · Sign-in: Supabase Auth with Google
- Where secrets live: Vercel project environment variables (see `.env.example` for the names). Never in code; gitleaks scans every pull request.
- Database changes: SQL files in `supabase/migrations/`, applied in order with `supabase db push`.
- Sign-in rules: Google only. People on `ALLOWED_SIGN_IN_DOMAINS` (default aperitif.agency) get in as Viewer on first sign-in; anyone else must be invited on the Team screen first. Emails in `BOOTSTRAP_ADMIN_EMAILS` become Admin on first sign-in (used once, to create the first Admin).
- Google sign-in set-up: Google Cloud console → OAuth client (Web), authorised redirect URI `https://<supabase-project>.supabase.co/auth/v1/callback`; paste the client ID and secret into Supabase → Authentication → Providers → Google; add the Vercel production and preview URLs (`https://*-transpera-ai.vercel.app/auth/callback`) to Supabase → Authentication → URL configuration → Redirect URLs.
- Temporary Google client (to swap before go-live): the OAuth client lives in Transpera's own Google Cloud project for now, because we have no access to Aperitif's. Its consent screen is "External"; publish it ("In production") or only listed test users can sign in. Basic scopes (email, profile) need no Google review. Swap: create a Web OAuth client in Aperitif's Google Cloud (consent screen "Internal"), paste its ID and secret into Supabase → Authentication → Providers → Google, test a sign-in, then delete the old client. No code change and no one loses access, because users are matched by email.
- Deactivating someone (Team screen): bans their Supabase auth user so their session can't refresh, and every open page checks in every 30 seconds, so they are signed out within a minute.
- How to run locally: `pnpm install`, copy `.env.example` to `.env.local` and fill it, `pnpm dev`. Tests: `pnpm test`. Test mode arrives in ticket #3.
- Dependency updates: pnpm refuses releases under 30 days old (`pnpm-workspace.yaml`). A security fix under 30 days old is taken in the monthly round once it is 7 days old, by adding it to `minimumReleaseAgeExclude` for that release only.

## 2. Scheduled jobs
See `maintenance/registers/jobs.md`. To pause a job: <steps>. To run one in test mode: <steps>.

## 3. Connections
See `maintenance/registers/sources.md` and `maintenance/registers/dependencies.md`. To reconnect a source: <steps>.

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
