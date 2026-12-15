import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
import sys, json
from playwright.sync_api import sync_playwright
URL=_PAGE+''
routes=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1] else ['portfolio']
import os
import os as _os, re as _re
_NM='/home/claude/vendor/node_modules'
_GCSS=''.join(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;src:url(https://fonts.gstatic.com/local/{pkg}/{pkg}-latin-{w}-normal.woff2) format('woff2')}}\n" for fam,pkg,w in [('Inter','inter',400),('Inter','inter',500),('Inter','inter',600),('Inter','inter',700),('JetBrains Mono','jetbrains-mono',400)])
def _gf(route): route.fulfill(status=200, content_type='text/css', headers={'Access-Control-Allow-Origin':'*'}, body=_GCSS)
def _gs(route):
    m=_re.search(r'/local/([^/]+)/([^?]+)', route.request.url)
    p=f'{_NM}/@fontsource/{m.group(1)}/files/{m.group(2)}' if m else ''
    if p and _os.path.exists(p): route.fulfill(status=200, content_type='font/woff2', headers={'Access-Control-Allow-Origin':'*'}, body=open(p,'rb').read())
    else: route.abort()
def _jd(route):
    u=route.request.url.split('?')[0]; d=f'{_NM}/@tabler/icons-webfont/dist/'
    rel=u.split('/dist/',1)[1] if '/dist/' in u else ''
    p=d+rel
    if rel and _os.path.exists(p):
        ct='text/css' if p.endswith('.css') else 'font/woff2' if p.endswith('.woff2') else 'font/woff' if p.endswith('.woff') else 'font/ttf'
        route.fulfill(status=200, content_type=ct, headers={'Access-Control-Allow-Origin':'*'}, body=open(p,'rb').read())
    else: route.abort()
def kit_routes(t):
    t.route('**/fonts.googleapis.com/**', _gf); t.route('**/fonts.gstatic.com/**', _gs); t.route('**/cdn.jsdelivr.net/**', _jd)

if not _o.path.isdir(_NM):
    def kit_routes(*a, **k):
        pass

def check(c,m): print(('PASS ' if c else 'FAIL ')+m)
OVER="""() => {const vw=document.documentElement.clientWidth;const over=[];document.querySelectorAll('.kpi_ *').forEach(el=>{const rc=el.getBoundingClientRect();if(rc.width&&rc.right>vw+1)over.push(el.className)});
 const ell=[...document.querySelectorAll('.kpi_ *')].filter(e=>getComputedStyle(e).textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+1).length;
 const mid=[...document.querySelectorAll('.kpi_ *')].filter(e=>e.children.length===0&&/ · /.test(e.textContent)).length;
 return {sw:document.documentElement.scrollWidth,vw,over:over.slice(0,4),ell,mid,txt:(document.querySelector('.kpi_')||{}).innerText||''}}"""
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for theme in ['light','dark']:
      for w in [1024,1280,1440]:
        ctx=b.new_context(viewport={'width':w,'height':900}); kit_routes(ctx)
        if theme=='dark': ctx.add_init_script("localStorage.setItem('aperitif-proto:theme', JSON.stringify('dark'))")
        pg=ctx.new_page()
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_FAILED' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        for cid in ['kettle','norte','meridian','larder','bloom','harbour']:
            pg.goto(URL+'#client-'+cid); pg.wait_for_timeout(200)
            pg.click('button[data-act="ctab2"][data-k="kpis"]'); pg.wait_for_timeout(250)
            i=pg.evaluate(OVER)
            check(i['sw']<=i['vw'] and not i['over'] and i['ell']==0 and i['mid']==0 and len(i['txt'])>50, f"{theme} {w} {cid} sw={i['sw']} vw={i['vw']} over={i['over']} ell={i['ell']} dot={i['mid']}")
            if cid in ('kettle','norte') and w in (1280,1440):
                sfx='-dark' if theme=='dark' else ''
                pg.screenshot(full_page=True,path=f'/tmp/ppc-shots/kpis-{cid}-{w}{sfx}.png')
                pg.click('[data-act="kpi-scope"][data-s="meta"]'); pg.wait_for_timeout(250)
                i=pg.evaluate(OVER); check(i['sw']<=i['vw'] and not i['over'] and i['ell']==0 and i['mid']==0, f'{theme} {w} {cid} meta scope')
                pg.screenshot(full_page=True,path=f'/tmp/ppc-shots/kpis-{cid}-meta-{w}{sfx}.png')
                pg.click('[data-act="kpi-scope"][data-s="ov"]'); pg.wait_for_timeout(150)
        ctx.close()
    ctx=b.new_context(viewport={'width':1280,'height':900}); kit_routes(ctx); pg=ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
    pg.goto(URL+'#client-larder'); pg.wait_for_timeout(200); pg.click('button[data-act="ctab2"][data-k="kpis"]'); pg.wait_for_timeout(200)
    check(pg.locator('[data-act="kpi-scope"][data-s="ov"]').get_attribute('aria-selected')=='true','Overall is the default scope')
    check(pg.locator('.kpi_mx').count()==0 and pg.locator('.kpi_dt').count()==0,'matrix and channel detail removed')
    check(pg.locator('.kpi_bar [data-act="kt-edit"]').count()==1,'Edit targets in the switcher row')
    check(pg.inner_text('.kpi_ h2').startswith('Overall'),'overall heading')
    bc=pg.evaluate("getComputedStyle(document.querySelector('[data-act=kpi-scope][aria-selected=true]')).borderBottomColor")
    ink=pg.evaluate("getComputedStyle(document.body).color")
    check(bc==ink, f'selected scope has ink underline {bc}')
    pg.click('[data-act="kpi-scope"][data-s="meta"]'); pg.wait_for_timeout(200)
    h=pg.inner_text('.kpi_ h2'); check(h.startswith('Meta: 1 KPI on alert'),'meta finding heading: '+h)
    check(pg.locator('.kpi_hero.kpi_scb').count()==1,'breaching main KPI hero card is tinted')
    hs=pg.evaluate("()=>{const r={};document.querySelectorAll('.kpi_grid .kpi_sc').forEach(e=>{const b=e.getBoundingClientRect();(r[Math.round(b.top)]=r[Math.round(b.top)]||[]).push(Math.round(b.height))});return Object.values(r).every(a=>a.every(h=>h===a[0]))}")
    check(hs,'stat cards have equal heights per row')
    hw=pg.evaluate("()=>{const h=document.querySelector('.kpi_hero').getBoundingClientRect().width, o=document.querySelector('.kpi_sc:not(.kpi_hero)').getBoundingClientRect().width;return h>o*1.8}")
    check(not hw,'hero card same width as other cards')
    check(pg.locator('.kpi_row').count()==0 and pg.locator('.kpi_grid .kpi_sc').count()>=3,'KPIs shown as stat cards, not rows')
    check(pg.evaluate("window.__proto.UI.clientTab.larder")=='meta','channel scope shared via UI.clientTab')
    pg.click('[data-act="kpi-scope"][data-s="reddit"]'); pg.wait_for_timeout(200)
    t=pg.inner_text('.kpi_'); check("No KPIs tracked on Reddit" in t and "pacing only" in t,'pacing-only line')
    check(pg.locator('.kpi_ [data-act="kpi-scope"][data-s="reddit"] .d-grey').count()==1,'pacing-only tab has grey dot')
    pg.click('.kpi_po [data-act="kt-edit"]'); pg.wait_for_timeout(300)
    check(pg.locator('#kd-body').count()==1,'pacing-only Set targets opens drawer')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.goto(URL+'#client-larder'); pg.wait_for_timeout(200); pg.click('button[data-act="ctab2"][data-k="kpis"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="kpi-scope"][data-s="ov"]'); pg.wait_for_timeout(200)
    pg.click('.kpi_ [data-act="kt-edit"] >> nth=0'); pg.wait_for_timeout(300)
    check(pg.locator('#kd-body').count()==1,'Edit targets opens KPI targets drawer')
    pg.goto(URL+'#client-bloom'); pg.wait_for_timeout(200)
    pg.evaluate("()=>{const S=window.__proto.state();S.overallTargets.bloom={};['bloom-meta','bloom-tiktok'].forEach(id=>{S.perfCfg[id]={};['cpa','roas','cpm','cpc','ctr','conv','cvr','value','islost','freq'].forEach(k=>S.perfCfg[id][k]={on:false})});}")
    pg.click('button[data-act="ctab2"][data-k="kpis"]'); pg.wait_for_timeout(300)
    txt=pg.inner_text('.kpi_')
    check('No KPI targets yet' in txt and 'Set targets' in txt and 'CPA' in txt, 'empty state with client type default: '+txt[:120].replace('\n',' / '))
    pg.locator('.kpi_').screenshot(path='/tmp/ppc-shots/kpis-empty-1280.png')
    ctx.close(); b.close()
check(not errs, 'no console errors '+str(errs[:3]))
