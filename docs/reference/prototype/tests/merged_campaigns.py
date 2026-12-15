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

CASES=[('kettle','meta'),('kettle',None),('norte',None),('fernway','meta'),('fernway','tiktok'),('atlas','google'),('atlas','linkedin'),('larder','reddit'),('saltbush','meta'),('harbour','google')]
widths=[int(x) for x in os.environ.get('WIDTHS','1024,1280,1440').split(',')]
shots='--shots' in sys.argv; dark='--dark' in sys.argv
fails=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in widths:
        ctx=b.new_context(viewport={'width':w,'height':900}, color_scheme='dark' if dark else 'light'); kit_routes(ctx); pg=ctx.new_page()
        errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_FAILED' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        for cid,ch in CASES:
            errs.clear()
            pg.goto(URL+'#client-'+cid); pg.wait_for_timeout(200)
            pg.click('[data-act=ctab2][data-k=campaigns]'); pg.wait_for_timeout(150)
            if ch: pg.click(f'.cmp_tabs [data-tab={ch}]'); pg.wait_for_timeout(150)
            # interactions: expand all, toggle a campaign, open paused
            n_rows=pg.eval_on_selector_all('.cmp_camp,.cmp_set,.cmp_ad','e=>e.length')
            if pg.query_selector('[data-act=tree-all]'): pg.click('[data-act=tree-all]'); pg.wait_for_timeout(150)
            n_exp=pg.eval_on_selector_all('.cmp_camp,.cmp_set,.cmp_ad','e=>e.length')
            if pg.query_selector('[data-act=cmp_paused]'): pg.click('[data-act=cmp_paused]'); pg.wait_for_timeout(150)
            info=pg.evaluate("""() => {
              const vw=document.documentElement.clientWidth; const over=[]; let ell=0;
              document.querySelectorAll('.cmp_wrap *').forEach(el=>{ const rc=el.getBoundingClientRect(); if(rc.width&&rc.right>vw+1) over.push(el.className);
                const s=getComputedStyle(el); if(s.textOverflow==='ellipsis'&&el.scrollWidth>el.clientWidth+1) ell++; });
              const t=document.querySelector('.cmp_wrap').innerText;
              return {sw:document.documentElement.scrollWidth, vw, over:over.slice(0,4), ell, sel:!!document.querySelector('.cmp_tabs [aria-pressed=true]'), ro:/read-only/.test(t), dot:/ · /.test(t)};
            }""")
            ok= not errs and info['sw']<=info['vw'] and not info['over'] and info['ell']==0 and info['sel'] and info['ro'] and not info['dot']
            fails+= not ok
            print('OK ' if ok else 'FAIL', w, cid, ch or '(default)', 'rows',n_rows,'->',n_exp, info, errs[:3])
            if shots and w in (1280,1440) and (cid,ch) in (('kettle','meta'),('atlas','linkedin')):
                pg.goto('about:blank'); pg.goto(URL+'#client-'+cid); pg.wait_for_timeout(200); pg.click('[data-act=ctab2][data-k=campaigns]'); pg.wait_for_timeout(150)
                pg.click(f'.cmp_tabs [data-tab={ch}]'); pg.wait_for_timeout(150)
                for _ in range(40):
                    t=pg.query_selector('[data-act=tree][aria-expanded=true]')
                    if not t: break
                    t.click(); pg.wait_for_timeout(80)
                tag='collapsed'
                if cid=='atlas':
                    pg.click('[data-act=tree-all]'); pg.wait_for_timeout(200); tag='expanded'
                else:
                    t=pg.query_selector('.cmp_camp [data-act=tree]'); t.click(); pg.wait_for_timeout(150)
                    t=pg.query_selector('.cmp_set [data-act=tree]'); t and t.click(); pg.wait_for_timeout(150); tag='one-open'
                pg.add_style_tag(content='.top{position:static!important}')
                pg.query_selector('#main').screenshot(path=f'/tmp/ppc-shots/v2-{cid}-{ch}-{tag}-{w}{"-dark" if dark else ""}.png'); pg.goto('about:blank')
        ctx.close()
    b.close()
print('FAILS',fails)
