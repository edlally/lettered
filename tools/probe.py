import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':900,'height':560})
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=60000)
    r=pg.evaluate('''()=>{const L=window.__lettered;const out=[];
      for(let t=0;t<4;t++){L.step(200,0.05);const w=L.crowd.walkers;const act=w.filter(x=>x.active);
        out.push({t:(t+1)*10,active:act.length,total:w.length,near:act.filter(x=>Math.abs(x.x)<20).length,
          waiting:act.filter(x=>x.waitT).length, speeds:act.map(x=>+x.vs.toFixed(1)).slice(0,12), tasks:act.slice(0,6).map(x=>x.tasks.map(q=>q.k).join('>'))});}
      return out;}''')
    for x in r: print(x)
    b.close()
