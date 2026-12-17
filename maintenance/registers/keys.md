# Key register
Never the secret value.

| Key | Vendor | Account owner | Created | Permissions and why | Can a program disable it? | How (or manual steps) |
| --- | --- | --- | --- | --- | --- | --- |
| Windsor.ai API key | Windsor.ai | Aperitif | | Read only; write actions off | No | Regenerate in Windsor.ai → Settings → API key (RUNBOOK §6) |
| HubSpot app token | HubSpot | Aperitif | | Read companies, deals, owners; write Client Channel Budget, Client Total Budget | No | Rotate the private app token in HubSpot (RUNBOOK §6) |
| Slack bot token | Slack | Aperitif | | Post messages, slash commands, read users | Not used by the cut-off | Revoke in Slack app settings (RUNBOOK §6) |
| OpenRouter key (ppc-pacing) | OpenRouter | Aperitif | | AI calls for /pacing ask; daily cap US$1.50 | Yes | The cut-off disables it through the management API (`OPENROUTER_MANAGEMENT_KEY`, `OPENROUTER_KEY_HASH`); switching back on enables it |
| Supabase service key | Supabase | Aperitif | | App database | To confirm | Rotate in Supabase |
| Google OAuth client (sign-in) | Google Cloud | Transpera for now; swap to Aperitif before go-live (RUNBOOK §1) | | Google sign-in for Supabase Auth only (openid, email, profile) | No | Delete or reset the client secret in Google Cloud console → APIs & Services → Credentials, then paste the new secret into Supabase → Authentication → Providers → Google |
| Supabase read-only DB login | Supabase | Aperitif | | /diagnose reads only | To confirm | Revoke role |
| Sentry token | Sentry | Aperitif | | Read issues: the Sentry poller (Cloudflare secret `SENTRY_AUTH_TOKEN`, an internal integration with Issue & Event: Read, Project: Read) and /diagnose | No | Revoke in Sentry → Settings → Custom Integrations |
| Vercel token | Vercel | Aperitif | | Pause project (cut-off only) | To confirm | Revoke in Vercel |
| Claude scheduled task fire token | Anthropic | Joe Romeo | | Fire the maintenance task only | Yes | Delete or regenerate token |
| Supabase access token (backups) | Supabase | Aperitif | | GitHub Actions secret `SUPABASE_ACCESS_TOKEN`: backup copy, restore test, backup check, test results to System health | No | Revoke in Supabase → Account → Access tokens |
| OpenRouter management key | OpenRouter | Aperitif | | Cut-off only: disable and enable the ppc-pacing key. The watchdog holds its own copy as Cloudflare secret `OPENROUTER_MANAGEMENT_KEY` (reads usage, disables only) | No | Delete in OpenRouter → Keys |
