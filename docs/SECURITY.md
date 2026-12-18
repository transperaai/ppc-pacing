# Security standard: PPC Pacing Tool

The written security standard for D13 and D15 (SOW clause 4(e)(d)). It lists what the system does to keep Aperitif's data and accounts safe, and what Aperitif keeps doing after handover. Each rule names where it's enforced, so it can be checked.

## What the system can and can't touch
- **Read-only towards ad platforms.** Ad data comes only through Windsor.ai, read with one API key. The app has no way to change a campaign, budget or account in Google, Meta, Microsoft, LinkedIn, TikTok, Pinterest, Reddit or ChatGPT ads.
- **HubSpot.** The HubSpot app's scopes are read companies, deals and owners, and write companies and deals. It writes only two fields, Client Channel Budget and Client Total Budget, through one guarded path (retyped amount, reason, read-back, change log). **HubSpot write-back off** (Settings → Connections and safety) makes it read-only; it stays on for the pilot.
- **Slack.** The one Slack app, Polly Pacing, posts messages and answers `/pacing` and `/performance` for people linked on the Team page. Slack commands never change anything.

## Who can get in
- **Google sign-in only.** No passwords. Only aperitif.agency accounts (a setting) and people an Admin invites can sign in; anyone else is told to ask an Admin.
- **Three roles, checked on the server.** Viewer, Editor, Admin (`docs/planning/scope-summary.md`, AC-12). Every write endpoint checks the role on the server; hidden buttons are only a convenience. Tests: `tests/acceptance/ac-12-*`.
- **Leaving ends access at once.** Deactivating someone on Team bans their sign-in, and every open page checks in every 30 seconds, so they're out within a minute.
- **Every sign-in and sign-out is logged** in the database (`sign_in_log`), for checking who got in and when.
- **Database rows are locked down.** Every table has row-level security switched on; the app reaches the database from the server only.

## Keys and secrets
- **Never in code or chat.** Secrets live in Vercel's environment variables, Cloudflare Worker secrets (shared services) and GitHub Actions secrets. gitleaks scans every pull request (`.github/workflows/secret-scan.yml`) and blocks a committed secret.
- **Every key is registered** in `maintenance/registers/keys.md` with its owner, where it's kept, its age and how to replace it. The weekly check warns before a key reaches its age limit (12 months).
- **Keys a program can disable are disabled by the cut-off** (the OpenRouter key). The others have written manual steps (`docs/RUNBOOK.md` section 6, and the paused page).
- **Rotate after Transpera's access ends** (SOW, "Access after the warranty"): every key Transpera has held is replaced under Aperitif's accounts (`docs/RUNBOOK.md` section 10, step 6).

## AI
- **One wrapper for every AI call**, through Aperitif's OpenRouter account, with a daily spend cap (US$0.50, a setting) checked before each call and the OpenRouter key's own cap (US$1.50). Loop fail-safes end a run that takes too many steps, costs or time.
- **The AI can only use fixed read-only queries.** No SQL of its own, no writes. Staff questions are treated as data, never instructions. Every figure in an answer is checked against the database before it's sent.
- **Approved providers only:** Anthropic models through OpenRouter (`maintenance/maintenance.config.yaml`). The AI record (question, tool calls, answer) is kept 90 days, Admins only. Questions may be processed outside Australia by the model provider (SOW, personal data).

## Stopping it in an emergency
- **Cut-off** (System health → Protections, type CUT OFF): pauses every page, API, schedule and webhook, signs everyone out, disables the keys it can. Only the named approver (Joe) can switch it back on.
- **Watchdog** outside Vercel (Aperitif's shared services on Cloudflare): every minute, if AI spend or AI calls run 10 times normal over 15 minutes, it disables the OpenRouter key and pauses the app, and posts a Critical SEC alert. It never switches anything back on.

## Data
- **Where it's kept:** Supabase (Postgres) and Vercel, Sydney regions. Personal data held: staff names, emails, Slack IDs, sign-in records, questions asked through `/pacing ask`, and the change log. No end-customer personal data on purpose.
- **Backups:** Supabase daily backups (7 days) and a weekly copy outside Vercel and Supabase (GitHub Actions, 90 days), restored into a test schema and checked every Sunday (`docs/RUNBOOK.md` section 4).

## Keeping it patched
- **Updates stay one step behind:** pnpm refuses releases under 30 days old; security fixes are taken once 7 days old (`pnpm-workspace.yaml`).
- **Weekly scan:** `pnpm audit` and OSV-Scanner against CISA's actively exploited list, plus vendor change feeds (GitHub Actions "Maintenance weekly"). Findings arrive as one WK alert.
- **Nothing goes live without a person.** Only the system owner merges to main. Every pull request runs the regression tests and the secret scan; a red result blocks the merge.

## Aperitif's side after handover
- Keep account-level spending limits set in each ad platform (the system is not a substitute for them).
- Review the Team page and the keys register each quarter (the quarterly review checklist).
- Remove Transpera's access and rotate its keys when the warranty ends.
