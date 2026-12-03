/* ---- HDRI environment light (m9) ----
   An equirectangular image lights the ring and the floor (reflections and bounce light); the backdrop seen behind the
   ring stays the studio sweep. Radiance .hdr files (RGBE, run-length encoded or flat) and ordinary JPEG / PNG / WebP
   images are accepted. In a worker the image is halved until it is at most 2048 px wide, very bright pixels (a small sun)
   are capped so the path tracer stays free of sparkles, and mip levels are built. Its brightness is matched to the studio
   lights (same light falling on the floor), so switching between the two keeps the exposure about the same. */
const HDRI={url:'',tex:null,scale:1,w:0,h:0,token:0,state:'none'};
const HDRI_MAX_W=2048,HDRI_CAP=120;            /* cap: times the image's average brightness */

/* runs in a worker: {buf} (a .hdr file) or {rgb,w,h} (linear floats) -> {levels:[{w,h,px}], E} */
function hdriWorkerMain(){
  function decodeRGBE(u8){
    let p=0;const line=()=>{let s='';while(p<u8.length&&u8[p]!==10)s+=String.fromCharCode(u8[p++]);p++;return s;};
    if(!/^#\?(RADIANCE|RGBE)/.test(line()))throw new Error('not a Radiance .hdr file');
    let fmt='';for(;;){if(p>=u8.length)throw new Error('truncated header');const l=line();if(l==='')break;if(l.startsWith('FORMAT='))fmt=l.slice(7).trim();}
    if(fmt&&fmt!=='32-bit_rle_rgbe')throw new Error('unsupported pixel format '+fmt);
    const m=line().match(/^-Y (\d+) \+X (\d+)$/);if(!m)throw new Error('unsupported image orientation');
    const h=+m[1],w=+m[2];if(!(w>0&&h>0&&w*h<=8192*8192))throw new Error('bad image size');
    const out=new Float32Array(w*h*3),sc=new Uint8Array(w*4);
    for(let y=0;y<h;y++){
      if(p+4>u8.length)throw new Error('truncated pixels');
      if(w>=8&&w<32768&&u8[p]===2&&u8[p+1]===2&&((u8[p+2]<<8)|u8[p+3])===w){p+=4;
        for(let c=0;c<4;c++){let x=0;while(x<w){let n=u8[p++];
          if(n>128){n-=128;if(x+n>w)throw new Error('bad run');const v=u8[p++];while(n--)sc[(x++)*4+c]=v;}
          else{if(!n||x+n>w)throw new Error('bad run');while(n--)sc[(x++)*4+c]=u8[p++];}}}
      }else{if(p+w*4>u8.length)throw new Error('truncated pixels');sc.set(u8.subarray(p,p+w*4));p+=w*4;}
      for(let x=0;x<w;x++){const e=sc[x*4+3],o=(y*w+x)*3;if(e){const f=Math.pow(2,e-136);out[o]=sc[x*4]*f;out[o+1]=sc[x*4+1]*f;out[o+2]=sc[x*4+2]*f;}}
    }
    return {w,h,px:out};
  }
  function half(px,w,h){
    const w2=Math.max(1,w>>1),h2=Math.max(1,h>>1),o=new Float32Array(w2*h2*3),sx=w>1?2:1,sy=h>1?2:1;
    for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const q=(y*w2+x)*3;
      for(let c=0;c<3;c++){let s=0;for(let j=0;j<sy;j++)for(let i=0;i<sx;i++)s+=px[((y*sy+j)*w+x*sx+i)*3+c];o[q+c]=s/(sx*sy);}}
    return {px:o,w:w2,h:h2};
  }
  self.onmessage=e=>{
    try{
      const d=e.data;let img=d.buf?decodeRGBE(new Uint8Array(d.buf)):{w:d.w,h:d.h,px:new Float32Array(d.rgb)};
      while(img.w>d.maxW)img=half(img.px,img.w,img.h);
      const {w,h,px}=img,lum=i=>0.2126*px[i]+0.7152*px[i+1]+0.0722*px[i+2];
      let sum=0,wt=0;for(let y=0;y<h;y++){const sw=Math.sin((y+0.5)/h*Math.PI);for(let x=0;x<w;x++){sum+=lum((y*w+x)*3)*sw;wt+=sw;}}
      const cap=Math.max(1e-6,sum/wt)*d.cap;
      for(let i=0;i<px.length;i+=3){const L=lum(i);if(L>cap){const k=cap/L;px[i]*=k;px[i+1]*=k;px[i+2]*=k;}}
      /* light falling on an upward-facing surface (the floor): ∫ L cosθ dω over the upper half */
      let E=0;const dA=(2*Math.PI/w)*(Math.PI/h);
      for(let y=0;y<h/2;y++){const th=(y+0.5)/h*Math.PI,k=Math.cos(th)*Math.sin(th)*dA;for(let x=0;x<w;x++)E+=lum((y*w+x)*3)*k;}
      const levels=[img];while(levels[levels.length-1].w>1||levels[levels.length-1].h>1){const l=levels[levels.length-1];levels.push(half(l.px,l.w,l.h));}
      self.postMessage({levels,E},levels.map(l=>l.px.buffer));
    }catch(err){self.postMessage({error:String(err&&err.message||err)});}
  };
}
function runHdriWorker(msg){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(new Blob(['('+hdriWorkerMain.toString()+')()'],{type:'text/javascript'}));
    const w=new Worker(url);URL.revokeObjectURL(url);
    w.onmessage=e=>{w.terminate();e.data.error?rej(new Error(e.data.error)):res(e.data);};
    w.onerror=e=>{w.terminate();rej(new Error(e.message||'worker failed'));};
    w.postMessage(msg,[msg.buf||msg.rgb].filter(Boolean));
  });
}
/* the studio lights' floor irradiance (the same rectangles as envStudio in the shader), for matching brightness */
function studioIrradiance(){
  const nrm=v=>{const l=Math.hypot(v[0],v[1],v[2]);return [v[0]/l,v[1]/l,v[2]/l];},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const ss=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t);};
  const rect=(d,c,up,hf,soft)=>{c=nrm(c);const t=nrm(cr(up,c)),b=cr(c,t),z=dt(d,c);if(z<=0.02)return 0;
    const qx=Math.abs(dt(d,t)/z)-hf[0],qy=Math.abs(dt(d,b)/z)-hf[1];return 1-ss(-soft,soft,Math.max(qx,qy));};
  const L=[[0.975,7,[0,1,0.12],[0,0,1],[0.85,0.55],0.18],[0.958,9,[-0.85,0.55,0.8],[0,1,0],[0.40,0.65],0.12],[0.962,11,[0.95,0.28,0.12],[0,1,0],[0.12,0.80],0.07],
    [1,8,[0.1,0.30,-1],[0,1,0],[0.95,0.12],0.08],[0.982,2.2,[0.15,0.12,1],[0,1,0],[1.2,0.16],0.10]];
  const amb=0.07,NT=96,NP=192;let E=0;
  for(let i=0;i<NT;i++){const th=(i+0.5)/NT*Math.PI/2,st_=Math.sin(th),ct=Math.cos(th),dw=(Math.PI/2/NT)*(2*Math.PI/NP)*st_;
    for(let j=0;j<NP;j++){const ph=(j+0.5)/NP*2*Math.PI,d=[st_*Math.sin(ph),ct,st_*Math.cos(ph)];
      let v=amb*(0.55+0.45*ss(-0.3,0.9,d[1]));for(const [lum,k,c,up,hf,soft] of L)v+=lum*k*rect(d,c,up,hf,soft);E+=v*ct*dw;}}
  return E;
}
let STUDIO_E=0;
const hdriBlank=new Float32Array([0,0,0]);
function hdriTexInit(){
  HDRI.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,HDRI.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB9_E5,1,1,0,gl.RGB,gl.FLOAT,hdriBlank);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
}
hdriTexInit();
function hdriUpload(levels){
  if(HDRI.tex)gl.deleteTexture(HDRI.tex);
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
  levels.forEach((l,i)=>gl.texImage2D(gl.TEXTURE_2D,i,gl.RGB9_E5,l.w,l.h,0,gl.RGB,gl.FLOAT,l.px));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,levels.length-1);
  HDRI.tex=t;HDRI.w=levels[0].w;HDRI.h=levels[0].h;
}
/* decode an LDR image to linear floats (sRGB curve undone) */
async function hdriLdr(blob){
  const bmp=await createImageBitmap(blob);let w=bmp.width,h=bmp.height;
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(bmp,0,0);bmp.close&&bmp.close();
  const src=x.getImageData(0,0,w,h).data,lin=new Float32Array(256);
  for(let i=0;i<256;i++){const v=i/255;lin[i]=v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);}
  const rgb=new Float32Array(w*h*3);for(let i=0,j=0;i<src.length;i+=4,j+=3){rgb[j]=lin[src[i]];rgb[j+1]=lin[src[i+1]];rgb[j+2]=lin[src[i+2]];}
  return {rgb:rgb.buffer,w,h};
}
async function loadHdri(url){
  const tok=++HDRI.token;
  if(!url){HDRI.state='none';HDRI.url='';resetAccum();emit('hdri',{state:'none'});return;}
  HDRI.state='loading';emit('hdri',{state:'loading',url});
  try{
    const res=await fetch(url);if(!res.ok)throw new Error('HTTP '+res.status);
    const hdr=/\.hdr($|[?#])/i.test(url)||/radiance|vnd\.radiance/i.test(res.headers.get('content-type')||'');
    const msg=hdr?{buf:await res.arrayBuffer()}:await hdriLdr(await res.blob());
    msg.maxW=HDRI_MAX_W;msg.cap=HDRI_CAP;
    const out=await runHdriWorker(msg);
    if(tok!==HDRI.token||!alive)return;
    if(!STUDIO_E)STUDIO_E=studioIrradiance();
    hdriUpload(out.levels);HDRI.scale=out.E>1e-9?STUDIO_E/out.E:1;HDRI.url=url;HDRI.state='ready';
    resetAccum();emit('hdri',{state:'ready',url,width:HDRI.w,height:HDRI.h});
  }catch(e){
    if(tok!==HDRI.token)return;HDRI.state='error';
    emit('hdri',{state:'error',url,message:String(e.message||e)});
    emit('error',{message:'The lighting image could not be loaded ('+String(e.message||e)+'). Showing the studio lights.',recoverable:true});
  }
}
const hdriOn=()=>st.light==='hdri'&&HDRI.state==='ready';
