# Per-build maintenance worksheet

Version 1 · 14 Dec 2026

## How to use it

Copy this worksheet once per build and answer it in that build's grill session. The answers become the build's `maintenance.config`, its registers and its acceptance criteria. Nothing else in the template changes per build.

- **Master reference:** [Maintenance agent template: spec v1](https://claude.ai/artifact/Fds7Prv8WmUyHUuYLXQqzo). It explains each component's principle, floor, dials and scale-up/skip rules. Bring it into the session as context.
- **This worksheet:** only the questions that differ per build. Answer every question, or write "default" to take the floor from the spec.
- **In a grill session with Claude:** paste both docs (export as Markdown) and ask Claude to interview you through this worksheet one section at a time, then produce the files in the output checklist at the end.

Build name: \_\_\_\_  ·  Client: \_\_\_\_  ·  Kit version: \_\_\_\_

## Build basics and people

| # | Question | Feeds | Default | Answer |
| --- | --- | --- | --- | --- |
| 1.1 | What does this build do, in two sentences? Who uses it? | Runbook, ACs | None |  |
| 1.2 | Stack: framework, hosting, database, sign-in service. Same as the reference build? | Starter app choice | Vercel, Supabase, Google sign-in |  |
| 1.3 | Level: build + agent, Minimum or Proactive? | Config `level` | Build + agent |  |
| 1.4 | System owner and backup (names, Slack, email). | Config contacts, alert routing | Suite system owner |  |
| 1.5 | Champion for this build. | SOP sign-off | None |  |
| 1.6 | Who can approve switching the build back on after a cut-off? | Config contacts, runbook | System owner |  |
| 1.7 | Roles: who can see what, and who can edit settings? | A18 roles, A7 edit rights | Admin and staff |  |
| 1.8 | Does one build hold data from several companies or departments that must never mix? | A18 scale-up | No |  |
| 1.9 | Level of detail on people in the dashboard: totals, by department or named? Is there written agreement? | A10 dial | Totals |  |
| 1.10 | Who can read stored AI run records, and for how long are they kept? | A12 retention | Admins, 90 days |  |

## Data, AI steps, jobs and limits

**Data sources.** Answer one row per source the build reads from. This sizes A3, so a slow-changing source gets a long maximum age or none.

| Source | What the build reads | How often it really changes | Maximum age before stale | Expected minimum records | Connected by staff (needs reconnect button)? |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

**AI steps.** One row per step that calls a model. Limits are set from measured normal runs during the build (tab 4, steps 3.2 and 3.3), so leave them blank until then.

| Step | What it does | Starting model | Agent-like (tool calls, multi-step)? | Max steps / cost / time per run |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

**Scheduled jobs.** One row per job. This becomes the job register (A2).

| Job | Schedule | Must finish by | Max run time | Records expected per run | Safe to run twice? |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |

**Budgets and limits**

| # | Question | Feeds | Default | Answer |
| --- | --- | --- | --- | --- |
| 2.1 | Daily AI budget for this build, and the warning level. | A5 | Set from measured use, warn at 80% |  |
| 2.2 | Cap on the build's OpenRouter key (higher than the daily budget). | A5 second cap | 2 to 3 times the daily budget |  |
| 2.3 | Does one user or one step dominate spend? | A5 scale-up | No |  |
| 2.4 | Will the client tune prompts themselves? | A7 drafts and test-on-save | Yes on build + agent |  |
| 2.5 | Which settings should be exposed on the settings screen? | A7 | All prompts, models and limits |  |

## Security, keys, vendors and backups

**Vendors and keys.** One row per outside service or client system the build connects to. This becomes the key register, credential register, dependency list and vendor watch list.

| Vendor or system | What the build uses it for | Permissions needed (read-only?) | Key expiry | Can a program disable the key? | Feed to watch (changelog, status, security advisories) |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

**Protections and backups**

| # | Question | Feeds | Default | Answer |
| --- | --- | --- | --- | --- |
| 3.1 | Does the build have external users or sensitive data? | A17 leaked-key and sign-in rules, text alerts | No |  |
| 3.2 | Watchdog spend rule: what multiple of normal, over what window, fires the cut-off? | A17 dial | Set from measured use |  |
| 3.3 | Second alert route for a cut-off: email or text? | A17 | Email |  |
| 3.4 | Can the build be paused for a key swap, or does it need two valid keys at once? | A19 scale-up | Can pause |  |
| 3.5 | Does the build store uploaded files? | A20 versioned storage | No |  |
| 3.6 | Where does the weekly outside backup copy go? | A20 | Client's cloud storage |  |
| 3.7 | Backup retention needed. | A20 | Plan default (7 days) |  |
| 3.8 | Key age limit, and how long before a user counts as dormant. | Quarterly access review | 12 months, 60 days |  |

## Acceptance criteria

Each plain-language criterion from the SoW gets a checkable twin. The agent uses the twin to label faults, run the weekly tests and gate approvals.

Rules for the checkable twin:

- One behaviour, one build, one ID.
- States the input, the expected result and a number where one applies.
- AI output has a pass rate, such as 9 of 10 sample inputs.
- Answers that draw on sources have a number for the share of claims supported by a source.
- No words like accurate, fast, helpful or on-brand unless a measure defines them.

| ID | In the SoW (plain language) | Input | Expected result | Pass rate | Test file |
| --- | --- | --- | --- | --- | --- |
| AC-01 (example) | The assistant answers staff questions about leave using the leave policy. | 10 saved sample leave questions | Each answer cites the leave policy and states the correct number of days | 9 of 10 | tests/ac-01 |
| AC-02 |  |  |  |  |  |
| AC-03 |  |  |  |  |  |

## Severity, SOPs and optional checks

**Severity rules.** Written once per build, so ratings don't change from day to day.

| Severity | What it means for this build (examples) |
| --- | --- |
| Critical | System unusable or data at risk: |
| High | A main function is failing: |
| Medium | A function is degraded or has a workaround: |
| Low | Cosmetic or rare: |

**Staff tasks.** One row per task staff do in the app. Each becomes one SOP in Notion, and the list doubles as the feature register (A11).

| Task | Who does it | Screens involved | Changes often (needs screenshot script)? |
| --- | --- | --- | --- |
|  |  |  |  |

**Optional checks and settings**

| # | Question | Default | Answer |
| --- | --- | --- | --- |
| 5.1 | Weekly AI quality scoring on? | Off |  |
| 5.2 | Monthly improvement plan on? | Off |  |
| 5.3 | Acceptance-criteria check as a label or a gate? | Label on build + agent |  |
| 5.4 | Approved model providers, and minimum saving to suggest a cheaper model. | OpenRouter, providers TBC |  |
| 5.5 | Anything about this build the agent must never touch or change? | None |  |

## Output checklist

At the end of the grill session, the answers produce these files in the build's repo:

- [ ] `maintenance/maintenance.config`: level, contacts, severity rules, criteria label or gate, optional checks, approved models, key-age and dormant periods (sections 1, 3, 5)
- [ ] `maintenance/registers/sources`: from the data sources table
- [ ] `maintenance/registers/jobs`: from the scheduled jobs table
- [ ] `maintenance/registers/keys` and `credentials`: from the vendors and keys table, never the secret values
- [ ] `maintenance/registers/dependencies` and the vendor watch list: from the vendors table's feed column
- [ ] `maintenance/registers/limits`: budgets, caps and plan limits (section 2, filled after measuring normal use)
- [ ] `maintenance/registers/features`: from the staff tasks table
- [ ] `acceptance-criteria` file and one test per criterion
- [ ] SOP list for /write-sops to draft into Notion
- [ ] Registration with the shared services: alert router, watchdog rules, health page row, Sentry project, OpenRouter key
