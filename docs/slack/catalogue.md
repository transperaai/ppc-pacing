# Every Slack message PPC Pacing sends

Captured from the real code on the seed in test mode (memory only, nothing real triggered). Links point at localhost here; the Slack samples point at the preview. Comment by number.

## Immediate alerts (straight after the 6:00 load, weekends included)

### 1. Critical overspend

- **When:** A channel goes more than 15% over pace, or its forecast passes 110% of budget, on the morning load.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🔴 *Critical overspend · Aussie Buckets · Google Ads*
@Shrishti

*18.1% over pace*
Spent yesterday: *$193.95*
Spent this month: *$3,200* · expected $2,709.68 by now
Month-end forecast: *$6,960.28* of the $6,000 budget (116%)

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=PA-1012#alert-PA-1012|Open in PPC Pacing> · <https://ads.google.com/aw/overview|Open in Google Ads (412-873-1190)> · PA-1012 · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

### 2. Spend stopped

- **When:** A channel spent nothing yesterday, has budget left and spent in the 3 days before.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🔴 *Spend stopped · White &amp; Co. · Meta*
@Sophie

*No spend yesterday*, with $3,610 of the budget left
Spent the day before: $192.98
Spent this month: *$2,390* of $6,000
Month-end forecast at this rate: *$2,390* of $6,000 (40%)

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?tab=alerts&alert=PA-1008#alert-PA-1008|Open in PPC Pacing> · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=6047382910|Open in Meta> · PA-1008 · since 7:00am
`/pacing White & Co.` · enter to see client's pacing on every channel
```

### 3. No data

- **When:** Windsor has no fresh figures for a linked account on the morning load.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🟠 *No data · Aussie Buckets · Meta*
@Shrishti

Windsor's newest figures for account act_1029384756 are for 12 Dec, more than 30 hours old (nothing for 14 Dec).
The app shows the last good figures, marked out of date, and won't judge pacing until the data is back.

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=ND-1012#alert-ND-1012|Open in PPC Pacing> · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1029384756|Open in Meta> · ND-1012 · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

### 4. Spending while paused, or with no budget

- **When:** A channel spends while Paused in HubSpot, or spends with no budget in HubSpot.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM
- **Note:** The no-budget version says: Spending with no budget… Add this month's budget in HubSpot.

```
🧪 🟠 *Spending while paused · MUJI · TikTok*
@Wendlley

The account spent *$80* yesterday, but TikTok is Paused in HubSpot.
Check whether it should be active. If it should, set it to Active with a budget in HubSpot. If not, pause the ads.

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?tab=alerts&alert=PA-1013#alert-PA-1013|Open in PPC Pacing> · <https://ads.tiktok.com/i18n/manage/campaign?aadvid=7301855302167|Open in TikTok> · PA-1013 · since 7:00am
`/pacing MUJI` · enter to see client's pacing on every channel
```

### 5. Alert closed (reply under the alert)

- **When:** The app closes an alert it sent: the issue cleared, someone resolved it, or the client was muted. Settings → Slack → Reply when an alert closes can switch these off.
- **Where:** Reply in the alert's Slack thread (under sample 1)
- **Tags:** Nobody

```
🟢 *Closed* · Cleared on the load to 14 Dec: it's Over +7%.
```

### 6. Reminder after Marked known

- **When:** An alert marked known is still there on its remind-me day.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🔔 *Reminder: still critical overspend · Aussie Buckets · Google Ads*
@Shrishti

Marked known by Shrishti on 14 Dec: "Client approved a push week". It's still there.
Resolve it, or mark it known again with a new check-back date.

Spent yesterday: *$193.95*
Spent this month: *$3,200* · expected $2,709.68 by now
Month-end forecast: *$6,960.28* of the $6,000 budget (116%)

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=PA-1012#alert-PA-1012|Open in PPC Pacing> · <https://ads.google.com/aw/overview|Open in Google Ads (412-873-1190)> · PA-1012 · since 15 Dec, 11:01am · 2 times
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

### 7. Escalated reminder (2nd reminder onwards)

- **When:** Still not fixed at the 2nd reminder.
- **Where:** #ppc-pacing, through the alert router; the escalation contacts get a private message
- **Tags:** The AM in the channel; escalation contacts privately

```
🧪 🚨 *Escalated: still critical overspend after 2 reminders · Aussie Buckets · Google Ads*
@Shrishti

