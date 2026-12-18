# SOP: Use the Slack commands

**Purpose:** Quick answers without opening the app.
**Who:** Everyone linked on the Team page
**Flows:** F-21

1. `/pacing` for every client, `/pacing <client>` for one, `/pacing <AM>` for one account manager. Misspelled names are matched.
2. `/performance` (same forms) for KPIs against their targets.
3. `/pacing refresh <client>` for today's spend so far, one client at a time.
4. `/pacing ask <question>` for a plain-English question, for example "which of Shrishti's clients are overspending?". Every figure is checked against the database before it's sent; if one can't be checked you get "I couldn't verify that, see the dashboard".
5. If Slack says it doesn't know you, sign in to the app once and add your Slack member ID when it asks (or ask an Admin to add it on Team).

**A correct result looks like:** Only you see the answer, with links to the matching screens. Slack commands never change a budget, on purpose.

**Good to know:**
- AI questions have a daily spending cap. When it's reached you get a plain "limit reached" message until tomorrow.

![Use the Slack commands](img/12-slack-pacing.png)

Screenshots are taken in test mode only.
