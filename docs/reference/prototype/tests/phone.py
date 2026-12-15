import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
import sys, json
from playwright.sync_api import sync_playwright
exec(open(_o.path.join(_HERE,'kitroute.py')).read())
U=_PAGE+''
W=int(sys.argv[1]) if len(sys.argv)>1 else 390
SHOTS=len(sys.argv)>2
ov_js='''()=>{const vw=innerWidth;const bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>vw+1&&getComputedStyle(e).position!=='fixed'){let p=e.parentElement,clip=false;while(p&&p!==document.body){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden'){const pr=p.getBoundingClientRect();if(pr.right<=vw+1){clip=true;break}}p=p.parentElement}if(!clip)bad.push((e.className||e.tagName).toString().slice(0,40)+':'+Math.round(r.right))}});return {sw:document.documentElement.scrollWidth,vw,bad:[...new Set(bad)].slice(0,8)}}'''
errs=[]
def chk(pg,name):
    r=pg.evaluate(ov_js); print(('OK ' if r['sw']<=W and not r['bad'] else 'BAD')+f" {name} sw={r['sw']} {r['bad']}")
    if SHOTS: pg.screenshot(path=f'/tmp/ppc-shots/{name}.png',full_page=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':W,'height':844},device_scale_factor=1); kit_routes(pg)
    pg.on('pageerror',lambda e:errs.append(str(e)))
    for r in ['board','budgets','budget-changes','winners','performance','client-kettle','client-leaselab','client-wattle','clients']:
        pg.goto(U+'#'+r); pg.wait_for_timeout(500); chk(pg,r)
    pg.goto(U+'#client-kettle'); pg.wait_for_timeout(400)
    for name,sel in [('edit-budget','[data-act="edit-budget"]'),]:
        e=pg.query_selector(sel)
        if e: e.click(); pg.wait_for_timeout(400); chk(pg,name)
        mode=pg.query_selector('.modal.fp [data-act="eb-mode"][data-k="channel"], .modal.fp button:has-text("One channel")')
        if mode: mode.click(); pg.wait_for_timeout(300); chk(pg,'edit-budget-channel')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    e=pg.query_selector('[data-act="open-planner"]')
    if e: e.click(); pg.wait_for_timeout(400); chk(pg,'planner'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.goto(U+'#performance'); pg.wait_for_timeout(400)
    e=pg.query_selector('[data-act="kt-edit"]')
    if e: e.click(); pg.wait_for_timeout(500); chk(pg,'kpi-panel'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.goto(U+'#budget-changes'); pg.wait_for_timeout(400)
    e=pg.query_selector('[data-act="bc-review"]')
    if e: e.click(); pg.wait_for_timeout(400); chk(pg,'bc-confirm'); pg.keyboard.press('Escape')
    pg.goto(U+'#clients'); pg.wait_for_timeout(400); pg.click('[data-act="cx-tab"][data-k="import"]'); pg.wait_for_timeout(200)
    e=pg.query_selector('[data-act="bv-import"]')
    if e: e.click(); pg.wait_for_timeout(400); chk(pg,'import'); pg.keyboard.press('Escape')
    pg.goto(U+'#board'); pg.wait_for_timeout(400); pg.click('[data-act="nav-open"]'); pg.wait_for_timeout(300); chk(pg,'nav')
    print('ERRORS',errs)
    b.close()
