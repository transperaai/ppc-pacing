# Every Slack message PPC Pacing sends

Captured from the real code on the seed in test mode (memory only, nothing real triggered). Links point at localhost here; the Slack samples point at the preview. Comment by number.

## Immediate alerts (straight after the 6:00 load, weekends included)

### 1. Critical overspend

- **When:** A channel goes more than 15% over pace, or its forecast passes 110% of budget, on the morning load.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
PPC Pacing (test): Critical overspend: Aussie Buckets Google Ads. Spent $3,200 vs expected $2,709.68 (+18.1%); forecast $6,960.28 of $6,000. · @Shrishti
Since 7:00am · 1 time · Critical
PA-1012 · http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=PA-1012#alert-PA-1012
```/pacing Aussie Buckets```
```

### 2. Spend stopped

- **When:** A channel spent nothing yesterday, has budget left and spent in the 3 days before.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
PPC Pacing (test): Spend stopped: White &amp; Co. Meta. No spend on 14 Dec; $3,610 budget left; spent $192.98 on 13 Dec. · @Sophie
Since 7:00am · 1 time · Critical
PA-1008 · http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?tab=alerts&alert=PA-1008#alert-PA-1008
```/pacing White & Co.```
```

### 3. No data

- **When:** Windsor has no fresh figures for a linked account on the morning load.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
PPC Pacing (test): No data: Aussie Buckets Meta. Windsor's newest figures for account act_1029384756 are for 12 Dec, more than 30 hours old (nothing for 14 Dec). The Meta figures shown are from the last good load (to 14 Dec) and are marked "out of date". Nothing is paced on them until the data is back. · @Shrishti
Since 7:00am · 1 time · High
ND-1012 · http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=ND-1012#alert-ND-1012
```/pacing Aussie Buckets```
```

### 4. Spend with no budget

- **When:** A channel spends with no budget in HubSpot (including a Paused channel that still spent).
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
PPC Pacing (test): Spend with no budget: MUJI TikTok. $80 spent on 14 Dec while TikTok is Paused in HubSpot. · @Wendlley
Since 7:00am · 1 time · High
PA-1013 · http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?tab=alerts&alert=PA-1013#alert-PA-1013
```/pacing MUJI```
```

### 5. Alert closed (reply under the alert)

- **When:** The app closes an alert it sent: the issue cleared, someone resolved it, or the client was muted.
- **Where:** Reply in the alert's Slack thread (under sample 1)
- **Tags:** Nobody

```
PPC Pacing: PA-1012 closed. Cleared on the load to 14 Dec: it's Over +7%.
```

### 6. Reminder after Marked known

- **When:** An alert marked known is still there on its remind-me day.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
:bell: *1st reminder: HubSpot change still waiting* (4 days) · BC-1012 · Aussie Buckets · Google Ads
<@USOPHIEXX> <@UWENDLLEY> <@USHRISHTI> HubSpot changed Google Ads $6,000 → $10,500 (+75%) (by joe@aperitif.agency) and nobody has confirmed it or kept the old value. Pacing is still on $6,000.
http://localhost:3000/budget-changes
```

### 7. Escalated reminder (2nd reminder onwards)

- **When:** Still not fixed at the 2nd reminder.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The AM and the escalation contacts

```
:bell: *2nd reminder: HubSpot change still waiting* (7 days) · BC-1012 · Aussie Buckets · Google Ads
<@USOPHIEXX> <@UWENDLLEY> <@USHRISHTI> HubSpot changed Google Ads $6,000 → $10,500 (+75%) (by joe@aperitif.agency) and nobody has confirmed it or kept the old value. Pacing is still on $6,000.
http://localhost:3000/budget-changes
```

## 9:00 summary (weekdays)

### 8. Weekday summary

- **When:** 9:00 Monday to Friday, figures to yesterday.
- **Where:** #ppc-pacing
- **Tags:** Nobody (each AM is tagged in the thread)

```
*Pacing summary · Tue 15 Dec* · figures to Mon 14 Dec
$2,296.69 spent on Mon 14 Dec.
*5 clients need attention* · Critical 4 · Over 0 · Under 3 · On track 15 (channels) · 3 immediate alerts open
• Aussie Buckets (Shrishti) · Under · Ms −12.5% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001|Open>
• Bargain Car Rentals (Wendlley) · Critical · M forecast 116% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002|Open>
• easyaml.com (Shrishti) · Critical · AI −47.6% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003|Open>
• MUJI (Wendlley) · Critical · M +15.2% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005|Open>
• White & Co. (Sophie) · Under · M −11.8% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006|Open>
*Unmapped accounts (3)*, spend not paced: Bargain Car Rentals NZ (Google Ads 581-990-4410), easyaml.com US (Google Ads 905-114-6620), Harbour Physio (Meta act_7712093345) · <http://localhost:3000/clients/accounts|Link or ignore>
Needs setup in HubSpot (not paced): Leaselab - Bing Ads & ChatGPT Ads
<http://localhost:3000/|Open the pacing board> · Each AM's clients are in the thread. · <http://localhost:3000/report?from=slack|Report a problem>
```

### 9. AM thread: Shrishti

- **When:** Posted under the summary, one reply per AM with only their clients: attention lines, morning repeats of open critical alerts, KPI alerts.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
@Shrishti · your clients: 3 channels need attention · $405.49 spent on Mon
• *easyaml.com* · LinkedIn · Critical −25.8% · spent $402.30 of $1,200, expected $541.94 by 14 Dec · $35 on Mon · PA-1004 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=linkedin|Open>
• *easyaml.com* · ChatGPT · Critical −47.6% · spent $118.40 of $500, expected $225.81 by 14 Dec · $9.28 on Mon · PA-1005 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=chatgpt|Open>
• *Aussie Buckets* · Microsoft · Under −12.5% · spent $395.20 of $1,000, expected $451.61 by 14 Dec · $27.19 on Mon · PA-1001 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?ch=microsoft|Open>
*Still open*, repeated each morning until resolved or marked known:
• PA-1005 · Critical underpacing · easyaml.com ChatGPT: Spent $118.40 vs expected $225.81 (−47.6%); forecast $268 of $500. · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?tab=alerts&alert=PA-1005#alert-PA-1005|Open>
• PA-1004 · Critical underpacing · easyaml.com LinkedIn: Spent $402.30 vs expected $541.94 (−25.8%); forecast $874.12 of $1,200. · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?tab=alerts&alert=PA-1004#alert-PA-1004|Open>
```

