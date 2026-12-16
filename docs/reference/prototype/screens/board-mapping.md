# Pacing board: prototype vs build

Every column, figure and control on the prototype's pacing board, and where it stands in
the build. **Built** works now on real data. **Placeholder** shows a dashed "Pending" chip
(or a disabled control) naming the ticket that brings it. **Proposed** means no ticket
says to build it yet; the last column says which ticket it should go in (for Austin to
approve before the issues are edited).

| # | Prototype element | Status now | Ticket | Proposed ticket change |
| --- | --- | --- | --- | --- |
| 1 | Title: day, plus load time ("Thursday 10 December, 6:04 am") | Built (day only) | #5 | #9: add the morning load's time to the title |
| 2 | "Data up to Wed 9 Dec" | Built | #5 | none |
| 3 | Pacing / Budgets switch (top right) | Placeholder (Budgets disabled) | #13 | none (#13 already owns the Budgets view) |
| 4 | Status tabs All / Critical / Over / Under / On track, with counts and colour dots | All is built; the other four are placeholders | #9 | none (in #9) |
| 5 | "N KPI alerts" shortcut (filters the board to clients with a KPI alert) | Placeholder | #17 | #17: add the board's KPI alert count and filter |
| 6 | "N budget changes waiting →" link | Placeholder | #14 | #14: add the board link and count |
| 7 | AM filter (All + each AM) | Built | #9 | #9: mark as done in the layout PR |
| 8 | Channel filter | Built | #9 | #9: mark as done in the layout PR |
| 9 | Search clients | Built | none | #9: add it (built in the layout PR) |
| 10 | "N clients" count | Built | #9 | none |
| 11 | Group by Account manager / None, with an AM header row per group | Built (header shows client count) | none | #9: add it, with "N critical · N over · N under" in the group header |
| 12 | Expand all / Collapse all | Built | none | #9: add it (built in the layout PR) |
| 13 | Client rows that open to show channels | Built (all start closed) | #9 | #9: rows needing attention (not on track, or a KPI alert) start open, as in the prototype |
| 14 | Client name · AM first name | Built | #4 | none |
| 15 | Channel logos under the name, each with its pace in the tooltip | Built (tooltip shows data status) | #9 | #9: the tooltip says the channel's pace |
| 16 | Budget-change-waiting icon beside the name | Not shown | none | #14: add it |
| 17 | Flight or Extra tag under the name ("Extra: Black Friday") | Not shown | none | #16: add it |
| 18 | Spent / budget (client and channel), sortable | Built | #5 | none |
| 19 | Pace column: client shows worst channel ("Critical · G −32%"), channel shows its own ("Critical −32%"), "No data" when the feed is out | Placeholder; a feed that isn't up to date shows its status here now | #9 | #9: spell out the client pill wording (worst channel, short name, variance) |
| 20 | Pace "?" legend with the status bands | Not shown | none | #9: add it, reading the thresholds from Settings |
| 21 | Sort by Pace | Placeholder (disabled) | none | #9: add it |
| 22 | Forecast column (client and channel), sortable | Placeholder | #9 | #9: add the board column and sort |
| 23 | Default order: worst first | Not yet (seed order) | none | #9: add it |
| 24 | KPIs column, client row: "KPIs ok", "N KPI alerts" or "No KPIs" | Placeholder | #17 | #17: add the board's client KPI pill |
| 25 | KPIs column, channel rows: each KPI vs target or 4-week average (e.g. "ROAS 2.58× ▲1% vs target") | Placeholder | none | #17: add the board's per-channel KPI chips |
| 26 | Empty states per tab ("No critical clients for Wendlley. Nice.") and Clear filters | Built (one message plus Clear filters) | #9 | #9: per-tab messages with the status tabs |

**Not copied on purpose:** the top bar's global search, data freshness, HubSpot health and
"Viewing as" switch (design system keeps only controls that work; listed in the PR).

**Kept from the build:** the No data notice and pop-up above the board (#5), and the
"Needs setup" tags for deals with no channel (#4).
