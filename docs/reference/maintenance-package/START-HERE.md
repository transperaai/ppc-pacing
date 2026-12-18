# Maintenance agent package: start here

Drop this whole folder into the planning session for any new build. It works on any stack: the spec describes behaviour, not code.

## What's inside
| Path | What it is | What you do with it |
| --- | --- | --- |
| `HOW-TO-USE.md` | The human guide to this package | For the person running the build, not the session |
| `docs/SPEC.md` | The master spec: every component, decision, service and check | Context. Same for every build. |
| `docs/WORKSHEET.md` | Per-build questions with defaults | Answer it in the grill session |
| `kit/` | The maintenance kit, ready to copy into the build's repo root | Copy in, then fill the config, registers and criteria from the worksheet |
| `kit/docs/` | Runbook and changelog templates, the system owner's normal-week guide, the acceptance drill | Fill the runbook during the build; hand the guide to the system owner; run the drill before handover |
| `shared-services/SERVICES.md` | Spec for the alert router, Sentry poller, watchdog, Slack helper and health page | Build once per client (first build), then register each new build |

## Kickoff prompt (paste this first)

> We're building [tool name] for [client]. Attached is my maintenance agent package. `docs/SPEC.md` is the standard every build must meet. `docs/WORKSHEET.md` is the per-build worksheet.
>
> 1. Before planning features, interview me through the worksheet one section at a time. Use the spec's defaults where I say "default".
> 2. Plan the build so the maintenance components (records module, AI wrapper with spend limits, fail-safes, cut-off, settings, test mode, dashboard, report form, repo rules) are built first, in the order in the spec.
> 3. Copy `kit/` into the repo root. Fill `maintenance/maintenance.config.yaml`, `maintenance/registers/` and `maintenance/acceptance-criteria.md` from my answers. Do not edit RULES, procedures or templates.
> 4. Implement the check scripts in `kit/maintenance/checks/CHECKS.md` for this stack. If this client doesn't have shared services yet, build them from `shared-services/SERVICES.md`. If it does (Aperitif: `transperaai/aperitif-shared-services`), connect this build to them by following "Connecting a new build to the shared services" in `SERVICES.md`, and never copy or rebuild them. Ask me only for the secrets.
> 5. Write the reusable parts as generic, client-free code we can lift back into this package afterwards.
> 6. Flag anything in the spec that doesn't fit this build or stack before building around it.

## Before the first real build
Prove the assumptions in the spec's "Assumptions to prove" section (a 1 to 2 day trial). The most important is that the client's Claude scheduled task can reach the repo, Sentry, the database and Slack, and can be woken from GitHub Actions.

## After each build
Lift any improved generic code (check scripts, records module, shared services) back into this package and bump the kit version.