Marked known by Shrishti on 15 Dec: "Waiting on the client". It's still there.
Resolve it, or mark it known again with a new check-back date.

Spent yesterday: *$193.95*
Spent this month: *$3,200* · expected $2,709.68 by now
Month-end forecast: *$6,960.28* of the $6,000 budget (116%)

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=PA-1012#alert-PA-1012|Open in PPC Pacing> · <https://ads.google.com/aw/overview|Open in Google Ads (412-873-1190)> · PA-1012 · since 15 Dec, 11:01am · 3 times
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

Private message to the escalation contacts:

```
🚨 *Escalated to you:* Aussie Buckets Google Ads is still critical overspend after 2 reminders.
<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?tab=alerts&alert=PA-1012#alert-PA-1012|Open in PPC Pacing>
```

## 9:00 summary (weekdays)

### 8. Weekday summary

- **When:** 9:00 Monday to Friday, figures to yesterday.
- **Where:** #ppc-pacing
- **Tags:** Nobody (each AM is tagged in the thread)

```
📊 *Pacing check · Tue 15 Dec*, figures to Mon 14 Dec
<http://localhost:3000/|Open the pacing board> · <http://localhost:3000/report?from=slack|Report a problem>

Spent yesterday: *$2,296.69*
🔴 4 critical · 🟡 3 over or under · 🟢 15 on track
📉 1 KPI alert (CPA) · in the AM threads
───────────────
*Google Ads*
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=google_ads|Bargain Car Rentals> — $6,000 / $15,000, −11.4% · Wendlley
───────────────
*Meta*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=meta|Bargain Car Rentals> — $3,105.60 / $6,000, forecast 116% · Wendlley
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?ch=meta|MUJI> — $2,602.40 / $5,000, +15.2% · Wendlley
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?ch=meta|White & Co.> — $2,390 / $6,000, −11.8% · Sophie
───────────────
*Microsoft*
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?ch=microsoft|Aussie Buckets> — $395.20 / $1,000, −12.5% · Shrishti
───────────────
*LinkedIn*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=linkedin|easyaml.com> — $402.30 / $1,200, −25.8% · Shrishti
───────────────
*ChatGPT*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=chatgpt|easyaml.com> — $118.40 / $500, −47.6% · Shrishti
───────────────
⚠️ *Needs fixing*
• 3 Windsor accounts aren't linked, so the spend isn't paced: Bargain Car Rentals NZ (Google Ads 581-990-4410), easyaml.com US (Google Ads 905-114-6620), Harbour Physio (Meta act_7712093345) · <http://localhost:3000/clients/accounts|Link or ignore>
• Needs setting up in HubSpot (not paced): Leaselab - Bing Ads & ChatGPT Ads
───────────────
<http://localhost:3000/|Open the pacing board> · <http://localhost:3000/report?from=slack|Report a problem>
👇 Each AM's own clients are in the thread
```

### 9. AM thread: Shrishti

- **When:** Posted under the summary, one reply per AM with only their clients.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
👋 @Shrishti · *your clients today*
🔴 2 critical · 🟡 1 over or under · 🟢 5 on track
Spent yesterday: *$405.49*
───────────────
*easyaml.com* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003|Open client>

🔴 *LinkedIn* · 25.8% under pace
Spent yesterday $35 · month $402.30 of $1,200 · forecast $874
Critical underpacing alert open since 14 Dec, repeats each morning · <https://www.linkedin.com/campaignmanager/accounts/508812374/campaigns|Open in LinkedIn>

🔴 *ChatGPT* · 47.6% under pace
Spent yesterday $9.28 · month $118.40 of $500 · forecast $268
Critical underpacing alert open since 14 Dec, repeats each morning

🟢 Google Ads, Meta, Microsoft on track
───────────────
*Aussie Buckets* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001|Open client>

🟡 *Microsoft* · 12.5% under pace
Spent yesterday $27.19 · month $395.20 of $1,000 · forecast $876
<https://ui.ads.microsoft.com/campaign/vnext/campaigns?aid=013572468|Open in Microsoft Ads>

