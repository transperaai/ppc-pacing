# How to use this package

This zip is your maintenance agent template. Keep the master copy in Google Drive and use a fresh copy for every new build. It works on any build and any tech stack.

`START-HERE.md` is written for the AI session. This file is written for you.

---

## What's in the zip

```
HOW-TO-USE.md          ← this guide (for you)
START-HERE.md          ← the kickoff prompt + map (for the AI session)
docs/
  SPEC.md              ← the master spec: the standard every build meets
  WORKSHEET.md         ← per-build questions, answered in the grill session
kit/                   ← copied into each build's code repo
  maintenance/         ← the agent: rules, procedures, templates, config, registers, checks
  docs/                ← runbook, changelog, system owner's normal-week guide, acceptance drill
  .claude/commands/    ← /diagnose, /fix and the other commands
  .github/             ← pull request template, fix-brief issue template, Dependabot settings
  CLAUDE.md, AGENTS.md ← point Claude Code and Codex at the rules
shared-services/
  SERVICES.md          ← alert router, Sentry check, watchdog, Slack helper, health page
                          (built once per client, shared by all their builds)
```

---

## Starting a new build: step by step

**1. Get a fresh copy.** Download the zip from Google Drive and unzip it. Don't edit the master copy in Drive during a build.

**2. Open your build session and add the package.**
- **In Claude Code:** put the unzipped folder in the project (or drag the zip in and ask it to unzip).
- **In a normal Claude chat:** drag in `START-HERE.md`, `docs/SPEC.md` and `docs/WORKSHEET.md` individually. Chats may not open zips. The `kit/` folder only matters once you're working in the code repo.

**3. Paste the kickoff prompt** from `START-HERE.md`, filling in the tool name and client. Add your project scope in the same message.

**4. Answer the worksheet.** The session interviews you one section at a time. Say "default" to take the spec's default. Leave limits blank until normal use has been measured during the build.

**5. Let the session plan and build.** It builds the maintenance parts first (records, spend limits, fail-safes, cut-off, settings, test mode, dashboard, report form, repo rules), then your features. It copies `kit/` into the repo and fills in the config, registers and acceptance criteria from your answers.

**6. Shared services.** First build for a new client only: the session also builds the shared services in `shared-services/SERVICES.md`. Every later build for the same client (for Aperitif, every build after PPC Pacing) connects to the existing repo, `transperaai/aperitif-shared-services` (moving to Aperitif's org), by following "Connecting a new build to the shared services" in `SERVICES.md`. It never copies or rebuilds the services. You only supply the secrets.

**7. Before handover:**
- Fill in `docs/RUNBOOK.md` (the `<steps>` placeholders).
- Run `docs/ACCEPTANCE-DRILL.md` with the client's system owner.
- Give the system owner `docs/NORMAL-WEEK.md`.

---

## The very first time (before build one)

Run the 1 to 2 day trial in the spec's "Assumptions to prove" section. The big one: can the client's Claude scheduled task reach the repo, Sentry, the database and Slack, and be woken from GitHub Actions? Everything else depends on it.

---

## After each build: improve the template

The first build writes the stack-specific code the package can't contain yet (the check scripts, the records module, the shared services). After each build:

1. Copy any improved **generic** code back into this package. Never client names, data, prompts, SOPs, limits or accounts: those stay with the client.
2. Bump `kit_version` in `kit/maintenance/maintenance.config.yaml` (for example 1.0 to 1.1).
3. Note what changed at the bottom of this file.
4. Zip it and replace the master copy in Google Drive.

From build two onwards, each build gets more of the template for free.

---

## Golden rules

- **Only three things change per build:** `maintenance.config.yaml`, the `registers/` and `acceptance-criteria.md`. Everything else in `kit/` stays as is.
- **Same stack:** reuse the code from the last build. **New stack:** the session rewrites only the app layer from the spec. The kit and shared services don't change.
- **Keep the spec current.** If a build teaches you something, update `docs/SPEC.md` so the next build inherits it.

---

## Version history

| Version | Date | What changed |
| --- | --- | --- |
| 1.0 | 14 Dec 2026 | First package: spec, worksheet, kit text files, shared-services spec, runbook, changelog, normal-week guide, acceptance drill |
