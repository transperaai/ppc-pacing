# Dependency and vendor watch list
| Vendor | API version | Library and version | Endpoints called | Feed to watch (changelog, status, security advisories) |
| --- | --- | --- | --- | --- |
| Windsor.ai | Connectors API (connectors.windsor.ai/{connector}), field IDs read 16 Dec 2026 from windsor.ai/documentation/fields/google-ads | none (plain fetch through src/server/outbound/http.ts) | google_ads: date, account_id, account_name, account_currency_code, campaign_id, campaign, campaign_type, campaign_status, budget_amount (for the date range: divided to daily), spend, impressions, clicks, conversions, conversion_value, search_budget_lost_impression_share (campaign only), ad_group_id, ad_group_name, ad_id, ad_name. To confirm against field discovery with the live key | Windsor.ai changelog and status |
| HubSpot | CRM v3 / new developer platform | | Companies, deals, owners, properties, webhooks | developers.hubspot.com/changelog |
| Slack | Web API, Bolt | | chat.postMessage, slash commands, users | api.slack.com/changelog |
| OpenRouter | v1 | | Chat completions, key management | openrouter.ai announcements; model retirements |
| Supabase | | | Postgres, Auth | supabase.com/changelog, status |
| Vercel | | | Hosting, cron, project pause | vercel.com/changelog, status |
| Sentry | | | Issues API | sentry.io changelog |

Runtime and platform versions, with end-of-support dates:
| Runtime or platform | Version | End of support |
| --- | --- | --- |
| Node.js | To record at build | |
| Next.js | To record at build | |
