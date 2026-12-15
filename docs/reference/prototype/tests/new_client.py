import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
from playwright.sync_api import sync_playwright
exec(open(_o.path.join(_HERE,'kitroute.py')).read())
U=_PAGE+''
R=[];errs=[]
def ok(c,m): R.append(c); print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900}); kit_routes(pg); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'#clients'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
    # add from Clients tab
    pg.click('[data-act="cx-add"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="nc-save"]'); pg.wait_for_timeout(200); ok(pg.query_selector('#nc-name.err') is not None and pg.query_selector('#nc-hsq.err') is not None,'name and HubSpot ID required')
    pg.fill('#nc-name','Coral Coast Dental'); pg.fill('#nc-hsq','zzzz'); pg.wait_for_timeout(150); ok('No unlinked HubSpot company' in pg.inner_text('.cx-fp'),'no HubSpot match shown')
    pg.fill('#nc-hsq','coral'); pg.wait_for_timeout(150); pg.click('.nc-opt >> nth=0'); pg.wait_for_timeout(150); ok('$9,500' in pg.inner_text('.nc-pick'),'HubSpot company picked by name')
    pg.select_option('#nc-am','sam'); pg.click('[data-act="nc-save"]'); pg.wait_for_timeout(300)
    c=pg.evaluate("window.__proto.state().clients.find(c=>c.name==='Coral Coast Dental')"); ok(c and c['am']=='sam' and c['total']==9500,'client created with AM and budget')
    ok(pg.evaluate("window.__proto.state().changelog.some(e=>/Added Coral/.test(e.new))"),'logged')
    ok('waiting for data' in pg.inner_text('.cx-row:has-text("Coral Coast")'),'row shows waiting for data')
    # duplicate name
    pg.click('[data-act="cx-add"]'); pg.wait_for_timeout(200); pg.fill('#nc-name','Coral Coast Dental'); pg.fill('#nc-hsq','coral'); pg.wait_for_timeout(150)
    ok(pg.locator('.nc-opt').count()==0,'linked HubSpot company not offered again'); pg.click('[data-act="nc-save"]'); pg.wait_for_timeout(200)
    ok('already a client' in pg.inner_text('.cx-fp'),'duplicate name caught'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # new client page
    pg.goto(U+'#client-'+c['id']); pg.wait_for_timeout(300); t=pg.inner_text('#main'); ok('Waiting for data' in t and 'Map ad accounts' in t,'new client page shows setup steps')
    # add from mapping card
    pg.goto(U+'#clients'); pg.wait_for_timeout(200); pg.click('[data-act="cx-tab"][data-k="accounts"]'); pg.wait_for_timeout(200)
    ok(pg.locator('.cx-card.nc').count()==1 and 'Looks like a new client' in pg.inner_text('.cx-card.nc'),'new Windsor account flagged as a new client')
    pg.click('[data-act="cx-new"][data-id="781-554-2093"]'); pg.wait_for_timeout(300)
    ok(pg.query_selector('.nc-acc') is not None and pg.input_value('#nc-name')=='Seabird Swim Academy' and '19034411' in pg.inner_text('.nc-pick'),'name and HubSpot company matched from account name')
    pg.click('[data-act="nc-save"]'); pg.wait_for_timeout(300)
    nc=pg.evaluate("window.__proto.state().clients.find(c=>c.name==='Seabird Swim Academy')"); ok(nc and nc['hs']=='19034411' and pg.evaluate("window.__proto.state().accounts.find(a=>a.id==='781-554-2093').client")==nc['id'],'new client linked to Windsor account and HubSpot')
    pg.select_option('[data-cxmap="act_5592018834"]','__new'); pg.wait_for_timeout(300); ok(pg.query_selector('.nc-acc') is not None,'+ New client from dropdown opens panel'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.goto(U+'#client-'+nc['id']); pg.wait_for_timeout(300); ok('Tomorrow at 6:00 am' in pg.inner_text('#main'),'step 2 done after mapping')
    for h in ['#board','#budgets','#performance','#winners','#alerts-log','#changelog']:
        pg.goto(U+h); pg.wait_for_timeout(250)
    ok(not errs,'all pages render with new clients')
    print('ERRORS',errs); print('FAILS',R.count(False)); b.close()
