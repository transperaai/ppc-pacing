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
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900}); kit_routes(pg)
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'#app-settings'); pg.wait_for_timeout(400)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
    pg.click('[data-act="role"][data-role="Admin"]'); pg.wait_for_timeout(300)
    nav=pg.inner_text('.sg-nav'); ok(all(x in nav for x in ['Pacing','KPI alerts','Budgets','Winners and suggestions','Slack and alerts','Connections and safety','Overrides']),'six groups + overrides in nav')
    ok(pg.inner_text('.sg-gh h2')=='Pacing','opens on Pacing')
    ok(pg.query_selector('.scope-bar') is None,'no scope switch')
    ok('Managed on its own screen' not in pg.inner_text('#main'),'no link rows')
    total=sum(1 for e in pg.query_selector_all('.sg-row') if e.is_visible()); ok(total<=8,'pacing shows few rows: %d'%total)
    # change a value
    pg.fill('#sg-critForecast input','120'); pg.press('#sg-critForecast input','Tab'); pg.wait_for_timeout(300)
    ok('Changed' in pg.inner_text('#sg-critForecast'),'changed badge'); ok('Default 110%' in pg.inner_text('#sg-critForecast'),'default shown')
    ok(pg.evaluate("window.__proto.state().settings.global.critForecast")==120,'saved globally')
    pg.click('#sg-critForecast [data-act="sg-reset"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().settings.global.critForecast===undefined"),"reset works")
    # no per-row overrides in Settings any more
    t=pg.inner_text('#sg-underTo'); ok('override' not in t.lower() and 'Different for a client' not in t and pg.query_selector('#sg-underTo [data-act="sg-ov"]') is None,'no override link or list on the row')
    # add, edit and remove a client override on the client page Settings tab
    pg.goto(U+'#client-kettle'); pg.wait_for_timeout(300); pg.click('[data-act="ctab2"][data-k="settings"]'); pg.wait_for_timeout(300)
    pg.click('#cs-underTo [data-act="cs-add"]'); pg.wait_for_timeout(200); pg.fill('#cs-underTo [data-csv]','-20'); pg.click('#cs-underTo [data-act="cs-save"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().settings.client.kettle && window.__proto.state().settings.client.kettle.underTo")==-20,'client override added on client page')
    pg.click('#cs-overTo [data-act="cs-add"]'); pg.wait_for_timeout(200); pg.select_option('#cs-overTo [data-csch]','CC:meta'); pg.fill('#cs-overTo [data-csv]','25'); pg.click('#cs-overTo [data-act="cs-save"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().settings.cc['kettle|meta'].overTo")==25,'channel-only override added')
    pg.fill('#cs-underTo [data-sc="C"][data-tg="kettle"]','-22'); pg.press('#cs-underTo [data-sc="C"][data-tg="kettle"]','Tab'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().settings.client.kettle.underTo")==-22,'override edited on client page')
    pg.check('[data-chg="cs-only"]',force=True); pg.wait_for_timeout(200); ok(pg.locator('.cs-row').count()==2,'only changed shows 2')
    pg.click('#cs-underTo [data-act="sg-ovrm"]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().settings.client.kettle.underTo===undefined"),'override removed (use normal)')
    pg.goto(U+'#app-settings'); pg.wait_for_timeout(300); pg.click('[data-act="role"][data-role="Admin"]'); pg.wait_for_timeout(200)
    # overrides view
    pg.click('[data-act="sg-view"]'); pg.wait_for_timeout(300); t=pg.inner_text('#main')
    ok('Bloom Pilates' in t and 'Meridian Finance' in t and 'Normal' in t,'overrides list')
    pg.click('.sg-ovgh a[data-act="cs-go"][data-id="meridian"]'); pg.wait_for_timeout(400)
    ok(pg.evaluate('location.hash')=='#client-meridian' and pg.query_selector('.cs-wrap') is not None,'client name opens its Settings tab')
    pg.goto(U+'#app-settings'); pg.wait_for_timeout(300)
    # search
    pg.fill('[data-inp="sg-q"]','brand'); pg.wait_for_timeout(300); n=pg.evaluate("document.querySelectorAll('.sg-row').length"); ok(n==2,'search finds 2: %d'%n)
    pg.fill('[data-inp="sg-q"]',''); pg.wait_for_timeout(200)
    # only changed
    pg.click('[data-act="sg-g"][data-g="slack"]'); pg.wait_for_timeout(200)
    pg.check('[data-chg="sg-changed"]', force=True); pg.wait_for_timeout(300); t=pg.inner_text('#main')
    ok('Critical when under by' in t,'only changed lists overridden settings')
    pg.uncheck('[data-chg="sg-changed"]', force=True); pg.wait_for_timeout(200)
    # advanced
    pg.click('[data-act="sg-g"][data-g="winners"]'); pg.wait_for_timeout(200)
    ok(not pg.is_visible('#sg-winCmpAd'),'advanced hidden'); pg.click('summary[data-act="sg-adv"]'); pg.wait_for_timeout(300); ok(pg.is_visible('#sg-winCmpAd'),'advanced opens')
    ok(pg.query_selector('#sg-winOutcomes') is None and pg.query_selector('#sg-gEffective') is None and pg.query_selector('#sg-retypeUp') is None,'stale settings gone')
    # tags toggle
    pg.check('[data-chg="sg-tags"]', force=True); pg.wait_for_timeout(200); ok(pg.query_selector('.sg-row .tag') is not None,'SOW tags shown on toggle')
    pg.uncheck('[data-chg="sg-tags"]', force=True); pg.wait_for_timeout(200)
    # deep link from winners page
    pg.goto(U+'#winners'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#kpi-x'"); pg.goto(U+'#performance'); pg.wait_for_timeout(300)
    pg.click('[data-act="kt-types"]'); pg.wait_for_timeout(400); ok(pg.inner_text('.sg-gh h2')=='KPI alerts','Edit client types lands on KPI alerts')
    # test mode
    pg.click('[data-act="sg-g"][data-g="conn"]'); pg.wait_for_timeout(200); pg.check('#sg-testMode input',force=True); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__proto.state().testMode")==True,'test mode toggles'); pg.uncheck('#sg-testMode input',force=True); pg.wait_for_timeout(200)
    # every key in groups exists
    ok(pg.evaluate("document.querySelectorAll('.sg-row').length")>0,'rows render')
    # phone
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(200); pg.select_option('.sg-msel','pacing'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.documentElement.scrollWidth")<=390,'phone no overflow')
    print('ERRORS',errs); print('FAILS',R.count(False))
    b.close()
