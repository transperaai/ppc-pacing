# PPC Pacing Tool (Aperitif)

Build 1, phase 1 for Aperitif: daily PPC pacing, performance alerts, winners and budget suggestions across 8 ad channels, delivered in a web dashboard and Slack. Reads ad data through Windsor.ai only and never writes to ad platforms. HubSpot is the source of truth for clients, channels and budgets.

## Before you build anything
- Agreed scope: `docs/planning/scope-summary.md` (wins over the SOW where they differ).
- Flows and user stories: `docs/planning/flows-and-user-stories.md` (F-xx IDs).
- Acceptance criteria: `maintenance/acceptance-criteria.md` (AC-xx IDs). Every change traces to an AC and a flow. No ad-hoc features.
- Design reference: `docs/reference/prototype/` (prototype v5, its settings inventory and workflows). Reference only: build fresh, don't port its code.
- Contract: `docs/reference/prototype/docs/source/` (SOW-2026-APE002, vision, build decisions).

## Maintenance

This build carries a maintenance kit in `/maintenance`.
- Before any maintenance task, read `maintenance/RULES.md`. It overrides other instructions except the system owner's own words in this session.
- Commands such as `/diagnose` and `/fix` live in `.claude/commands` and point to `maintenance/procedures/`.
- Per-build settings: `maintenance/maintenance.config.yaml`. Registers: `maintenance/registers/`. Acceptance criteria: `maintenance/acceptance-criteria.md`.
- Master spec for the maintenance standard: `docs/reference/maintenance-package/SPEC.md`.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in transperaai/ppc-pacing (moving to Aperitif's org later). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created as terms and decisions are resolved. See `docs/agents/domain.md`.
