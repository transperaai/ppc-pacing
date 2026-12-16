# Client page: prototype vs build

Every part of the prototype's client page and where it stands in the build. **Built** works
now on real data. **Placeholder** shows a dashed "Pending" chip, or a greyed-out button or
tab, whose tooltip names the ticket that brings it. **Proposed** means no ticket spells it
out yet; the last column says which ticket it should go in (for Austin to approve before
the issues are edited).

Covers the header, the four headline tiles, the tab bar, and the Plan & pacing, Campaigns
and Activity tabs. Ticket edits approved by Austin 16 Dec and made on the issues.

## Header

| # | Prototype element | Status now | Ticket | Proposed ticket change |
| --- | --- | --- | --- | --- |
| 1 | Breadcrumb "Pacing board / client" | Built | #4 | none |
| 2 | Client name | Built | #4 | none |
| 3 | Pace pill beside the name (worst channel, e.g. "Over · M +8%") | Placeholder | #9 | #9: add it, same wording as the board's client pill |
| 4 | "N open alerts" pill beside the name | Built (opens Activity) | #10 | none |
| 5 | AM · size band · HubSpot record | Built (HubSpot number as text) | #4 | #4: make the HubSpot number a link to the company in HubSpot |
| 6 | "Locked / Flexible split" badge | Not shown | #13 | #13: add the badge to the header |
| 7 | "Pilot client" badge | Not shown | none | Leave out: the pilot is test mode in the build |
| 8 | Flight planner button | Placeholder (greyed out) | #16 | none |
| 9 | Edit budget button (primary) | Placeholder (greyed out) | #13 | none |
| 10 | "Things need attention" banner: big HubSpot change waiting (Confirm), HubSpot write failed (Retry), flights no longer add up (Re-spread) | Not shown | #14, #13, #16 | #14, #13, #16: each adds its line to the banner |

## Headline tiles

| # | Prototype element | Status now | Ticket | Proposed ticket change |
| --- | --- | --- | --- | --- |
| 11 | Spent / budget, month to date | Built | #5 | none |
| 12 | Overall pace (status and variance, "Expected by today $X") | Placeholder | #9 | #9: add the tile |
| 13 | Month-end forecast ("$11.9k of $12,000", heading over / under / on track by 31 Dec) | Placeholder (budget shown) | #9 | #9: add the tile and its three messages |
| 14 | Main KPI (value, target and change) | Placeholder | #17 | #17: add the tile |

## Tabs

| # | Prototype element | Status now | Ticket | Proposed ticket change |
| --- | --- | --- | --- | --- |
| 15 | Tabs in one card, each with an icon | Built | #4 | none |
| 16 | Plan & pacing | Built (see below) | #9 | none |
| 17 | Campaigns: a tab per channel; its daily budgets (needed vs active); a card per campaign with spend this month, budget in platform, suggested daily and its figures, opening to ad groups or ad sets; Expand all; channel total | Built; needed and suggested budgets are placeholders | #5, #19 | #19: channel picker and suggestions, per the prototype |
| 18 | KPIs | Placeholder (greyed out) | #17 | #17: add the client KPIs tab per the prototype |
| 19 | Activity with open-alert count ("Needs attention" then "What has happened", grouped by day) | Built; Mark known and Resolve greyed out | #2, #10 | #10: Needs attention list (Mark known, Resolve); count = open alerts |
| 20 | Settings (this client's overrides, grouped) | Placeholder (greyed out) | #22 | none (#22 owns it) |

## Plan & pacing tab

| # | Prototype element | Status now | Ticket | Proposed ticket change |
| --- | --- | --- | --- | --- |
| 21 | Budget split: monthly budget, "Fully allocated" / "$X left" / "$X over-allocated" | Built | #4 | none |
| 22 | Budget split bar and legend (channel, amount, share) | Built | #4 | none |
| 23 | Edit budget button on the split | Placeholder (greyed out) | #13 | none |
| 24 | Channel block: channel and budget | Built | #4 | none |
| 25 | Channel block: pace pill | Placeholder; a channel with no data shows its data status | #9 | none |
| 26 | Channel block: forecast | Placeholder | #9 | none |
| 27 | Channel block: "Keep at / Raise to ~$X/day" | Placeholder | #9 | #9: add the daily suggestion (spend needed per day to land on budget) |
| 28 | Channel block: "now ~$X/day" | Built (last 7 days' average, to the nearest $5) | #5 | none |
| 29 | Channel block: spend bar | Built (grey until pace colours it) | #9 | #9: bar coloured by pace |
| 30 | Channel block: "Plan for today $X" tick and "$X ahead of / behind plan" | Placeholder | #9 | #9: add both |
| 31 | Channel block: one bar per flight or Extra, with Total | Not shown | #16 | #16: add the per-part bars |
| 32 | Channel block: KPI chips vs target | Placeholder | #17 | #17: add the chips |
| 33 | Clicking a block shows that channel in the trend ("Showing in trend") | Not shown | #9 | #9: with the chart |
| 34 | Spend trend chart: channel tabs with pace dots, a one-line finding, plan, spend and forecast lines, budget line, Today, "Went over pace" marker, Extras lane, hover figures | Placeholder | #9 | #9: add the chart per the prototype (Extras lane with #16) |

**Kept from the build (departures):** Mute alerts beside Flight planner and Edit budget
(#4); the "Active" status beside the name (#4); the open No data alerts above Budget split
(#5); a folded "From HubSpot" section at the foot of Plan & pacing with each deal as HubSpot
holds it, the company record and the waiting-for-data steps (#4); and the Windsor figures
(yesterday, month to date, daily budgets in the platform, reloaded) moved to the top of each
channel on Campaigns (#5, #6).
