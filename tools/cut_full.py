import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import sys,json,time
from playwright.sync_api import sync_playwright
scale=float(sys.argv[1]) if len(sys.argv)>1 else 8
W=int(sys.argv[2]) if len(sys.argv)>2 else 900; H=int(sys.argv[3]) if len(sys.argv)>3 else 560
pre=sys.argv[4] if len(sys.argv)>4 else ''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
    ctx=b.new_context(viewport={'width':W,'height':H},accept_downloads=True)
    pg=ctx.new_page(); logs=[]
    pg.on('console',lambda m:logs.append(m.text[:300])); pg.on('pageerror',lambda e:logs.append('ERR '+str(e)[:400]))
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=90000)
    if pre: pg.evaluate(pre)
    pg.wait_for_timeout(3000)
    before=pg.evaluate('(()=>{const c=window.__lettered.cam;return {az:c.az,el:c.el,d:c.dist,dg:c.dgoal,pov:c.pov}})()')
    box=pg.evaluate('(()=>{const r=document.getElementById("stage").getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()')
    pg.evaluate(f'(()=>{{window.__lettered.cut.dtScale={scale};window.__p=window.__lettered.exportSTL(0.12,{{cut:true}}).then(r=>{{window.__done=r}});return 1}})()')
    t0=time.time(); i=0; log=[]
    with pg.expect_download(timeout=1200000) as dl:
        while True:
            st=pg.evaluate('(()=>{const L=window.__lettered,C=L.cut;return {ph:C.phase,t:+C.t.toFixed(2),tH:+C.tH.toFixed(2),tO:+C.tO.toFixed(2),a:C.active,d:Math.round(L.cam.dist),job:C.jobDone,done:!!window.__done}})()')
            log.append(st)
            if st['a']:
                pg.screenshot(path=f'/tmp/full_{i:02d}.png',clip={'x':box[0],'y':box[1],'width':box[2],'height':box[3]}); i+=1
            if st['done']: break
            if time.time()-t0>1100: print('TIMEOUT'); break
            pg.wait_for_timeout(300)
    dl.value.save_as('/tmp/full.stl')
    after=pg.evaluate('(()=>{const c=window.__lettered.cam;const C=window.__lettered.cut;return {az:c.az,el:c.el,d:c.dist,dg:c.dgoal,pov:c.pov,active:C.active,nCap:C.nCap,xp:C.xp,body:document.body.className}})()')
    print('before',before); print('after',after)
    print('frames',i,'time',round(time.time()-t0)); 
    print('phases',[ (l['ph'],l['t'],l['d']) for l in log][::max(1,len(log)//25)])
    print([l for l in logs if 'GL Driver' not in l][:8])
    b.close()
