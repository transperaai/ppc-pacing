# Shared services: deployed once per client, used by every build

Not copied into build repos. Built once (alongside the first build), deployed in the client's own Cloudflare account, outside the main hosting account. Each new build is registered with them.

| Service | Runs | Does | Needs |
| --- | --- | --- | --- |
| Alert router | On request | Takes alerts from the app, scheduled checks, Sentry poller and watchdog. Formats them in the four-line layout (`kit/maintenance/templates/alert.md`), assigns the reference ID, adds them to the open-alerts list, dedupes repeats, posts to Slack. Sends the one 7am digest for the whole suite. Closes alerts when the linked issue closes. | Slack app token, small database for the open-alerts list |
| Sentry poller | Every 5 to 10 min | Asks Sentry's API for new or returning issues per project. Posts each to the router. | Sentry API token (read-only) |
| Watchdog | Every minute | Plain-code rules per build: spend or call rate many times normal (OpenRouter usage), plus leaked-key and sign-in rules where switched on. Fires the cut-off: paused flag, pause hosting, sign everyone out, disable the build's OpenRouter key. Alerts by Slack and email (or text). Never switches anything back on. | OpenRouter management key, hosting API token (pause only), sign-in admin token (sign-out only) |
| Slack app + SOP helper | On mention | One Slack app for the whole suite. Answers staff "how do I" questions only from the Notion SOPs, links the SOP used, logs unanswered questions as REQ alerts. Runs through a wrapper with its own OpenRouter key and daily cap, on a cheap model. | Slack app, Notion API token (read-only), OpenRouter key |
| Suite health page | On view | One row per build: running, errors, spend, backups, tests, protections, capacity, open alerts, each green, amber or red by code. | Read access to each build's records |

## Registering a new build
1. Add its Sentry project to the poller.
2. Add its watchdog rules and keys to disable.
3. Add it to the health page.
4. Create its OpenRouter key with a daily cap.
5. Attach its repo to the client's Claude scheduled task.
6. Run the acceptance drill: fire one of every alert and confirm each arrives with a working command.
