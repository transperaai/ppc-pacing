# Key register
Never the secret value.

| Key | Vendor | Account owner | Created | Permissions and why | Can a program disable it? | How (or manual steps) |
| --- | --- | --- | --- | --- | --- | --- |
| Windsor.ai API key | Windsor.ai | Aperitif | | Read only; write actions off | To confirm | To confirm in the build |
| HubSpot app token | HubSpot | Aperitif | | Read companies, deals, owners; write Client Channel Budget, Client Total Budget, PPC Status | To confirm | Uninstall or rotate the app token |
| Slack bot token | Slack | Aperitif | | Post messages, slash commands, read users | To confirm | Revoke in Slack app settings |
| OpenRouter key (ppc-pacing) | OpenRouter | Aperitif | | AI calls for /pacing ask; daily cap US$1.50 | Yes | Management API (watchdog) |
| Supabase service key | Supabase | Aperitif | | App database | To confirm | Rotate in Supabase |
| Google OAuth client (sign-in) | Google Cloud | Transpera for now; swap to Aperitif before go-live (RUNBOOK §1) | | Google sign-in for Supabase Auth only (openid, email, profile) | No | Delete or reset the client secret in Google Cloud console → APIs & Services → Credentials, then paste the new secret into Supabase → Authentication → Providers → Google |
| Supabase read-only DB login | Supabase | Aperitif | | /diagnose reads only | To confirm | Revoke role |
| Sentry token | Sentry | Aperitif | | Read issues (poller, /diagnose) | To confirm | Revoke in Sentry |
| Vercel token | Vercel | Aperitif | | Pause project (cut-off only) | To confirm | Revoke in Vercel |
| Claude scheduled task fire token | Anthropic | Joe Romeo | | Fire the maintenance task only | Yes | Delete or regenerate token |
