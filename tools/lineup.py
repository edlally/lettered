import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import sys
from playwright.sync_api import sync_playwright
out=sys.argv[1]; az=sys.argv[2] if len(sys.argv)>2 else '0.7'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1300,'height':720})
    logs=[];pg.on('console',lambda m:logs.append(m.text[:300]));pg.on('pageerror',lambda e:logs.append('ERR '+str(e)[:300]))
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=60000)
    pg.evaluate('''(az)=>{const L=window.__lettered,C=L.crowd;L.step(200,0.05);
      const ws=C.walkers.filter(w=>w.active&&w.role==='walker'&&!w.leader&&!w.followers.length&&w.ap.H>1.5).slice(0,6);
      for(const w of C.walkers)if(!ws.includes(w)){w.active=false;w.timer=1e9;}
      C.cyclist.active=false;C.cyclist.timer=1e9;C.sitters.length=0;C.readers.length=0;
      const V=[{},{coat:[0.55,0.40,0.30],coatLen:0.3,sleeves:true},{coat:[0.2,0.25,0.4],coatLen:0.15,sleeves:true},{skirt:true},{coat:[0.7,0.2,0.2],coatLen:0.3,sleeves:true,H:1.6},{skirt:true,b:1.1}];
      ws.forEach((w,i)=>{const v=V[i];w.ap.coat=v.coat||null;w.ap.coatLen=v.coatLen||0.14;w.ap.skirt=!!v.skirt;if(v.sleeves)w.ap.sleeves=true;
        w.x=-3+i*1.2;w.z=3.0;w.yaw=0;w.vs=1.25;w.vx=0;w.vz=0;w.waitT=0;w.speaking=false;w.act=null;w.tasks=[];w.path=null;});
      C.frozen=true;L.zoom(5200,parseFloat(az),0.05,[-0.6*1000,900,3000]);}''',az)
    f0=pg.evaluate('window.__lettered.fc')
    pg.wait_for_function(f'window.__lettered.fc>={f0+3}',timeout=200000)
    pg.screenshot(path=out,clip={'x':0,'y':0,'width':708,'height':720})
    print([l for l in logs if 'GL Driver' not in l][:6])
    b.close()
