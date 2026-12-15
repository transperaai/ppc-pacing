# Maintenance kit

This folder is the maintenance agent for this build. It is the same in every build except `maintenance.config.yaml`, `registers/` and `acceptance-criteria.md`.

| Path | What it is | Edited per build? |
| --- | --- | --- |
| `RULES.md` | Standing rules for every session | No |
| `procedures/` | Plain-English steps for each command and scheduled run | No |
| `templates/` | Alert, fix brief, QA checklist, digest, research pack, incident report, SOP | No |
| `checks/` | Scheduled check scripts and their spec | No (written once per stack) |
| `maintenance.config.yaml` | Everything that varies per build | Yes |
| `registers/` | Jobs, sources, keys, credentials, dependencies, limits, features | Yes |
| `acceptance-criteria.md` | What counts as working, with tests | Yes |

Commands the system owner pastes into Claude Code: `/diagnose`, `/fix`, `/incident`, `/vendor-change`, `/model-switch`, `/tune`, `/sop`, `/write-sops`.
Other coding agents read `AGENTS.md` at the repo root and follow the same procedures.

Also in the repo: `docs/RUNBOOK.md`, `docs/CHANGELOG.md`, `docs/NORMAL-WEEK.md` (for the system owner) and `docs/ACCEPTANCE-DRILL.md` (run before handover).
