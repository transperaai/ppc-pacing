# Limits register
| Vendor | Plan | Limit | Where usage is read | Warn at % | Warn at days to limit |
| --- | --- | --- | --- | --- | --- |
| Windsor.ai | To be chosen by Aperitif | Data sources (channels) and ad accounts on the plan | Windsor.ai account | 70 | 90 |
| HubSpot | Aperitif's plan | API calls per 10 s and per day; webhook throughput | HubSpot app usage | 70 | n/a |
| Sentry | Developer (free) | 5,000 errors a month, shared across all builds | Sentry usage API | 70 | 90 |
| OpenRouter | Prepaid | Key daily cap US$1.50; in-app cap US$0.50; account balance | OpenRouter key usage | 80 | n/a |
| Database | Supabase Pro | Size | Supabase usage | 70 | 90 |
| Vercel | Pro | Function time, cron jobs | Vercel usage | 70 | 90 |
| Slack | Free | 10 apps | | n/a | n/a |
| Claude | Pro/Max | Usage limits; 30 API fires an hour per task | claude.ai/settings/usage | n/a | n/a |
| Windsor.ai | Any (API) | 600 requests a minute, 100 at once. The daily load makes 3 requests per channel (12 for Google, Meta, Microsoft and LinkedIn), one at a time, and waits 2 s, 8 s, 30 s on 429 / retry_later | Runs table and HTTP log | n/a | n/a |
