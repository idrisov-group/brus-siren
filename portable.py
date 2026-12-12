"""Build one offline distribution file with both pages. Run after node build-studio.mjs."""
from pathlib import Path
import base64, json, re, sys

def data(path, mime):
    return 'data:'+mime+';base64,'+base64.b64encode(Path(path).read_bytes()).decode()

def script(match):
    code=Path(match[1]).read_text()
    return '<script>'+re.sub('</script',r'<\\/script',code,flags=re.I)+'</script>'

def page(name):
    html=Path(name+'.html').read_text().split('<head>')[1].replace('?v=1212a','').replace('?v=1212b','').replace('?v=1212c','').replace('?v=1212d','').replace('?v=1212e','').replace('?v=1212f','')
    html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>'+Path(m[1]).read_text()+'</style>',html)
    html=re.sub(r'<script src="([^"]+)"></script>',script,html)
    html=html.replace('vendor/pacifico.ttf',data('vendor/pacifico.ttf','font/ttf'))
    for img in ('vendor/heart.png','vendor/mail.png'):
        html=html.replace(img,data(img,'image/png'))
    return html.replace('constructor.html?', '?studio=1&').replace('constructor.html','?studio=1').replace('index.html?', '?').replace('index.html','?home=1')

def safe(obj):
    return json.dumps(obj,ensure_ascii=False).replace('<',r'\u003c')

licenses='\n'.join(p.read_text() for p in Path('vendor').glob('*license.txt'))
Path(sys.argv[1]).write_text('<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><script>\n'
    +'const licenses='+safe(licenses)+';\n'
    +'const pages='+safe([page('index'),page('constructor')])+';\n'
    +'document.write(pages[Number(new URLSearchParams(location.search).has("studio"))]);\n</script>')
