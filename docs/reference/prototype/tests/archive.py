import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
from playwright.sync_api import sync_playwright
exec(open(_o.path.join(_HERE,'kitroute.py')).read())
U=_PAGE
R=[];errs=[]
def ok(c,m): R.append(c); print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900}); kit_routes(pg); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'#clients'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
    pg.click('[data-act="role"][data-role="Admin"]'); pg.wait_for_timeout(200)
    n0=pg.evaluate("window.__proto.state().clients.length"); accs=pg.evaluate("window.__proto.state().accounts.filter(a=>a.client==='harbour').length")
    pg.click('[data-act="cx-edit"][data-id="harbour"].btn'); pg.wait_for_timeout(300)
    pg.click('.cx-fp [data-act="cx-archive"]'); pg.wait_for_timeout(300)
    ok('still Active' in pg.inner_text('.cx-fp') and f'{accs} ad accounts are unmapped' in pg.inner_text('.cx-fp'),'archive panel warns and explains')
    pg.click('[data-act="ar-ok"]'); pg.wait_for_timeout(200); ok(pg.query_selector('#ar-why.err') is not None,'reason required')
    pg.fill('#ar-why','Contract ended 30 Nov'); pg.click('[data-act="ar-ok"]'); pg.wait_for_timeout(400)
    ok(pg.evaluate("window.__proto.state().clients.length")==n0-1 and pg.evaluate("window.__proto.state().archived.some(c=>c.id==='harbour')"),'client archived')
    ok(pg.evaluate("window.__proto.state().accounts.filter(a=>a.archivedFrom==='harbour'&&a.ignored&&!a.client).length")==accs,'accounts unmapped and ignored')
    ok(not pg.evaluate("window.__proto.alerts().some(a=>a.client==='harbour'||a.type==='unmapped'&&/harbour/i.test(a.ref))"),'no alerts for archived client')
    ok('Harbour Dental' in (pg.text_content('details.al-uat') or '') and '(1)' in pg.inner_text('details.al-uat summary'),'listed under Archived')
    for h in ['#board','#budgets','#performance','#winners','#alerts-log','#changelog','#budget-changes']:
        pg.goto(U+h); pg.wait_for_timeout(250)
        if h in ['#board','#budgets','#performance']: ok('Harbour Dental' not in pg.inner_text('#main'),'not on '+h)
    pg.goto(U+'#client-harbour'); pg.wait_for_timeout(300); ok('This client is archived' in pg.inner_text('#main') and 'Contract ended' in pg.inner_text('#main'),'archived client page')
    pg.click('[data-act="ar-restore"]'); pg.wait_for_timeout(400)
    ok(pg.evaluate("window.__proto.state().clients.some(c=>c.id==='harbour')") and pg.evaluate("window.__proto.state().accounts.filter(a=>a.client==='harbour').length")==accs,'restored with accounts')
    pg.goto(U+'#board'); pg.wait_for_timeout(300); pg.click('.seg button:has-text("All")'); pg.wait_for_timeout(300); ok('Harbour Dental' in pg.inner_text('#main'),'back on the board')
    ok(pg.evaluate("window.__proto.state().changelog.filter(e=>e.client==='harbour'&&/Archived/.test(e.new+e.old)).length")==2,'archive and restore logged')
    print('ERRORS',errs); print('FAILS',R.count(False)); b.close()