🟢 Google Ads, Meta on track
```

### 10. AM thread: Sophie

- **When:** Posted under the summary, one reply per AM with only their clients.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
👋 @Sophie · *your clients today*
🟡 1 over or under · 🟢 3 on track
Spent yesterday: *$443.44*
───────────────
*White & Co.* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006|Open client>

🟡 *Meta* · 11.8% under pace
Spent yesterday $0 · month $2,390 of $6,000 · forecast $5,040
Spend stopped alert open since 14 Dec, repeats each morning · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=6047382910|Open in Meta>

🟢 Google Ads on track
───────────────
🟢 Seeded Pinterest Co., Seeded Reddit Co. on track
```

### 11. AM thread: Wendlley

- **When:** Posted under the summary, one reply per AM with only their clients.
- **Where:** Reply under the summary (under sample 8)
- **Tags:** That AM

```
👋 @Wendlley · *your clients today*
🔴 2 critical · 🟡 1 over or under · 🟢 7 on track · 📉 1 KPI alert
Spent yesterday: *$1,447.76*
───────────────
*Bargain Car Rentals* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002|Open client>

🔴 *Meta* · forecast 116% of budget
Spent yesterday $270.35 · month $3,105.60 of $6,000 · forecast $6,973
Critical overspend alert open since 14 Dec, repeats each morning · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=2048193657|Open in Meta>

🟡 *Google Ads* · 11.4% under pace
Spent yesterday $300 · month $6,000 of $15,000 · forecast $12,894
<https://ads.google.com/aw/overview|Open in Google Ads (581-204-3367)>

🟢 TikTok on track
───────────────
*MUJI* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005|Open client>

🔴 *Meta* · 15.2% over pace
Spent yesterday $232.01 · month $2,602.40 of $5,000 · forecast $5,762
Critical overspend alert open since 14 Dec, repeats each morning · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=5038271946|Open in Meta>

🟢 TikTok, Google Ads on track
───────────────
*Leaselab* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000004|Open client>

📉 *Google Ads KPI* · CPA $100.00 over the last 7 days vs target $80.00: 25% worse, 2 days in a row (15 conversions). · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000004?tab=alerts&alert=KP-1013#alert-KP-1013|Open>

🟢 Google Ads, Meta, Microsoft, ChatGPT on track
```

### 12. Monday summary with the weekend recap

- **When:** 9:00 Monday when Settings → Monday weekend recap is on.
- **Where:** #ppc-pacing
- **Tags:** Nobody

```
📊 *Pacing check · Mon 21 Dec* · weekend recap, figures to Sun 20 Dec
<http://localhost:3000/|Open the pacing board> · <http://localhost:3000/report?from=slack|Report a problem>

Spent over the weekend: *$5,148.34* (Sat $2,540.63 · Sun $2,607.71)
🔴 4 critical · 🟡 4 over or under · 🟢 14 on track
★ winners this week · in the AM threads
───────────────
*Google Ads*
🟡 Over
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?ch=google_ads|Aussie Buckets> — $4,329.26 / $6,000, +11.8% · Shrishti
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=google_ads|Bargain Car Rentals> — $8,690.15 / $15,000, −10.2% · Wendlley
───────────────
*Meta*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002?ch=meta|Bargain Car Rentals> — $4,442.14 / $6,000, forecast 116% · Wendlley
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005?ch=meta|MUJI> — $3,687.51 / $5,000, forecast 115% · Wendlley
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000006?ch=meta|White & Co.> — $3,396.06 / $6,000, −12.3% · Sophie
───────────────
*Microsoft*
🟡 Under
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001?ch=microsoft|Aussie Buckets> — $569.57 / $1,000, −11.7% · Shrishti
───────────────
*LinkedIn*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=linkedin|easyaml.com> — $575.50 / $1,200, −25.7% · Shrishti
───────────────
*ChatGPT*
🔴 Critical
• <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000003?ch=chatgpt|easyaml.com> — $169.36 / $500, −47.5% · Shrishti
───────────────
⚠️ *Needs fixing*
• 3 Windsor accounts aren't linked, so the spend isn't paced: Bargain Car Rentals NZ (Google Ads 581-990-4410), easyaml.com US (Google Ads 905-114-6620), Harbour Physio (Meta act_7712093345) · <http://localhost:3000/clients/accounts|Link or ignore>
• Needs setting up in HubSpot (not paced): Leaselab - Bing Ads & ChatGPT Ads
───────────────
<http://localhost:3000/|Open the pacing board> · <http://localhost:3000/report?from=slack|Report a problem>
👇 Each AM's own clients and winners are in the thread
```

