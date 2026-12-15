import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
import sys
from playwright.sync_api import sync_playwright
exec(open(_o.path.join(_HERE,'kitroute.py')).read())
U=_PAGE+''
W=int(sys.argv[1]) if len(sys.argv)>1 else 390
ov='''()=>{const vw=innerWidth;const bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>vw+1&&getComputedStyle(e).position!=='fixed'){let p=e.parentElement,clip=false;while(p&&p!==document.body){const o=getComputedStyle(p).overflowX;if(o!=='visible'){const pr=p.getBoundingClientRect();if(pr.right<=vw+1){clip=true;break}}p=p.parentElement}if(!clip)bad.push((e.className||e.tagName).toString().slice(0,30))}});const sc=[...document.querySelectorAll('#main .scroll, #main table')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className.toString().slice(0,30));return {sw:document.documentElement.scrollWidth,bad:[...new Set(bad)].slice(0,5),sc}}'''
errs=[]
def chk(pg,n,shot=True):
    r=pg.evaluate(ov); flag='OK ' if r['sw']<=W and not r['bad'] and not r['sc'] else 'BAD'
    print(flag,n,r)
    if shot: pg.screenshot(path=f'/tmp/ppc-shots/p-{n}.png',full_page=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':W,'height':844}); kit_routes(pg); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'#board'); pg.wait_for_timeout(400); pg.evaluate("document.querySelector('[data-act=\"role\"][data-role=\"Admin\"]').click()"); pg.wait_for_timeout(300)
    for r in ['board','budgets','budget-changes','winners','performance','alerts-log','changelog','app-settings','team','clients','client-kettle']:
        pg.goto(U+'#'+r); pg.wait_for_timeout(350); chk(pg,r)
    for t in ['campaigns','kpis','activity','settings']:
        pg.goto(U+'#client-kettle'); pg.wait_for_timeout(250); pg.click(f'[data-act="ctab2"][data-k="{t}"]'); pg.wait_for_timeout(300); chk(pg,'client-'+t)
    pg.goto(U+'#clients'); pg.wait_for_timeout(250)
    for t in ['accounts','import']:
        pg.click(f'[data-act="cx-tab"][data-k="{t}"]'); pg.wait_for_timeout(300); chk(pg,'clients-'+t)
    pg.goto(U+'#app-settings'); pg.wait_for_timeout(250); pg.select_option('.sg-msel','budgets'); pg.wait_for_timeout(300); chk(pg,'settings-budgets')
    pg.select_option('.sg-msel','__ov'); pg.wait_for_timeout(300); chk(pg,'settings-overrides')
    # panels
    for name,route,sel in [('p-team','team','[data-act="tm-edit"]'),('p-cx','clients','.cx-row:not(.cl-h) .cl-act button'),('p-cl','changelog','.cl-row:not(.cl-h)'),('p-kpi','performance','[data-act="kt-edit"]'),('p-eb','client-kettle','[data-act="edit-budget"]'),('p-bc','budget-changes','[data-act="bc-review"]')]:
        pg.goto(U+'#'+route); pg.wait_for_timeout(300)
        if route=='clients': pg.click('[data-act="cx-tab"][data-k="clients"]'); pg.wait_for_timeout(200)
        e=pg.query_selector(sel)
        if e: e.click(); pg.wait_for_timeout(400); chk(pg,name); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        else: print('MISSING',name)
    pg.goto(U+'#clients'); pg.wait_for_timeout(250); pg.click('[data-act="cx-tab"][data-k="accounts"]'); pg.wait_for_timeout(200); pg.click('[data-act="cx-new"]'); pg.wait_for_timeout(300); chk(pg,'p-newclient'); pg.keyboard.press('Escape')
    print('ERR',errs); b.close()
