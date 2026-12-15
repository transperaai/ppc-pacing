# Procedure: vendor-change

**Trigger:** `/vendor-change <ID>` after the weekly vendor watch, or an error traced to a vendor change.

## Part 1: research (read-only)
1. Read the vendor's notice, changelog or security advisory, and any migration guide.
2. Search the code for everything touching the affected endpoints, fields and library calls.
3. Write a research pack from `templates/research-pack.md`: what changes, when, which builds and criteria are affected, the options, and whether it is an update or a rebuild.
4. For a vendor security advisory: list which of this build's keys are held with that vendor and recommend rotating them.
5. Stop and reply with the pack. End with: "To adapt now, paste: /vendor-change <ID> go".

## Part 2: update (only after "go")
Follow `fix.md` from step 2: branch, test for the changed behaviour, change, regression set, update `registers/dependencies.md`, pull request with QA checklist.
