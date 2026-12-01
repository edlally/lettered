import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import sys
from playwright.sync_api import sync_playwright
from PIL import Image
frames=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1300,'height':720})
    pg.goto(INDEX_URL)
    pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=60000)
    pg.evaluate('''()=>{const L=window.__lettered;L.step(400,0.05);
      const a=L.crowd.walkers.filter(w=>w.active&&!w.leader&&!w.followers.length&&w.vs>1.1&&w.role==='walker'&&!w.ap.coat&&!w.ap.skirt&&w.z>0.5&&w.z<7&&Math.abs(w.x)<30)[0]||L.crowd.walkers.find(w=>w.active&&w.vs>1);
      window.__w=a;for(const w of L.crowd.walkers){if(w!==a){w.active=false;w.timer=1e9;}}L.crowd.cyclist.active=false;L.crowd.cyclist.timer=1e9;L.crowd.sitters.length=0;}''')
    for i in range(6):
        pg.evaluate('''()=>{const L=window.__lettered,w=window.__w;L.step(1,0.0);const psi=w.yaw;const az=Math.atan2(-Math.cos(psi),Math.sin(psi));
          L.zoom(3600,az,0.03,[w.x*1000,820,w.z*1000]);}''')
        f0=pg.evaluate('window.__lettered.fc')
        pg.wait_for_function(f'window.__lettered.fc>={f0+2}',timeout=120000)
        pg.screenshot(path=f'g{i}.png',clip={'x':0,'y':0,'width':1300,'height':720})
        im=Image.open(f'g{i}.png').crop((300,60,610,660));frames.append(im)
    b.close()
W=sum(f.width for f in frames);sheet=Image.new('RGB',(W,frames[0].height))
x=0
for f in frames:sheet.paste(f,(x,0));x+=f.width
sheet.save('gait_sheet.png');print(sheet.size)