### 10. AM thread: Sophie

- **When:** Posted under the summary, one reply per AM with only their clients: attention lines, morning repeats of open critical alerts, KPI alerts.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
@Sophie · your clients: 1 channel needs attention · $443.44 spent on Mon
• *White & Co.* · Meta · Under −11.8% · spent $2,390 of $6,000, expected $2,709.68 by 14 Dec · $0 on Mon · PA-1008 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?ch=meta|Open>
On track: Seeded Pinterest Co., Seeded Reddit Co.
*Still open*, repeated each morning until resolved or marked known:
• PA-1008 · Spend stopped · White & Co. Meta: No spend on 14 Dec; $3,610 budget left; spent $192.98 on 13 Dec. · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?tab=alerts&alert=PA-1008#alert-PA-1008|Open>
```

### 11. AM thread: Wendlley

- **When:** Posted under the summary, one reply per AM with only their clients: attention lines, morning repeats of open critical alerts, KPI alerts.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
@Wendlley · your clients: 3 channels need attention · $1,447.76 spent on Mon
• *Bargain Car Rentals* · Meta · Critical · forecast 116% · spent $3,105.60 of $6,000, expected $2,709.68 by 14 Dec · $270.35 on Mon · PA-1003 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=meta|Open>
• *MUJI* · Meta · Critical +15.2% · spent $2,602.40 of $5,000, expected $2,258.06 by 14 Dec · $232.01 on Mon · PA-1006 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?ch=meta|Open>
• *Bargain Car Rentals* · Google Ads · Under −11.4% · spent $6,000 of $15,000, expected $6,774.19 by 14 Dec · $300 on Mon · PA-1002 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=google_ads|Open>
On track: Leaselab
*Still open*, repeated each morning until resolved or marked known:
• PA-1006 · Critical overspend · MUJI Meta: Spent $2,602.40 vs expected $2,258.06 (+15.2%); forecast $5,762.14 of $5,000. · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?tab=alerts&alert=PA-1006#alert-PA-1006|Open>
• PA-1003 · Critical overspend · Bargain Car Rentals Meta: Forecast $6,972.81 is 116% of the $6,000 budget; spent $3,105.60 vs expected $2,709.68 (+14.6%). · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?tab=alerts&alert=PA-1003#alert-PA-1003|Open>
*Performance (KPI alerts)*
• KP-1013 · KPI alert · CPA · Leaselab Google Ads: CPA $100.00 over the last 7 days vs target $80.00: 25% worse, 2 days in a row (15 conversions). · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000004?tab=alerts&alert=KP-1013#alert-KP-1013|Open>
```

### 12. Monday summary with the weekend recap

- **When:** 9:00 Monday when Settings → Monday weekend recap is on.
- **Where:** #ppc-pacing
- **Tags:** Nobody

