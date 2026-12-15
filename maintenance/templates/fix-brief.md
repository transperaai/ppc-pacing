# BRIEF-<n>: <one-line title>

**From alert:** <ID> · **Build:** <name> · **Severity:** <level>
**Label:** Breaks AC-xx | Broken, no criterion | New feature

## What happened
<One paragraph, plain English.>

## Cause
<Two or three sentences.>

## Reproduced
Yes / No. <How, in test mode.>

## Files involved
- `path/to/file`

## The change to make
<Specific enough that any coding agent, or a person, can do it without the diagnosis session.>

## The test
<The test that fails now and should pass after. If "Broken, no criterion", the new criterion to add.>

## Risks
<What else could be affected.>

## QA checklist
<From templates/qa-checklist.md.>

---
This brief must stand alone. The session that carries it out has no memory of the diagnosis.
To fix it: `/fix BRIEF-<n>`, or give this issue to your coding agent.