### 13. Monday AM thread with this week's winners

- **When:** Under the Monday summary; ends with the winners scan.
- **Where:** Reply under the Monday summary (under sample 12)
- **Tags:** That AM

```
👋 @Wendlley · *your clients this weekend*
🔴 2 critical · 🟡 1 over or under · 🟢 7 on track · ★ winners
Spent over the weekend: *$3,143.58*
───────────────
*Bargain Car Rentals* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000002|Open client>

🔴 *Meta* · forecast 116% of budget
Spent Sat–Sun $447.11 · month $4,442.14 of $6,000 · forecast $6,967
Critical overspend alert open since 14 Dec, repeats each morning · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=2048193657|Open in Meta>

🟡 *Google Ads* · 10.2% under pace
Spent Sat–Sun $915.11 · month $8,690.15 of $15,000 · forecast $13,389
<https://ads.google.com/aw/overview|Open in Google Ads (581-204-3367)>

🟢 TikTok on track
───────────────
*MUJI* · <http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000005|Open client>

🔴 *Meta* · forecast 115% of budget
Spent Sat–Sun $375.95 · month $3,687.51 of $5,000 · forecast $5,757
Critical overspend alert open since 14 Dec, repeats each morning · <https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=5038271946|Open in Meta>

🟢 TikTok, Google Ads on track
───────────────
🟢 Leaselab on track
───────────────
★ Winners this week (21 Dec scan, 7 Dec to 20 Dec): 4 beating their peers by more than 30% on the main KPI
• Bargain Car Rentals · Meta · Campaign "Retargeting - Quote Abandon": ROAS 2.86×, +80% vs 1.59×, Meta average (2 non-brand campaigns) · 42.3 conv
• Leaselab · Google Ads · Campaign "PMax - EV Leasing": CPA $27.25, +48% vs $52.03, Google Ads average (2 non-brand campaigns) · 30.2 conv
• Bargain Car Rentals · Google Ads · Campaign "Search - Airport Locations": CPA $85.45, +40% vs $142.40, Google Ads average (2 non-brand campaigns) · 24.6 conv
• Bargain Car Rentals · Meta · Ad "Carousel": ROAS 3.16×, +40% vs 2.26×, 1 other ad in “Retargeting - Broad” · 12.9 conv
```

## Budget changes from HubSpot

### 14. Big HubSpot change waiting (held)

- **When:** Someone changes a budget in HubSpot by more than the client's size band allows.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🟠 *Big HubSpot budget change waiting · Aussie Buckets · Google Ads*
<@USHRISHTI>

HubSpot changed the budget *$6,000 → $10,500 (+75%)*, by joe@aperitif.agency.
That's a big change for a medium client, so it's held. Pacing stays on $6,000 until someone confirms it or keeps the old amount.

💡 Next time, change budgets in PPC Pacing (Edit budget). It updates HubSpot for you and nothing waits.

<http://localhost:3000/budget-changes|Confirm or keep in PPC Pacing> · BC-1012 · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

### 15. HubSpot change clashes with a scheduled change

- **When:** A HubSpot change hits a channel that has a change scheduled in the app.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🟠 *HubSpot change clashes with a scheduled change · White &amp; Co. · Meta*
<@USOPHIEXX>

HubSpot changed the budget *$6,000 → $6,300 (+5%)*, by joe@aperitif.agency.
It clashes with Sophie's change scheduled for Sun 20 Dec ($4,000), so it's held whatever its size: pick which one stands. Pacing stays on $6,000 until someone confirms it or keeps the old amount.

💡 Next time, change budgets in PPC Pacing (Edit budget). It updates HubSpot for you and nothing waits.

<http://localhost:3000/budget-changes|Confirm or keep in PPC Pacing> · BC-1012 · since 7:00am
`/pacing White & Co.` · enter to see client's pacing on every channel
```

### 16. Small HubSpot change applied (FYI)

- **When:** A small HubSpot budget change is applied straight away. Settings → Slack → Post small HubSpot changes can switch these off.
- **Where:** #ppc-pacing
- **Tags:** The client's AM

```
🧪 🟢 *HubSpot budget change applied* · Aussie Buckets
<@USHRISHTI>

