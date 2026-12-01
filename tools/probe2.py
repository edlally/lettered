import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':900,'height':560})
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=60000)
    r=pg.evaluate('''()=>{const L=window.__lettered,C=L.crowd,W=L.world;
      let minPair=9,overl=0,pairs=0,obsPen=0,maxPen=0,cross=0,stuck=0,samples=0;const hist=[0,0,0,0,0];
      const lastPos=new Map();
      for(let i=0;i<4800;i++){L.step(1,0.05);
        if(i%2)continue;
        const act=C.walkers.filter(w=>w.active);
        for(let a=0;a<act.length;a++){const A=act[a];
          for(let b=a+1;b<act.length;b++){const B=act[b];if(A.leader===B||B.leader===A||(A.leader&&A.leader===B.leader))continue;
            const d=Math.hypot(A.x-B.x,A.z-B.z)-(A.r+B.r);pairs++;if(d<minPair)minPair=d;if(d<-0.05)overl++;}
          for(const o of W.obstacles){const d=Math.hypot(A.x-o.x,A.z-o.z)-(o.r+A.r);if(d<-0.1){obsPen++;if(-d>maxPen)maxPen=-d;}}
          if(A.z<-2&&A.z>-9)cross++;
          const lp=lastPos.get(A.id);if(lp&&A.vs<0.05&&!A.waitT&&A.tasks[0]&&A.tasks[0].k==='go')stuck++;lastPos.set(A.id,[A.x,A.z]);samples++;}
      }
      const cy=C.cyclist;
      return {minPairGap:+minPair.toFixed(3),overlapsGT5cm:overl,pairChecks:pairs,obstaclePenetrations:obsPen,maxPen:+maxPen.toFixed(2),carriagewaySamples:cross,stuckSamples:stuck,samples,cyclist:{x:+cy.x.toFixed(1),active:cy.active}};}''')
    print(r)
    b.close()
