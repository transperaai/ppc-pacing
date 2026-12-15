# Alert layout

Every alert, from any source, uses these four lines. Written by code, never by AI.

```
<Build name>: <what happened, one line>
<when> · <how many times> · <severity>
<REFERENCE-ID> · <link to the full record>
<one command to copy, on its own line>
```

Example:
```
Quote Builder: checkout step failing
Since 10:02am · 14 times · High
ERR-1042 · https://sentry.io/...
/diagnose ERR-1042
```

Add an "Open Claude Code" link under the command.

## Reference ID prefixes
| Prefix | Meaning | Command in the alert |
| --- | --- | --- |
| ERR-n | Error group from Sentry | /diagnose |
| JOB-name | Job missed, overran or failed | /diagnose |
| SRC-name | Data source failed or stale | /diagnose |
| SPD-n | Spend stop or loop fail-safe stop | /diagnose |
| REQ-n | Staff report or question | /diagnose (or /sop for an unanswered question) |
| CAP-name | Capacity limit near | /diagnose |
| SEC-n | Watchdog rule fired, cut-off ran | /incident |
| VEN-n | Vendor change, model retirement or vendor security advisory | /vendor-change or /model-switch |
| BRIEF-n | Fix brief | /fix |
