import json,re,sys
# Reads the capture from scripts/slack-samples/README.md step 1 and picks one of each message,
# numbered as in the Slack review of 18 Dec (issue #61).
rows=[json.loads(l) for l in open('/tmp/cap.jsonl')]
rich=json.load(open('/tmp/rich.json'))
def render(q):
    # A live router call (the cut-off runs live only in memory): lay it out as the router's formatAlert does.
    l=q['layout']; foot=' · '.join([f"<{x['url']}|{x['text']}>" for x in l.get('links',[])]+[q['ref'],'since 7:00am'])
    cmd=f"`{q['command']}`"+(f" · {l['commandHint']}" if l.get('commandHint') else '')
    return '\n'.join([f"{l['icon']} *{q['title']}*",'',l['body'],'',foot,cmd])
def txt(r):
    if isinstance(r['res'],dict) and r['res'].get('text'): return r['res']['text']
    q=r['req'] or {}
    if q.get('layout') and q.get('title'): return render(q)
    return q.get('text') or ''
def pick(purpose_re, must=None, longest=False, url=None):
    c=[r for r in rows if re.search(purpose_re,r['purpose']) and (must is None or must in txt(r)) and (url is None or r['url'].endswith(url))]
    if not c: raise SystemExit('none for '+purpose_re+' '+str(must))
    return txt(max(c,key=lambda r:len(txt(r))) if longest else c[0])
def dm(purpose_re):
    c=[r for r in rows if r['url'].endswith('/dm') and re.search(purpose_re,r['purpose'])]
    return {'users':c[0]['req']['users'],'text':c[0]['req']['text']} if c else None
closed=[r for r in rows if r['url'].endswith('/close') and r['req'].get('reason')][0]['req']
S=[]
def add(group,name,trigger,where,who,text,kind='alert',thread=None,note=None,dm=None):
    S.append(dict(n=len(S)+1,group=group,name=name,trigger=trigger,where=where,who=who,text=text,kind=kind,status='live',thread=thread,note=note,dm=dm))
R="#ppc-pacing, through the alert router"
A="Immediate alerts (straight after the 6:00 load, weekends included)"
add(A,"Critical overspend","A channel goes more than 15% over pace, or its forecast passes 110% of budget, on the morning load.",R,"The client's AM",pick(r'^Critical overspend alert',"Aussie Buckets · Google Ads"))
add(A,"Spend stopped","A channel spent nothing yesterday, has budget left and spent in the 3 days before.",R,"The client's AM",pick(r'^Spend stopped alert'))
add(A,"No data","Windsor has no fresh figures for a linked account on the morning load.",R,"The client's AM",pick(r'^No data alert',"30 hours"))
add(A,"Spending while paused, or with no budget","A channel spends while Paused in HubSpot, or spends with no budget in HubSpot.",R,"The client's AM",pick(r'^Spend with no budget alert',"Spending while paused"),note="The no-budget version says: Spending with no budget… Add this month's budget in HubSpot.")
add(A,"Alert closed (reply under the alert)","The app closes an alert it sent: the issue cleared, someone resolved it, or the client was muted. Settings → Slack → Reply when an alert closes can switch these off.","Reply in the alert's Slack thread","Nobody",f"🟢 *Closed* · {closed['reason']}",kind='closed',thread=1)
add(A,"Reminder after Marked known","An alert marked known is still there on its remind-me day.",R,"The client's AM",pick(r'^Reminder 1 for alert'))
add(A,"Escalated reminder (2nd reminder onwards)","Still not fixed at the 2nd reminder.",R+"; the escalation contacts get a private message","The AM in the channel; escalation contacts privately",pick(r'^Reminder 2 for alert'),dm=dm(r'^Escalation of [A-Z]'))
B="9:00 summary (weekdays)"
add(B,"Weekday summary","9:00 Monday to Friday, figures to yesterday.","#ppc-pacing","Nobody (each AM is tagged in the thread)",rich['main'],kind='message')
first=len(S)
for t in rich['threads']:
    add(B,f"AM thread: {t['am']}","Posted under the summary, one reply per AM with only their clients.","Reply under the summary","That AM",t['text'],kind='message',thread=first)
add(B,"Monday summary with the weekend recap","9:00 Monday when Settings → Monday weekend recap is on.","#ppc-pacing","Nobody",pick(r'summary for Mon',longest=True),kind='message')
mon=len(S)
add(B,"Monday AM thread with this week's winners","Under the Monday summary; ends with the winners scan.","Reply under the Monday summary","That AM",max([txt(r) for r in rows if 'thread' in r['purpose'] and '★' in txt(r)],key=len),kind='message',thread=mon)
C="Budget changes from HubSpot"
add(C,"Big HubSpot change waiting (held)","Someone changes a budget in HubSpot by more than the client's size band allows.",R,"The client's AM",pick(r'^Held HubSpot change',"Big HubSpot budget change waiting"))
add(C,"HubSpot change clashes with a scheduled change","A HubSpot change hits a channel that has a change scheduled in the app.",R,"The client's AM",pick(r'^Held HubSpot change',"clashes"))
add(C,"Small HubSpot change applied (FYI)","A small HubSpot budget change is applied straight away. Settings → Slack → Post small HubSpot changes can switch these off.","#ppc-pacing","The client's AM",pick(r'^HubSpot change applied FYI',"Aussie Buckets",longest=True),kind='message')
add(C,"Held change reminder","A held change still waiting, every 3 days after the escalation.",R,"The client's AM",pick(r'^Reminder \d+ for held'))
add(C,"Held change escalated at 24 h","Still waiting at 24 hours.",R+"; the escalation contacts get a private message","The AM in the channel; escalation contacts privately",pick(r'^Escalation for held'),dm=dm(r'held HubSpot'))
D="System and support"
add(D,"Report a problem (REQ)","Someone sends the one-line Report a problem form (in the app, or from the summary's link).",R,"Nobody",pick(r'^Report a problem'))
add(D,"Emergency cut-off","An Admin types CUT OFF on System health. Shown from a test run in memory only: never run for real.",R,"Nobody",pick(r'^Emergency cut-off'),note="Rendered from an in-memory test run. Never triggered for this review.")
add(D,"Switched back on after the cut-off","An approver switches the app back on.",R,"Nobody",pick(r'switched back on'),note="Rendered from an in-memory test run.")
add(D,"Test alert (System health)","An Admin presses Send a test alert on System health.","#ppc-pacing-test, through the alert router","Nobody",pick(r'^Test alert'))
json.dump(S,open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
print(len(S))
