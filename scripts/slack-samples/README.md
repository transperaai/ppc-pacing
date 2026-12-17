# Slack message samples

One sample of every Slack message PPC Pacing sends, captured from the real code so the review
sees exactly what the code writes.

1. Capture every router and Slack call the test suite makes (memory only, never the shared database):
   `rm -f /tmp/cap.jsonl && SLACK_CAPTURE=/tmp/cap.jsonl SLACK_CAPTURE_RICH=/tmp/rich.json pnpm vitest run`
2. Pick one of each, in review order: `python3 scripts/slack-samples/select.py src/lib/slack-samples/samples.json`
3. The readable catalogue: `python3 scripts/slack-samples/catalogue.py src/lib/slack-samples/samples.json docs/slack/catalogue.md`

To see them in Slack, an Admin calls `POST /api/slack/samples` (optional body `{ "only": [1, 8] }`)
with test mode off for a few seconds: every sample goes to the test channel, #ppc-pacing-test,
marked as a test. In test mode they go to System health's Slack test log instead.
