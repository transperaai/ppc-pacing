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

widths=[int(x) for x in os.environ.get('WIDTHS','1280,1440,1024').split(',')]
shots = '--shots' in sys.argv
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in widths:
        ctx=b.new_context(viewport={'width':w,'height':900})
        kit_routes(ctx)
        pg=ctx.new_page()
        errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_FAILED' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        for r in routes:
            errs.clear()
            pg.goto(URL+'#'+r); pg.wait_for_timeout(250)
            info=pg.evaluate('''() => {
              const vw=document.documentElement.clientWidth;
              const over=[];
              document.querySelectorAll('body *').forEach(el=>{
                const rc=el.getBoundingClientRect(); if(!rc.width) return;
                if(rc.right>vw+1){ let p=el.parentElement, inScroll=false; while(p){ const s=getComputedStyle(p); if(p.classList.contains('scroll')||['auto','scroll','hidden'].includes(s.overflowX)&&p!==document.body&&p!==document.documentElement){inScroll=true;break;} p=p.parentElement;} if(!inScroll) over.push(el.tagName+'.'+el.className+' '+Math.round(rc.right)); }
              });
              return {sw:document.documentElement.scrollWidth, vw, over:over.slice(0,6), txt:document.querySelector('#main').innerText.length, h1:(document.querySelector('#main h1')||{}).innerText};
            }''')
            ok = not errs and info['sw']<=info['vw'] and not info['over'] and info['txt']>100
            print(('OK ' if ok else 'FAIL'), w, r, info['h1'], 'sw',info['sw'],'vw',info['vw'], info['over'][:4], errs[:4])
            if shots: pg.screenshot(path=f'/tmp/ppc-shots/{r}-{w}.png', full_page=False)
        ctx.close()
    b.close()
