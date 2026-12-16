# Source register
| Source | What the build reads | Connected by | Status | Last good sync | Newest record | Max age before stale | Min records |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Windsor.ai (8 channels: Google Ads, Meta, Microsoft, LinkedIn, TikTok, Pinterest, Reddit, ChatGPT ads) | Daily spend, impressions, clicks, conversions, conversion value, KPI fields, campaign / ad set / ad level, campaign status and budgets | Aperitif staff connect ad accounts in Windsor.ai; app reads with an API key | Not connected | | | 30 hours (setting) | 1 row per linked account per day |
| HubSpot | Companies (Client Total Budget), deals in the Performance Pipeline (deal stage as status, Performance Channel, Client Channel Budget, Account Manager), pipeline stages, owners | HubSpot app (new developer platform), webhooks + 15-min check + nightly reconcile | Not connected | | | 15 minutes for webhook gaps; nightly reconcile | 1 company per active PPC client |
| Slack | Users (for AM tagging), slash commands | Slack app | Not connected | | | None | n/a |