Monthly budget $10,000 → $12,000 (+20%) in HubSpot. A small change, so it's applied and pacing uses it from today.
Split across the channels: Meta $3,600 · Microsoft $1,200 · Google Ads $7,200.

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001|Open in PPC Pacing>
```

### 17. Held change reminder

- **When:** A held change still waiting, every 3 days after the escalation.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** The client's AM

```
🧪 🔔 *Still waiting 4 days: HubSpot budget change · Aussie Buckets · Google Ads*
<@USHRISHTI>

HubSpot changed the budget *$6,000 → $10,500 (+75%)*, by joe@aperitif.agency, and nobody has confirmed it or kept the old amount.
Pacing is still on $6,000.

<http://localhost:3000/budget-changes|Confirm or keep in PPC Pacing> · BC-1012-R1 · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

### 18. Held change escalated at 24 h

- **When:** Still waiting at 24 hours.
- **Where:** #ppc-pacing, through the alert router; the escalation contacts get a private message
- **Tags:** The AM in the channel; escalation contacts privately

```
🧪 🚨 *Escalated: HubSpot change waiting 24 h · Aussie Buckets · Google Ads*
<@USHRISHTI>

HubSpot changed the budget *$6,000 → $10,500 (+75%)*, by joe@aperitif.agency, and nobody has confirmed it or kept the old amount.
Pacing is still on $6,000.

<http://localhost:3000/budget-changes|Confirm or keep in PPC Pacing> · BC-1012-ESC · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
```

Private message to the escalation contacts:

```
🚨 *Escalated to you:* a HubSpot budget change for Aussie Buckets · Google Ads ($6,000 → $10,500 (+75%)) has waited 24 h with nobody confirming it.
<http://localhost:3000/budget-changes|Confirm or keep in PPC Pacing>
```

## System and support

### 19. Report a problem (REQ)

- **When:** Someone sends the one-line Report a problem form (in the app, or from the summary's link).
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody

```
🧪 🟡 *Problem reported · REQ-0001*

Shrishti on *Aussie Buckets*: "numbers look off"
15 Dec, 7:00am · 1 recent error: GET /api/kpis answered 500

<https://app.test/clients/5eed0000-0000-4000-8000-000000000001|Open the page they were on> · <http://localhost:3000/system-health|Open in System health> · REQ-0001 · since 7:00am
`/diagnose REQ-0001` · paste into Claude Code to look into it
```

### 20. Emergency cut-off

- **When:** An Admin types CUT OFF on System health. Shown from a test run in memory only: never run for real.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody
- **Note:** Rendered from an in-memory test run. Never triggered for this review.

```
🚨 *Emergency cut-off: PPC Pacing is paused*

Cut off by Austin at 7:00am.
Everyone is signed out, and only Joe can switch it back on.

<http://localhost:3000/system-health|Open System health> · CUT-1215-0700 · since 7:00am
`/incident CUT-1215-0700` · paste into Claude Code to start the incident steps
```

### 21. Switched back on after the cut-off

- **When:** An approver switches the app back on.
- **Where:** #ppc-pacing, through the alert router
- **Tags:** Nobody
- **Note:** Rendered from an in-memory test run.

```
🟢 *PPC Pacing is back on*

Switched on by Joe at 7:00am after the cut-off. Everyone needs to sign in again.

<http://localhost:3000/|Open PPC Pacing> · ON-1215-0700 · since 7:00am
`/incident ON-1215-0700` · paste into Claude Code to write up what happened
```

### 22. Test alert (System health)

- **When:** An Admin presses Send a test alert on System health.
- **Where:** #ppc-pacing-test, through the alert router
- **Tags:** Nobody

```
🧪 🔴 *Test alert · Critical overspend · Aussie Buckets · Google Ads*

_This is what a critical overspend looks like._
*18.1% over pace*
Spent yesterday: *$412.50*
Spent this month: *$3,200* · expected $2,709.68 by now
Month-end forecast: *$6,960.28* of the $6,000 budget (116%)

<http://localhost:3000/clients/5eed0000-0000-4000-8000-000000000001|Open in PPC Pacing> · <https://ads.google.com/aw/overview|Open in Google Ads> · PA-TEST · since 7:00am
`/pacing Aussie Buckets` · enter to see client's pacing on every channel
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

### 26. Slack commands (/pacing, /performance) and their replies

- **Status:** Built in #20 (merged); not part of this review
- **What it will say:** Replies only the person who typed the command sees. Every alert ends with /pacing <client> and what it does.