```
*Pacing summary · Mon 21 Dec* · figures to Sun 20 Dec
Weekend recap: $5,148.34 spent on Sat 19 Dec and Sun 20 Dec.
*5 clients need attention* · Critical 4 · Over 1 · Under 3 · On track 14 (channels) · 2 immediate alerts open
• Aussie Buckets (Shrishti) · Over · G +11.8% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001|Open>
• Bargain Car Rentals (Wendlley) · Critical · M forecast 116% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002|Open>
• easyaml.com (Shrishti) · Critical · AI −47.5% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003|Open>
• MUJI (Wendlley) · Critical · M forecast 115% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005|Open>
• White & Co. (Sophie) · Under · M −12.3% · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006|Open>
*Unmapped accounts (3)*, spend not paced: Bargain Car Rentals NZ (Google Ads 581-990-4410), easyaml.com US (Google Ads 905-114-6620), Harbour Physio (Meta act_7712093345) · <http://localhost:3000/clients/accounts|Link or ignore>
Needs setup in HubSpot (not paced): Leaselab - Bing Ads & ChatGPT Ads
<http://localhost:3000/|Open the pacing board> · Each AM's clients are in the thread. · <http://localhost:3000/report?from=slack|Report a problem>
```

### 13. Monday AM thread with this week's winners

- **When:** Under the Monday summary; ends with the winners scan.
- **Where:** Reply under the Monday summary (under sample 12)
- **Tags:** That AM

```
@Wendlley · your clients: 3 channels need attention · $3,143.58 spent Sat–Sun
• *Bargain Car Rentals* · Meta · Critical · forecast 116% · spent $4,442.14 of $6,000, expected $3,870.97 by 20 Dec · $447.11 Sat–Sun · PA-1003 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=meta|Open>
• *MUJI* · Meta · Critical · forecast 115% · spent $3,687.51 of $5,000, expected $3,225.81 by 20 Dec · $375.95 Sat–Sun · PA-1006 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?ch=meta|Open>
• *Bargain Car Rentals* · Google Ads · Under −10.2% · spent $8,690.15 of $15,000, expected $9,677.42 by 20 Dec · $915.11 Sat–Sun · PA-1002 · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=google_ads|Open>
On track: Leaselab
*Still open*, repeated each morning until resolved or marked known:
• PA-1006 · Critical overspend · MUJI Meta: Forecast $5,757.27 is 115% of the $5,000 budget; spent $3,687.51 vs expected $3,225.81 (+14.3%). · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?tab=alerts&alert=PA-1006#alert-PA-1006|Open>
• PA-1003 · Critical overspend · Bargain Car Rentals Meta: Forecast $6,967.25 is 116% of the $6,000 budget; spent $4,442.14 vs expected $3,870.97 (+14.8%). · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?tab=alerts&alert=PA-1003#alert-PA-1003|Open>
★ Winners this week (21 Dec scan, 7 Dec to 20 Dec): 4 beating their peers by more than 30% on the main KPI
• Bargain Car Rentals · Meta · Campaign "Retargeting - Quote Abandon": ROAS 2.86×, +80% vs 1.59×, Meta average (2 non-brand campaigns) · 42.3 conv
• Leaselab · Google Ads · Campaign "PMax - EV Leasing": CPA $27.25, +48% vs $52.03, Google Ads average (2 non-brand campaigns) · 30.2 conv
• Bargain Car Rentals · Google Ads · Campaign "Search - Airport Locations": CPA $85.45, +40% vs $142.40, Google Ads average (2 non-brand campaigns) · 24.6 conv
• Bargain Car Rentals · Meta · Ad "Carousel": ROAS 3.16×, +40% vs 2.26×, 1 other ad in “Retargeting - Broad” · 12.9 conv
```

## Budget changes from HubSpot (posted straight to #budget-alerts, not through the router)

### 14. Big HubSpot change waiting (held)

- **When:** Someone changes a budget in HubSpot by more than the client's size band allows.
- **Where:** #budget-alerts, posted directly
- **Tags:** The client's AM

```
:large_orange_circle: *Big HubSpot change waiting* · BC-1012 · Aussie Buckets · Google Ads
<@USHRISHTI> HubSpot changed Google Ads $6,000 → $10,500 (+75%). That's a big change for a medium client, so it's held. Pacing stays on $6,000 until someone confirms it or keeps $6,000 on Budget changes.
http://localhost:3000/budget-changes
```

### 15. HubSpot change clashes with a scheduled change

- **When:** A HubSpot change hits a channel that has a change scheduled in the app.
- **Where:** #budget-alerts, posted directly
- **Tags:** The client's AM

```
:large_orange_circle: *HubSpot change conflicts with a scheduled change* · BC-1012 · White & Co. · Meta
<@USOPHIEXX> HubSpot changed Meta $6,000 → $6,300 (+5%). It clashes with Sophie's change scheduled for Sun 20 Dec ($4,000), so it's held whatever its size: pick which one stands. Pacing stays on $6,000 until someone confirms it or keeps $6,000 on Budget changes.
http://localhost:3000/budget-changes
```

