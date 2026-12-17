import json,re,sys
# Reads the capture from scripts/slack-samples/README.md step 1.
rows=[json.loads(l) for l in open('/tmp/cap.jsonl')]
rich=json.load(open('/tmp/rich.json'))
def txt(r):
    if isinstance(r['res'],dict) and r['res'].get('text'): return r['res']['text']
    return (r['req'] or {}).get('text') or ''
def pick(purpose_re, must=None, longest=False):
    c=[r for r in rows if re.search(purpose_re,r['purpose']) and (must is None or must in txt(r))]
    if not c: raise SystemExit('none for '+purpose_re+' '+str(must))
    return txt(max(c,key=lambda r:len(txt(r))) if longest else c[0])
mon_main=pick(r'summary for Mon', longest=True)
mon_threads=[txt(r) for r in rows if "thread" in r['purpose'] and 'Winners' in txt(r)]
closed_reason=[r for r in rows if r['url'].endswith('/close')][0]['req']
S=[]
def add(group,name,trigger,where,who,text,kind='alert',status='live',thread=None,note=None):
    S.append(dict(n=len(S)+1,group=group,name=name,trigger=trigger,where=where,who=who,text=text,kind=kind,status=status,thread=thread,note=note))
A="Immediate alerts (straight after the 6:00 load, weekends included)"
add(A,"Critical overspend","A channel goes more than 15% over pace, or its forecast passes 110% of budget, on the morning load.","#ppc-pacing, through the alert router","The client's AM",pick(r'^Critical overspend alert',"Aussie Buckets Google Ads") if any('Aussie Buckets Google Ads' in txt(r) for r in rows if r['purpose'].startswith('Critical overspend')) else pick(r'^Critical overspend alert'))
add(A,"Spend stopped","A channel spent nothing yesterday, has budget left and spent in the 3 days before.","#ppc-pacing, through the alert router","The client's AM",pick(r'^Spend stopped alert'))
add(A,"No data","Windsor has no fresh figures for a linked account on the morning load.","#ppc-pacing, through the alert router","The client's AM",pick(r'^No data alert',"more than 30 hours"))
add(A,"Spend with no budget","A channel spends with no budget in HubSpot (including a Paused channel that still spent).","#ppc-pacing, through the alert router","The client's AM",pick(r'^Spend with no budget alert'))
add(A,"Alert closed (reply under the alert)","The app closes an alert it sent: the issue cleared, someone resolved it, or the client was muted.","Reply in the alert's Slack thread","Nobody",f"PPC Pacing: {closed_reason['ref']} closed. {closed_reason['reason']}",kind='closed',thread=1)
add(A,"Reminder after Marked known","An alert marked known is still there on its remind-me day.","#ppc-pacing, through the alert router","The client's AM",[txt(r) for r in rows if r['purpose'].startswith('Reminder') and '1st reminder' in txt(r)][0])
add(A,"Escalated reminder (2nd reminder onwards)","Still not fixed at the 2nd reminder.","#ppc-pacing, through the alert router","The AM and the escalation contacts",[txt(r) for r in rows if r['purpose'].startswith('Reminder') and '2nd reminder' in txt(r)][0])
B="9:00 summary (weekdays)"
add(B,"Weekday summary","9:00 Monday to Friday, figures to yesterday.","#ppc-pacing","Nobody (each AM is tagged in the thread)",rich['main'],kind='message')
first_summary=len(S)
for t in rich['threads']:
    add(B,f"AM thread: {t['am']}","Posted under the summary, one reply per AM with only their clients: attention lines, morning repeats of open critical alerts, KPI alerts.","Reply under the summary","That AM",t['text'],kind='message',thread=first_summary)
add(B,"Monday summary with the weekend recap","9:00 Monday when Settings → Monday weekend recap is on.","#ppc-pacing","Nobody",mon_main,kind='message')
mon=len(S)
add(B,"Monday AM thread with this week's winners","Under the Monday summary; ends with the winners scan.","Reply under the Monday summary","That AM",max(mon_threads,key=len),kind='message',thread=mon)
C="Budget changes from HubSpot (posted straight to #budget-alerts, not through the router)"
add(C,"Big HubSpot change waiting (held)","Someone changes a budget in HubSpot by more than the client's size band allows.","#budget-alerts, posted directly","The client's AM",pick(r'^Held HubSpot change',"*Big HubSpot change waiting*"),kind='message')
add(C,"HubSpot change clashes with a scheduled change","A HubSpot change hits a channel that has a change scheduled in the app.","#budget-alerts, posted directly","The client's AM",pick(r'^Held HubSpot change',"conflicts"),kind='message')
add(C,"Small HubSpot change applied (FYI)","A small HubSpot budget change is applied straight away.","#budget-alerts, posted directly","The client's AM",pick(r'^HubSpot change applied FYI',"Aussie Buckets",longest=True),kind='message')
add(C,"Held change reminder","A held change still waiting after a day.","#budget-alerts, posted directly","AM and escalation contacts",pick(r'^Reminder \d+ for held'),kind='message')
add(C,"Held change escalated at 24 h","Still waiting at 24 hours.","#budget-alerts, posted directly","Escalation contacts and the AM",pick(r'^Escalation for held'),kind='message')
D="System and support"
add(D,"Report a problem (REQ)","Someone sends the one-line Report a problem form (in the app, or from the summary's link).","#ppc-pacing, through the alert router","Nobody",pick(r'^Report a problem'))
add(D,"Emergency cut-off","An Admin types CUT OFF on System health. Shown from a test run in memory only: never run for real.","#ppc-pacing, through the alert router","Nobody",pick(r'^Emergency cut-off'),note="Rendered from an in-memory test run. Never triggered for this review.")
add(D,"Switched back on after the cut-off","An approver switches the app back on.","#ppc-pacing, through the alert router","Nobody",pick(r'switched back on'),note="Rendered from an in-memory test run.")
add(D,"Test alert (System health)","An Admin presses Send a test alert on System health.","#ppc-pacing-test, through the alert router","Nobody",pick(r'^Test alert'))
json.dump(S,open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
print(len(S))
