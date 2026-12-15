import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
from playwright.sync_api import sync_playwright
exec(open(_o.path.join(_HERE,'kitroute.py')).read())
U=_PAGE+''
R=[];errs=[]
def ok(c,m): R.append(c); print(('PASS ' if c else 'FAIL ')+m)
P="window.__proto.state().people"
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); kit_routes(pg)
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'#team'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
    pg.click('[data-act="role"][data-role="Admin"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.documentElement.scrollWidth")<=1280 and pg.evaluate("(()=>{const s=document.querySelector('.tm-card');return s.scrollWidth<=s.clientWidth})()"),'no horizontal scroll at 1280')
    heads=pg.evaluate("[...document.querySelectorAll('.tm-t thead th')].map(t=>t.innerText.trim())"); ok(heads[:4]==['PERSON','ROLE','CLIENTS','ACCOUNT MANAGER'],'columns %s'%heads)
    # inline role change
    pg.select_option('[data-chg="tm"][data-id="hannah"]','Editor'); pg.wait_for_timeout(300)
    ok(pg.evaluate(P+".find(x=>x.id==='hannah').role")=='Editor','inline role change')
    # role filter
    pg.click('[data-act="tm-role"][data-k="Admin"]'); pg.wait_for_timeout(200)
    n=pg.evaluate("document.querySelectorAll('.tm-t tbody tr.tm-r:not(.off)').length"); ok(n==2,'filter admins: %d'%n)
    pg.click('[data-act="tm-role"][data-k="Admin"]'); pg.wait_for_timeout(200)
    pg.fill('[data-inp="tm-q"]','mia'); pg.wait_for_timeout(200); ok(pg.evaluate("document.querySelectorAll('.tm-t tbody tr.tm-r').length")==1,'search'); pg.fill('[data-inp="tm-q"]',''); pg.wait_for_timeout(200)
    # panel edit
    pg.click('[data-act="tm-edit"][data-id="leo"]'); pg.wait_for_timeout(300)
    ok(pg.query_selector('.tm-fp #tm-save[disabled]') is not None,'save off with no changes')
    pg.fill('#tm-sl','@leo.b'); pg.check('.tm-fp [data-chg="tm-esc2"]',force=True); pg.wait_for_timeout(150)
    ok('Slack user' in pg.inner_text('#tm-sum') and 'escalation contact' in pg.inner_text('#tm-sum'),'summary lists changes')
    pg.click('#tm-save'); pg.wait_for_timeout(300)
    ok(pg.evaluate(P+".find(x=>x.id==='leo').slack")=='@leo.b','slack saved')
    ok(pg.evaluate("window.__proto.state().settings.global.escContacts.includes('leo')"),'escalation saved')
    ok(pg.is_checked('[data-chg="tm-esc"][data-id="leo"]'),'toggle shows on row')
    # own role locked
    pg.click('[data-act="tm-edit"][data-id="priya"]'); pg.wait_for_timeout(300)
    ok(pg.query_selector('.tm-fp input[name="tm-role"]:not([disabled])') is None and pg.query_selector('.tm-fp [data-act="tm-active"]') is None,'own role and deactivate locked'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # deactivate from panel
    pg.click('[data-act="tm-edit"][data-id="hannah"]'); pg.wait_for_timeout(300); pg.click('.tm-fp [data-act="tm-active"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate(P+".find(x=>x.id==='hannah').active")==False and pg.query_selector('.modal') is None,'deactivated, panel closed')
    ok('Deactivated (2)' in pg.inner_text('.tm-off summary').replace('\n',' ').replace('  ',' '),'moves to deactivated section')
    pg.click('.tm-off summary'); pg.wait_for_timeout(150); pg.click('.tm-off [data-act="tm-edit"][data-id="hannah"]'); pg.wait_for_timeout(300)
    pg.click('.tm-fp [data-act="tm-active"]'); pg.wait_for_timeout(300); ok(pg.evaluate(P+".find(x=>x.id==='hannah').active")==True,'reactivated')
    # logged
    ok(pg.evaluate("window.__proto.state().changelog.filter(e=>e.level==='user').length")>=3,'changes logged')
    for W in [1024,390]:
        pg.set_viewport_size({'width':W,'height':844}); pg.wait_for_timeout(250)
        ok(pg.evaluate("document.documentElement.scrollWidth")<=W and pg.evaluate("(()=>{const s=document.querySelector('.tm-card');return s.scrollWidth<=s.clientWidth})()"),'no horizontal scroll at %d'%W)
    print('ERRORS',errs); print('FAILS',R.count(False))
    b.close()
