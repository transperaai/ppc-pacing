import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
import sys, json
from playwright.sync_api import sync_playwright
URL=_PAGE+''
_r=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1] else ['portfolio']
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

import os
CLIENTS=['kettle','norte','saltbush','fernway','meridian','atlas','bloom']
fails=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for theme in ['light','dark']:
      for w in [1024,1280,1440]:
        ctx=b.new_context(viewport={'width':w,'height':900}, color_scheme=theme); kit_routes(ctx)
        pg=ctx.new_page(); errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_FAILED' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        for cid in CLIENTS:
            errs.clear()
            pg.goto(URL+'#client-'+cid); pg.wait_for_timeout(200)
            pg.click('button[data-act="ctab2"][data-k="activity"]'); pg.wait_for_timeout(200)
            info=pg.evaluate("""(cid) => {
              const S=window.__proto.state(); const vw=document.documentElement.clientWidth;
              const n=S.changelog.filter(e=>e.client===cid).length;
              const ev=document.querySelectorAll('.act_ev').length;
              const ell=[...document.querySelectorAll('.act_wrap *')].filter(el=>getComputedStyle(el).textOverflow==='ellipsis' && el.scrollWidth>el.clientWidth).length;
              const dots=(document.querySelector('.act_wrap').innerText.match(/ · /g)||[]).length;
              const na=!!document.querySelector('#act-na-h');
              const open=S.pending.some(p=>p.client===cid)||window.__proto.alerts().some(a=>a.client===cid);
              return {sw:document.documentElement.scrollWidth,vw,n,ev,ell,dots,na,open};
            }""", cid)
            ok = not errs and info['sw']<=info['vw'] and info['n']==info['ev'] and info['ell']==0 and info['dots']==0 and info['na']==info['open']
            if not ok: fails+=1
            print('OK ' if ok else 'FAIL', theme, w, cid, info, errs[:3])
            if cid in ('kettle','norte') and w in (1280,1440):
                pg.screenshot(path=f'/tmp/ppc-shots/activity-{cid}-{w}{"-dark" if theme=="dark" else ""}.png', full_page=True)
        ctx.close()
    b.close()
print('FAILS', fails)
