import os as _os
ROOT=_os.path.normpath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'..'))
INDEX_URL='file://'+_os.path.join(ROOT,'index.html')
import base64,zipfile,io,struct,numpy as np,sys
from playwright.sync_api import sync_playwright
INIT='''
window.__mode='accept';
window.claude={use:async n=>n!=='downloads'?null:Object.freeze({save:async({filename,data})=>{
  const ext=(filename.split('.').pop()||'').toLowerCase();
  const ok=['gif','png','jpg','jpeg','webp','mp4','webm','mov','txt','json','md','docx','pptx','epub','csv','ttf','html','svg','pdf','xlsx','zip','fig'];
  if(!ok.includes(ext))throw {code:'rejected_extension',message:'ext'};
  if(window.__mode==='decline')throw {code:'declined',message:'no'};
  if(window.__mode==='block')throw {code:'extension_not_enabled',message:'off'};
  window.__saved={filename,blob:data};return {status:'saved'};}})};
'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
    pg=b.new_page(viewport={'width':1100,'height':800});logs=[];pg.on('pageerror',lambda e:logs.append('ERR '+str(e)[:300]))
    pg.add_init_script(INIT)
    pg.goto(INDEX_URL); pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=90000)
    pg.wait_for_function('window.__lettered.fem.res!==null',timeout=60000)
    # real click on the Export button (Draft quality for speed)
    pg.evaluate("document.getElementById('stlq').value='0.12'")
    pg.click('#stl'); pg.wait_for_function('window.__lastDeliver',timeout=300000)
    print('deliver',pg.evaluate('JSON.stringify(window.__lastDeliver)'))
    print('text:',pg.evaluate("document.getElementById('stlTxt').innerText"))
    b64=pg.evaluate("(async()=>{const s=window.__saved;const ab=await s.blob.arrayBuffer();let bin='';const u=new Uint8Array(ab);for(let i=0;i<u.length;i+=32768)bin+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return s.filename+'|'+btoa(bin);})()")
    name,data=b64.split('|',1); raw=base64.b64decode(data)
    z=zipfile.ZipFile(io.BytesIO(raw)); print('zip',name,len(raw),'bytes; testzip:',z.testzip(),z.namelist(),[ (i.compress_type,i.file_size,i.compress_size) for i in z.infolist()])
    stl=z.read(z.namelist()[0]); n=struct.unpack('<I',stl[80:84])[0]; print('stl bytes',len(stl),'tris',n,'expected size',84+50*n)
    # 'save again' + decline + block branches
    for mode in ['decline','block']:
        pg.evaluate(f"window.__mode='{mode}'"); pg.click('#stlAgain'); pg.wait_for_timeout(1500)
        print(mode,'->',pg.evaluate("document.getElementById('stlSave').innerText"))
    pg.evaluate("window.__mode='accept'"); pg.click('#stlAgain'); pg.wait_for_timeout(2000)
    print('accept again ->',pg.evaluate("document.getElementById('stlSave').innerText"))
    print(logs); b.close()
    # standalone fallback (no window.claude)
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
    ctx=b.new_context(accept_downloads=True,viewport={'width':1100,'height':800});pg=ctx.new_page()
    pg.goto(INDEX_URL); pg.wait_for_function('window.__lettered && !window.__lettered.busy',timeout=90000)
    pg.evaluate("document.getElementById('stlq').value='0.12'")
    with pg.expect_download(timeout=300000) as dl: pg.click('#stl')
    print('standalone download:',dl.value.suggested_filename)
    b.close()
