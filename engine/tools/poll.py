import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import sys,time,json
from playwright.sync_api import sync_playwright
tau=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
    pg=b.new_page(viewport={'width':1000,'height':700})
    logs=[]; pg.on('pageerror',lambda e:logs.append('ERR '+str(e)[:300])); pg.on('console',lambda m:logs.append(m.text[:200]))
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=90000)
    pg.evaluate(f'window.__lettered.cutSeek({tau})')
    t0=time.time()
    for i in range(4):
        pg.wait_for_timeout(5000)
        print(round(time.time()-t0), pg.evaluate('(()=>{const L=window.__lettered;return [L.count,L.fc,Math.round(L.cam.dist),L.cut.active,L.cut.frozen,L.cut.nCap]})()'))
    print([l for l in logs if 'GL Driver' not in l][:6])
    b.close()
