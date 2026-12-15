import os as _o, sys as _s
_HERE=_o.path.dirname(_o.path.abspath(__file__))
_PAGE='file://'+_o.path.abspath(_o.path.join(_HERE,'..','prototype','index.html'))
_o.makedirs('/tmp/ppc-shots', exist_ok=True)
import os as _os, re as _re
_NM="/home/claude/vendor/node_modules"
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

# Outside the original sandbox the fonts load from the web normally, so routing is skipped.
if not _os.path.isdir(_NM):
    def kit_routes(pg):
        pass
