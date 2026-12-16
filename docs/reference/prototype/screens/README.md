# Prototype screens: the layout spec

Austin arranged these screens on purpose. Every app screen copies the matching prototype screen's placement and arrangement, built from the design system (`docs/design-system.md`, "Layout comes from the prototype"). These shots are the reference: 1440 × 1000, light theme, the prototype's sample data. Re-take them with `node docs/reference/prototype/screens/capture.js` if the prototype changes.

For a PR walkthrough, put each built screen next to its reference:

```
python3 docs/reference/prototype/screens/side-by-side.py /tmp/app-team.png team docs/qa/<ticket>/team-vs-prototype.png
```

## Screen map

| App screen (route) | Prototype shot | Prototype source | Built by |
| --- | --- | --- | --- |
| Pacing board (`/`) | `board.png`, `board-budgets.png` | `26-board.js`, `39-budget-view.js` | #9 (Budgets view: #13) |
| Budget changes | `budget-changes.png` | `37-budget-changes.js` (route registered in `26-board.js`) | #14 |
| Winners | `winners.png` | `38-winners.js` | #18 |
| KPI targets | `kpi-targets.png` | `40-kpi-page.js` | #17 |
| Alerts log | `alerts-log.png` | `44-alerts-log.js` | #10 |
| Change log (`/change-log`) | `change-log.png` | `09-changelog.js` | #2 |
| Settings (`/settings`) | `settings.png` | `42-settings-v2.js` | #2, #22 |
| Team (`/team`) | `team.png` | `43-team.js` | #1, #22 |
| Clients (`/clients`) | `clients.png`, `clients-ad-accounts.png`, `clients-budget-import.png` | `46-clients.js`, `47-new-client.js`, `49-archive.js` | #4 (Ad accounts: #8; import: #26) |
| Client page (`/clients/[id]`) | `client-plan-and-pacing.png`, `client-campaigns.png`, `client-kpis.png`, `client-activity.png`, `client-settings.png` | `07-client.js`, `28-client-tabs.js` … `33`, `34-flight-planner.js`, `35-edit-budget.js` | #4, #9, #13, #16, #17, #19, #22 |
| System health (`/system-health`) | `system-health.png` (filler: **don't match**) | `16-health-notes.js` | #23 designs it from the build (Austin, 16 Dec 2026) |

What every screen takes from its shot: the page header (context line, title, description, actions on the right), the order of the blocks down the page, which controls sit in the toolbar and on which side, the tabs and their counts, the table columns in order and what each cell holds, the row's action at the end, and which pop-ups exist. What it never takes: the prototype's colours, fonts, icon set or CSS.

Prototype-only, never built: Slack preview, Prototype notes, the top bar's role switcher and "Viewing as" picker, Reset demo data.
