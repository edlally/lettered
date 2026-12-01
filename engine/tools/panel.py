import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import sys
from playwright.sync_api import sync_playwright
W=int(sys.argv[1]);H=int(sys.argv[2]);out=sys.argv[3]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
    pg=b.new_page(viewport={'width':W,'height':H}); logs=[];pg.on('pageerror',lambda e:logs.append('ERR '+str(e)[:300]));pg.on('console',lambda m:logs.append(m.text[:200]) if m.type=='error' else None)
    pg.goto(INDEX_URL); pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=90000)
    pg.wait_for_function('window.__lettered.fem.res!==null',timeout=60000)
    pg.evaluate("document.getElementById('heat').click()")
    pg.wait_for_timeout(500)
    pg.evaluate("document.getElementById('heatBox').scrollIntoView({block:'center'})")
    pg.wait_for_timeout(1500)
    pg.screenshot(path=out)
    print([l for l in logs if 'GL Driver' not in l][:6])
    b.close()