### 16. Small HubSpot change applied (FYI)

- **When:** A small HubSpot budget change is applied straight away.
- **Where:** #budget-alerts, posted directly
- **Tags:** The client's AM

```
:information_source: *HubSpot budget change applied* · Aussie Buckets
<@USHRISHTI> Monthly budget $10,000 → $12,000 (+20%) in HubSpot. A small change, so it's applied: Meta $3,000 → $3,600 (+20%), Microsoft $1,000 → $1,200 (+20%), Google Ads $6,000 → $7,200 (+20%). Pacing uses it from today.
http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001
```

### 17. Held change reminder

- **When:** A held change still waiting after a day.
- **Where:** #budget-alerts, posted directly
- **Tags:** AM and escalation contacts

```
:bell: *1st reminder: HubSpot change still waiting* (4 days) · BC-1012 · Aussie Buckets · Google Ads
<@USOPHIEXX> <@UWENDLLEY> <@USHRISHTI> HubSpot changed Google Ads $6,000 → $10,500 (+75%) (by joe@aperitif.agency) and nobody has confirmed it or kept the old value. Pacing is still on $6,000.
http://localhost:3000/budget-changes
```

### 18. Held change escalated at 24 h

- **When:** Still waiting at 24 hours.
- **Where:** #budget-alerts, posted directly
- **Tags:** Escalation contacts and the AM

```
:rotating_light: *Escalated: HubSpot change waiting 24 h* · BC-1012 · Aussie Buckets · Google Ads
<@USOPHIEXX> <@UWENDLLEY> <@USHRISHTI> HubSpot changed Google Ads $6,000 → $10,500 (+75%) (by joe@aperitif.agency) and nobody has confirmed it or kept the old value. Pacing is still on $6,000.
http://localhost:3000/budget-changes
```

## System and support

### 19. Report a problem (REQ)

- **When:** Someone sends the one-line Report a problem form (in the app, or from the summary's link).
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody

```
PPC Pacing (test): Problem reported by Shrishti on Aussie Buckets (/clients/5eed0000-0000-4000-8000-000000000001): “numbers look off” · 15 Dec, 7:00am · version local · 1 recent error: GET /api/kpis answered 500
Since 7:00am · 1 time · Medium
REQ-0001 · https://app.test/clients/5eed0000-0000-4000-8000-000000000001
```/diagnose REQ-0001```
```

### 20. Emergency cut-off

- **When:** An Admin types CUT OFF on System health. Shown from a test run in memory only: never run for real.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody
- **Note:** Rendered from an in-memory test run. Never triggered for this review.

```
PPC Pacing (test): Emergency cut-off: PPC Pacing is paused by Austin. Everyone is signed out; only joe@aperitif.agency can switch it back on.
Since 7:00am · 1 time · Critical
CUT-1215-0700 · http://localhost:3000/paused
```/incident CUT-1215-0700```
```

### 21. Switched back on after the cut-off

- **When:** An approver switches the app back on.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody
- **Note:** Rendered from an in-memory test run.

```
PPC Pacing (test): PPC Pacing is switched back on by Joe after the emergency cut-off. Everyone signs in again.
Since 7:00am · 1 time · Critical
ON-1215-0700 · http://localhost:3000/paused
```/incident ON-1215-0700```
```

### 22. Test alert (System health)

- **When:** An Admin presses Send a test alert on System health.
- **Where:** #ppc-pacing-test, through the alert router
- **Tags:** Nobody

```
PPC Pacing (test): Test alert. Critical overspend: Aussie Buckets Google Ads is 18.1% over pace ($3,200 spent, $2,709.68 expected to 14 Dec)
Since 7:00am · 1 time · Critical
PA-TEST · http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001
```/pacing Aussie Buckets```
```

## Not sent yet

### 23. Daily maintenance checks

- **Status:** In PR 60 (ticket #24), not merged yet
- **What it will say:** Daily checks: <first problem> (or: Daily checks found N problems: <first>, and N−1 more), in the four-line router layout with /diagnose and an Open Claude Code link.

### 24. Weekly maintenance checks and the smoke test

- **Status:** In PR 60 (ticket #24), not merged yet
- **What it will say:** Vendor feeds, security advisories and the smoke test result, same layout.

### 25. Sentry error (ERR) and the watchdog (SEC)

- **Status:** Ticket #25, not built
- **What it will say:** The router already lays them out (ERR ends with /diagnose, SEC with /incident, both with Open Claude Code).

### 26. Slack commands (/pacing) and their replies

- **Status:** Tickets #20 and #21, not built
- **What it will say:** Every alert already ends with /pacing <client>, which does nothing until #20.
