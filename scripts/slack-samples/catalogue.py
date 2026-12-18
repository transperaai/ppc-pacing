# Writes the Slack message catalogue (markdown) from src/lib/slack-samples/samples.json.
import json, sys
S = json.load(open(sys.argv[1]))
later = [
    ("Daily maintenance checks", "In PR 60 (ticket #24), not merged yet", "Daily checks: <first problem> (or: Daily checks found N problems: <first>, and N−1 more), in the four-line router layout with /diagnose and an Open Claude Code link."),
    ("Weekly maintenance checks and the smoke test", "In PR 60 (ticket #24), not merged yet", "Vendor feeds, security advisories and the smoke test result, same layout."),
    ("Sentry error (ERR) and the watchdog (SEC)", "Ticket #25, not built", "The router already lays them out (ERR ends with /diagnose, SEC with /incident, both with Open Claude Code)."),
    ("Slack commands (/pacing, /performance) and their replies", "Built in #20 (merged); not part of this review", "Replies only the person who typed the command sees. Every alert ends with /pacing <client> and what it does."),
]
out = ["# Every Slack message PPC Pacing sends", "", "Captured from the real code on the seed in test mode (memory only, nothing real triggered). Links point at localhost here; the Slack samples point at the preview. Comment by number.", ""]
group = None
for s in S:
    if s["group"] != group:
        group = s["group"]; out += [f"## {group}", ""]
    out += [f"### {s['n']}. {s['name']}", "", f"- **When:** {s['trigger']}", f"- **Where:** {s['where']}" + (f" (under sample {s['thread']})" if s["thread"] else ""), f"- **Tags:** {s['who']}"]
    if s.get("note"): out.append(f"- **Note:** {s['note']}")
    out += ["", "```", s["text"], "```", ""]
    if s.get("dm"): out += ["Private message to the escalation contacts:", "", "```", s["dm"]["text"], "```", ""]
out += ["## Not sent yet", ""]
for i, (name, status, what) in enumerate(later, start=len(S) + 1):
    out += [f"### {i}. {name}", "", f"- **Status:** {status}", f"- **What it will say:** {what}", ""]
open(sys.argv[2], "w").write("\n".join(out))
