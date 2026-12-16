# Dependency and vendor watch list
| Vendor | API version | Library and version | Endpoints called | Feed to watch (changelog, status, security advisories) |
| --- | --- | --- | --- | --- |
| Windsor.ai | Connectors API (connectors.windsor.ai/{connector}), field IDs read 16 Dec 2026 from windsor.ai/documentation/fields/google-ads, /facebook, /bing and /linkedin | none (plain fetch through src/server/outbound/http.ts) | google_ads: date, account_id, account_name, account_currency_code, campaign_id, campaign, campaign_type, campaign_status, budget_amount (for the date range: divided to daily), spend, impressions, clicks, conversions, conversion_value, search_budget_lost_impression_share (campaign only), ad_group_id, ad_group_name, ad_id, ad_name. facebook (Meta): date, account_id, account_name, account_currency, campaign_id, campaign, campaign_status, campaign_objective, campaign_daily_budget (cents), campaign_lifetime_budget (documented in dollars: check on the first live load), spend, impressions, clicks, frequency, actions_omni_purchase, actions_lead, action_values_omni_purchase, adset_id, adset_name, adset_status, adset_daily_budget and adset_lifetime_budget (cents), ad_id, ad_name. bing (Microsoft): date, account_id, account_name, currency_code, campaign_id, campaign, campaign_status, campaign_type, budget_amount (daily cap, not divided), budget_id (shared budget), spend, impressions, clicks, conversions_qualified, revenue, impression_lost_to_budget_percent (0 to 100, stored as 0 to 1), ad_group_id, ad_group_name, ad_group_status, ad_id, ad_title. linkedin: date, account_id, account_name, currency, campaign_group_id, campaign_group_name, campaign_group_status, campaign_group_total_budget (LinkedIn's Campaign), campaign_id, campaign, campaign_status, campaign_daily_budget_amount, campaign_total_budget_amount (LinkedIn's Ad set), creative_id, creative_name, spend, impressions, clicks, conversions, average_frequency. To confirm against field discovery with the live key | Windsor.ai changelog and status |
| Windsor.ai | Account list (onboard.windsor.ai/api/common/ds-accounts?datasource={connector}), read 16 Dec 2026 from windsor.ai/documentation/reference/api | none (plain fetch through src/server/outbound/http.ts) | datasource, account_id, account_name. One call per connector at every daily load and on Check Windsor now (ticket #8); never datasource=all. Without a key Windsor answers an empty list, not an error, so an empty list never removes anything. The response wrapper (plain list or under `data`) is to confirm with the live key; both are read | Windsor.ai changelog and status |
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
