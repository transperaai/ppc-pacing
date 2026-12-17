# PPC Pacing Tool (Aperitif)

Build 1, phase 1 for Aperitif: daily PPC pacing, performance alerts, winners and budget suggestions across 8 ad channels, delivered in a web dashboard and Slack. Reads ad data through Windsor.ai only and never writes to ad platforms. HubSpot is the source of truth for clients, channels and budgets.

## Before you build anything
- Agreed scope: `docs/planning/scope-summary.md` (wins over the SOW where they differ).
- Flows and user stories: `docs/planning/flows-and-user-stories.md` (F-xx IDs).
- Acceptance criteria: `maintenance/acceptance-criteria.md` (AC-xx IDs). Every change traces to an AC and a flow. No ad-hoc features.
- Design system: `docs/design-system.md`. Every screen is built from its tokens (`src/styles/tokens.css`) and components (`@/components/ui`) inside the app shell. No raw colours, one-off sizes or new components in a ticket; if something is missing, add it to the kit (with its Design kit page entry) in the same PR and say so.
- Design reference: `docs/reference/prototype/` (prototype v5, its settings inventory and workflows). Build fresh, don't port its code. **Its layout is the spec; the design system is the look.** Austin arranged the prototype's screens on purpose, so every screen copies the matching prototype screen's placement and arrangement: what sits where, the order, grouping and panels, which controls appear and where (tabs, filters, search, counts, buttons), the table columns and their order, and the information hierarchy. It is rendered with the kit's tokens and components, never the prototype's colours, fonts or CSS. The screen-by-screen map and reference screenshots are in `docs/reference/prototype/screens/` (see its `README.md`). A ticket builds only what its ACs cover; a prototype control whose feature belongs to a later ticket is left out and listed, not faked. Any other difference from the prototype's layout is a **departure**: list it in the PR under "Departures from the prototype" with the reason, for Austin to approve before merge.
- **Ticket vs prototype (Austin, 16 Dec 2026).** Before building any screen, check the ticket against the matching prototype screen. If the ticket asks for something the prototype has no place for, ask Austin how it should fit (a decision card with a recommended option) before building it, rather than forcing it in. Say in the PR how each such piece was placed and which prototype parts were left out.
- Contract: `docs/reference/prototype/docs/source/` (SOW-2026-APE002, vision, build decisions).
- Terminology: **client level** = HubSpot company; **channel deal level** = one Performance Pipeline deal per channel; **linked account** = a Windsor ad account confirmed against a channel deal.

## Finishing a ticket
Every pull request opens with **What was built**, before the user stories and "Try it". It is plain English for Joe or a consultant, with no technical words. It says what they can now do that they couldn't before, which part of the vision or SOW it delivers, why it matters, and what isn't there yet. Put the same section at the top of the ticket's GitHub issue, so whoever QAs knows what part of the vision they are testing before they follow the steps.

Before a ticket's pull request is ready, update its GitHub issue so it matches what was actually built: the **User stories** (including what it should feel like), the **Logic baked in** list (every rule the code enforces), the **Done looks like** scenarios and the **QA checklist** (steps on the preview link, each under a minute). Copy the final QA checklist into the pull request too. If the built logic differs from the issue, say so in a comment on the issue.

**No QA debt.** Austin QAs against the user stories: he uses the preview as that person and judges whether it does the job and feels right. The done scenarios are the exact proof behind each story; the checklist comes last. Screenshots in the walkthrough show the screen in the design system (light theme, plus dark where the ticket adds a new component), and every screen the ticket builds or changes is shown **side by side with the matching prototype screen** (reference shots in `docs/reference/prototype/screens/`; `docs/reference/prototype/screens/side-by-side.py` makes the pair), and the QA checklist includes a quick look at any new screen in dark mode and at phone width. A ticket isn't finished until every done scenario works on the preview in test mode, using the seed reference in `docs/planning/tickets.md`. The pull request must include a walkthrough grouped by user story: for each story, one line on how it now feels to use against its "What it should feel like", then for each of its scenarios, in order, a screenshot or short recording of the preview showing the Then, with one line saying what it shows. A scenario that can't be shown yet is listed as not done, with the reason, and the PR stays a draft. Don't start the next ticket while the current one has a scenario that isn't shown working, even if asked to keep going; say which scenario is missing instead.

**QA login for walkthroughs.** Austin has given standing approval (16 Dec 2026): to take walkthrough screenshots on the preview, a thread may switch the temporary "Joe (QA)" Admin login on without asking, and must switch it off again (deactivated, signed out, password cleared) as soon as the screenshots are taken. There are three such logins, all named "Joe (QA)" with the Admin role: `joe.qa@example.com`, `joe.qa2@example.com` and `joe.qa3@example.com` (the third added 17 Dec 2026 with Austin's approval). Threads share them in turns: never use one another thread holds, and leave it switched off for the next. This covers only the QA logins. Merging to main still needs Austin's go-ahead each time.

**Additive migrations (Austin, 17 Dec 2026).** A thread may apply an additive migration to the shared Supabase (new tables, columns, functions or widened checks; nothing that changes or removes existing data) without asking each time, as long as the PR lists it. Anything else that changes the shared database still needs Austin's go-ahead.

**Applying a migration to the shared Supabase (Austin, 16 Dec 2026).** The Supabase MCP tools (`apply_migration`, sometimes `execute_sql`) ask for an approval that can't be answered from the phone, so they time out. Use the Supabase Management API instead; the session proxy adds the token, so no key is needed or shared:
1. Put the migration file in `supabase/migrations/` as usual, then send its SQL: `python3 -c "import json;print(json.dumps({'query':open('supabase/migrations/<file>.sql').read()}))" > /tmp/mig.json` and `curl -s -X POST https://api.supabase.com/v1/projects/trlerrzghbznesqnhthf/database/query -H "Authorization: Bearer dummy" -H "content-type: application/json" --data @/tmp/mig.json` (the proxy swaps the dummy token for the real one).
2. Check it landed with a read query through the same endpoint (for example the table's columns from `information_schema.columns`); the endpoint only returns the last statement's result.
3. Record it: `insert into supabase_migrations.schema_migrations (version, name) values ('<yyyymmddhhmmss>', '<name>')` through the same endpoint.
Prefer additive migrations, since other threads share the database. This covers migrations only; merging to main still needs Austin's go-ahead.

**Applying a migration to the shared Supabase (Austin, 16 Dec 2026).** The Supabase MCP tools (`apply_migration`, sometimes `execute_sql`) ask for an approval that can't be answered from the phone, so they time out. Use the Supabase Management API instead; the session proxy adds the token, so no key is needed or shared:
1. Put the migration file in `supabase/migrations/` as usual, then send its SQL: `python3 -c "import json;print(json.dumps({'query':open('supabase/migrations/<file>.sql').read()}))" > /tmp/mig.json` and `curl -s -X POST https://api.supabase.com/v1/projects/trlerrzghbznesqnhthf/database/query -H "Authorization: Bearer dummy" -H "content-type: application/json" --data @/tmp/mig.json` (the proxy swaps the dummy token for the real one).
2. Check it landed with a read query through the same endpoint (for example the table's columns from `information_schema.columns`); the endpoint only returns the last statement's result.
3. Record it: `insert into supabase_migrations.schema_migrations (version, name) values ('<yyyymmddhhmmss>', '<name>')` through the same endpoint.
Prefer additive migrations, since other threads share the database. This covers migrations only; merging to main still needs Austin's go-ahead.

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
