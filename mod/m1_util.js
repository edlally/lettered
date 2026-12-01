/* ====================================================================
   PART 1 — utilities, instance batches, procedural meshes
   Units for everything below: metres (the ring itself is in mm).
   ==================================================================== */
const clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function mulberry(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
const vA=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], vS=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const vM=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], vD=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const vX=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vL=a=>Math.hypot(a[0],a[1],a[2]), vN=a=>{const l=vL(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
const vMad=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
const vLerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const UP=[0,1,0];
function angDiff(a,b){let d=(a-b)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d;}
/* heading psi: fwd=(sin psi,0,cos psi);  right = fwd x up = (-cos psi,0,sin psi) */
const fwdOf=p=>[Math.sin(p),0,Math.cos(p)], rightOf=p=>[-Math.cos(p),0,Math.sin(p)];
/* rotate a horizontal forward vector towards the person's right by ang (rad) */
function yawRel(fwd,ang){const r=[-fwd[2],0,fwd[0]]; /* = fwd x up */ const c=Math.cos(ang),s=Math.sin(ang);return [fwd[0]*c+r[0]*s,0,fwd[2]*c+r[2]*s];}
/* closed-form two-bone IK (law of cosines). returns the middle joint (knee / elbow) */
function ik2(root,target,L1,L2,pole){
  let d=vS(target,root);let dist=vL(d);const maxR=(L1+L2)*0.9995, minR=Math.abs(L1-L2)+1e-3;
  const dn=dist>1e-6?vM(d,1/dist):[0,-1,0]; dist=clamp(dist,minR,maxR);
  const a=(L1*L1-L2*L2+dist*dist)/(2*dist), h=Math.sqrt(Math.max(0,L1*L1-a*a));
  let p=vS(pole,vM(dn,vD(pole,dn)));let pl=vL(p);if(pl<1e-5){p=vX(dn,[1,0,0]);pl=vL(p)||1;} p=vM(p,1/pl);
  return vA(vA(root,vM(dn,a)),vM(p,h));
}

/* ------------------------------------------------ instance batches */
class Inst{constructor(stride){this.stride=stride;this.f=new Float32Array(stride*512);this.n=0;}
  clear(){this.n=0;}
  alloc(){if((this.n+1)*this.stride>this.f.length){const g=new Float32Array(this.f.length*2);g.set(this.f);this.f=g;}return (this.n++)*this.stride;}}
function putXf(f,o,x,y,z,p){f[o]=x[0];f[o+1]=y[0];f[o+2]=z[0];f[o+3]=p[0];f[o+4]=x[1];f[o+5]=y[1];f[o+6]=z[1];f[o+7]=p[1];f[o+8]=x[2];f[o+9]=y[2];f[o+10]=z[2];f[o+11]=p[2];}
/* generic primitive: axes=[x,y,z]; dims=[hx,hy,hz,taper]; col=[r,g,b,matId]; fac=[a,b,c,d] */
function addPrim(I,pos,axes,dims,col,fac){const o=I.alloc(),f=I.f;putXf(f,o,axes[0],axes[1],axes[2],pos);
  f[o+12]=dims[0];f[o+13]=dims[1];f[o+14]=dims[2];f[o+15]=dims[3]===undefined?1:dims[3];
  f[o+16]=col[0];f[o+17]=col[1];f[o+18]=col[2];f[o+19]=col[3]||0;
  if(fac){f[o+20]=fac[0];f[o+21]=fac[1];f[o+22]=fac[2];f[o+23]=fac[3];}else{f[o+20]=f[o+21]=f[o+22]=f[o+23]=0;}}
const AX_ID=[[1,0,0],[0,1,0],[0,0,1]];
function axYaw(yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return [[c,0,-s],[0,1,0],[s,0,c]];}
function axYawPitch(yaw,pitch){ /* local +z tilts downward by pitch, then yaw about world Y */
  const cp=Math.cos(pitch),sp=Math.sin(pitch);const x=[1,0,0],z=[0,-sp,cp],y=vX(z,x);
  const c=Math.cos(yaw),s=Math.sin(yaw);const ry=v=>[v[0]*c+v[2]*s,v[1],-v[0]*s+v[2]*c];return [ry(x),ry(y),ry(z)];}
/* capsule between two points. radii: rx across, rz depth (towards hint). taper = bottom/top radius */
function addCap(I,top,bot,rx,rz,taper,col,hint,shrink){
  const d=vS(top,bot),len=vL(d);if(len<1e-6)return;const y=vM(d,1/len);
  let zh=hint||[0,0,1];let z=vS(zh,vM(y,vD(zh,y)));let zl=vL(z);
  if(zl<1e-4){z=vS([1,0,0],vM(y,y[0]));zl=vL(z)||1;}z=vM(z,1/zl);const x=vX(y,z);
  const rAvg=0.25*(rx+rz)*(1+taper), half=Math.max(0,len*0.5-(shrink===undefined?0.6:shrink)*rAvg);
  const o=I.alloc(),f=I.f;putXf(f,o,x,y,z,vM(vA(top,bot),0.5));
  f[o+12]=rx;f[o+13]=rz;f[o+14]=half;f[o+15]=taper;f[o+16]=col[0];f[o+17]=col[1];f[o+18]=col[2];f[o+19]=col[3]||0;}
/* ellipsoid via the capsule program with zero cylinder length */
function addBlob(I,c,axes,rx,rz,col){const o=I.alloc(),f=I.f;putXf(f,o,axes[0],axes[1],axes[2],c);
  f[o+12]=rx;f[o+13]=rz;f[o+14]=0;f[o+15]=1;f[o+16]=col[0];f[o+17]=col[1];f[o+18]=col[2];f[o+19]=col[3]||0;}

/* ------------------------------------------------ procedural meshes */
function meshBox(){const P=[],N=[];const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];
  const idx=[];let v=0;for(const [n,u,w] of faces){for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(n[0]+u[0]*a+w[0]*b,n[1]+u[1]*a+w[1]*b,n[2]+u[2]*a+w[2]*b);N.push(...n);}
    idx.push(v,v+1,v+2,v,v+2,v+3);v+=4;}
  return {p:new Float32Array(P),n:new Float32Array(N),i:new Uint16Array(idx)};}
function meshCyl(seg,flat,rot){const P=[],N=[],idx=[];let v=0;const r0=rot||0;
  for(let i=0;i<seg;i++){const a0=r0+i/seg*Math.PI*2,a1=r0+(i+1)/seg*Math.PI*2;
    const c0=[Math.cos(a0),Math.sin(a0)],c1=[Math.cos(a1),Math.sin(a1)];const am=(a0+a1)/2,nm=[Math.cos(am),Math.sin(am)];
    const n0=flat?nm:c0,n1=flat?nm:c1;
    P.push(c0[0],-1,c0[1],c1[0],-1,c1[1],c1[0],1,c1[1],c0[0],1,c0[1]);N.push(n0[0],0,n0[1],n1[0],0,n1[1],n1[0],0,n1[1],n0[0],0,n0[1]);
    idx.push(v,v+1,v+2,v,v+2,v+3);v+=4;
    /* caps */
    for(const s of [1,-1]){const base=v;P.push(0,s,0,c0[0],s,c0[1],c1[0],s,c1[1]);N.push(0,s,0,0,s,0,0,s,0);
      if(s>0)idx.push(base,base+2,base+1);else idx.push(base,base+1,base+2);v+=3;}}
  return {p:new Float32Array(P),n:new Float32Array(N),i:new Uint16Array(idx)};}
function meshSphere(lat,lon){const P=[],N=[],idx=[];
  for(let i=0;i<=lat;i++){const t=i/lat*Math.PI,y=Math.cos(t),r=Math.sin(t);
    for(let j=0;j<=lon;j++){const a=j/lon*Math.PI*2,x=r*Math.cos(a),z=r*Math.sin(a);P.push(x,y,z);N.push(x,y,z);}}
  for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){const a=i*(lon+1)+j,b=a+lon+1;idx.push(a,a+1,b,a+1,b+1,b);}
  return {p:new Float32Array(P),n:new Float32Array(N),i:new Uint16Array(idx)};}
function meshTorus(R,r,seg,tube){const P=[],N=[],idx=[];
  for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
    for(let j=0;j<=tube;j++){const b=j/tube*Math.PI*2,cb=Math.cos(b),sb=Math.sin(b);
      P.push((R+r*cb)*ca,r*sb,(R+r*cb)*sa);N.push(cb*ca,sb,cb*sa);}}
  for(let i=0;i<seg;i++)for(let j=0;j<tube;j++){const a=i*(tube+1)+j,b=a+tube+1;idx.push(a,b,a+1,a+1,b,b+1);}
  return {p:new Float32Array(P),n:new Float32Array(N),i:new Uint16Array(idx)};}
/* capsule template: unit sphere split at the equator; a_cy = +1 top half, -1 bottom half */
function meshCapsule(lat,lon){const V=[],idx=[];let rings=[];
  const half=lat/2;
  for(let s=0;s<2;s++){const cy=s===0?1:-1;
    for(let i=0;i<=half;i++){const t=(s===0?i:half-i)/half*Math.PI/2;const y=(s===0?Math.cos(t):-Math.cos(t)),r=Math.sin(t);const ring=[];
      /* s=0: pole->equator (t 0..pi/2) ; s=1: equator->pole */
      const tt=s===0?i/half*Math.PI/2:(Math.PI/2+i/half*Math.PI/2);const yy=Math.cos(tt),rr=Math.sin(tt);
      for(let j=0;j<=lon;j++){const a=j/lon*Math.PI*2;V.push(rr*Math.cos(a),yy,rr*Math.sin(a),cy);}
      rings.push(rings.length*(lon+1));}}
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<lon;j++){const a=rings[i]+j,b=rings[i+1]+j;idx.push(a,a+1,b,a+1,b+1,b);}
  return {v:new Float32Array(V),i:new Uint16Array(idx)};}
