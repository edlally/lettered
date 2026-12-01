/* ====================================================================
   PART 8 — the export cutscene.
   Click "Export STL": the camera glides to the ring and locks on to it, a person in baggy street
   clothes crouches, pinches the ring and stands up with it; the camera stays glued to the ring through
   the lift, then pulls back and swings round into a low-angle hero shot. When the file is ready the
   whole thing plays in reverse (ring set back down, camera returns to wherever the visitor left it).

   One pure function of time drives everything:  poseAt(tau) -> ring transform, hero skeleton, camera.
   Forward play = tau rising, reverse = tau falling, so the way back is exactly the way in.
   Metres everywhere except the path tracer's uniforms (mm).
   ==================================================================== */
const CUT={keep:5,dtScale:1,active:false,frozen:false,phase:'',t:0,tH:0,tO:0,sw:0,jobDone:false,abort:false,skip:false,prog:0,kmax:0.05,
  xp:[0,0,0],xr:new Float32Array([1,0,0,0,1,0,0,0,1]),nCap:0,capA:new Float32Array(96),capB:new Float32Array(96),
  skin:[0.4,0.2,0.1],cloth:[0.05,0.05,0.06],K:null,P:null,u0:null,res:null,camM:[0,1,3]};
const T_HOLD=7.6,MIN_HOLD=2.0,OUT_SPEED=2.0;
/* ------------------------------------------------ 3x3 helpers (row-major arrays) */
const mAxis=(a,t)=>{const c=Math.cos(t),s=Math.sin(t),k=1-c,x=a[0],y=a[1],z=a[2];
  return [[c+x*x*k,x*y*k-z*s,x*z*k+y*s],[y*x*k+z*s,c+y*y*k,y*z*k-x*s],[z*x*k-y*s,z*y*k+x*s,c+z*z*k]];};
const mMul=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
const mV=(M,v)=>[M[0][0]*v[0]+M[0][1]*v[1]+M[0][2]*v[2],M[1][0]*v[0]+M[1][1]*v[1]+M[1][2]*v[2],M[2][0]*v[0]+M[2][1]*v[1]+M[2][2]*v[2]];
const mCol=M=>new Float32Array([M[0][0],M[1][0],M[2][0],M[0][1],M[1][1],M[2][1],M[0][2],M[1][2],M[2][2]]);
const HH=1.84;
const HC={skin:lin('#AB7351'),hair:lin('#16120F'),beanie:lin('#2B2C31'),cuff:lin('#3A3C43'),hood:lin('#5C6068'),hoodD:lin('#464950'),hoodP:lin('#51545C'),cord:lin('#E9E1D0'),
  jeans:lin('#8EA4BC'),jeansD:lin('#788EA8'),sole:lin('#D8C79F'),shoe:lin('#EFEADF'),shoeD:lin('#DAD4C5'),lens:lin('#2D2117'),silver:lin('#CDD1D8'),lip:lin('#7A4636')};
/* ------------------------------------------------ scene set-up (hero stands behind the ring, facing the visitor's camera) */
function cutSetup(){
  const az=cam.az,ci=ringInfo;
  const f=[Math.sin(az),0,Math.cos(az)],r=vX(f,UP);                       /* r = the hero's right-hand side */
  const c0=[0,ci.cy*0.001,0],rout=ci.rout*0.001;
  const ax0=ci.standing?[0,0,1]:[0,1,0];
  const thumbSide=vM(r,-1);                                              /* right hand, palm down: thumb on his left */
  let dp=vS(thumbSide,vM(ax0,vD(thumbSide,ax0)));if(vL(dp)<0.25)dp=[1,0,0];dp=vN(dp);if(vD(dp,thumbSide)<0)dp=vM(dp,-1);
  const th=0.72,a=vN(vA(vM(f,Math.cos(th)),vM(UP,-Math.sin(th)))),n=vN(vX(a,dp));   /* approach dir (forward, down), back of hand */
  const rI=0.0072,rT=0.0085;
  const tipI=vMad(c0,dp,-(rout+rI*0.8)),tipT=vMad(vMad(c0,dp,rout+rT*0.8),a,-0.014);
  const Mid=vLerp(tipI,tipT,0.5);
  const Wg=vA(vA(vMad(Mid,a,-0.150),vM(n,0.016)),vM(dp,-0.030));
  const loc=p=>{const d=vS(p,Wg);return [vD(d,dp),vD(d,a),vD(d,n)];};
  const ti=loc(tipI),tt=loc(tipT);
  const mcp=[[0,0,0],[-0.021,0.001,0],[-0.041,-0.003,-0.002],[-0.059,-0.010,-0.004]].map(o=>[ti[0]+o[0],ti[1]-0.064+o[1],ti[2]+0.040+o[2]]);
  CUT.K={f,r,az,c0,rout,ax0,dp,a,n,Wg,ti,tt,mcp,rI,rT,
    G:vA(vMad(vMad(c0,f,-0.34),r,-0.20),[0,-c0[1],0]),                 /* ground point between his feet: his right shoulder sits behind the ring */
    cthumb:[0.034,0.030,-0.024]};
  CUT.K.cHold=vA(vMad(vMad(CUT.K.G,f,0.27),r,0.37),[0,1.55,0]);
  CUT.skin=HC.skin.slice();CUT.cloth=HC.hood.slice();
}
/* ------------------------------------------------ the ring: where it is and how it is turned */
function ringXf(tau,wH,sw){
  const K=CUT.K,l=smooth(2.2,3.9,tau),al=-0.40*smooth(2.7,4.5,tau),be=0.62*Math.sin(0.8*sw)*wH;
  const M=mMul(mAxis(UP,be),mAxis(K.dp,al));
  const c=vA(vLerp(K.c0,K.cHold,l),vM(K.f,0.05*Math.sin(Math.PI*l)));
  return {c,M};
}
/* ------------------------------------------------ the hero skeleton at time tau */
function heroSolve(tau,wH,sw){
  const K=CUT.K,H=HH,f=K.f,r=K.r,X=ringXf(tau,wH,sw);
  const kap=smooth(0.30,1.65,tau)*(1-smooth(2.5,4.0,tau));              /* crouch amount */
  const lean=0.06+0.92*kap,hipH=lerp(0.935,0.50,kap),hipF=lerp(0,-0.16,kap);
  const breath=Math.sin(1.6*sw)*wH,G=K.G;
  const Pp=vA(vMad(G,f,hipF),[0,hipH+0.003*breath,0]);
  const tu=vN(vA(vM(UP,Math.cos(lean)),vM(f,Math.sin(lean))));
  const SM=vMad(Pp,tu,0.285*H);
  const L1=0.245*H,L2=0.246*H;
  /* legs: feet planted */
  const ankR=vA(vMad(vMad(G,r,0.115),f,-0.03),[0,0.071,0]),ankL=vA(vMad(vMad(G,r,-0.115),f,0.07),[0,0.071,0]);
  const hipR=vMad(vMad(Pp,r,0.09),UP,-0.015),hipL=vMad(vMad(Pp,r,-0.09),UP,-0.015);
  const kneeR=ik2(hipR,ankR,L1,L2,vA(f,vM(r,0.2))),kneeL=ik2(hipL,ankL,L1,L2,vA(f,vM(r,-0.2)));
  /* right hand (the one holding the ring) */
  const SR=vMad(vMad(SM,r,0.23),tu,-0.03),SL=vMad(vMad(SM,r,-0.23),tu,-0.03);
  const Wgr=vA(X.c,mV(X.M,vS(K.Wg,K.c0))),ar=mV(X.M,K.a),dr=mV(X.M,K.dp);
  const nr=mV(X.M,K.n);
  const reachE=smooth(0.40,1.65,tau),graspE=smooth(1.55,2.05,tau),oE=smooth(0.40,2.05,tau);
  const Wrest=vA(vMad(vMad(SR,f,0.05),r,0.03),[0,-0.58,0]);
  const Wpre=vA(vMad(Wgr,ar,-0.055),vM(nr,0.080));
  const W=vLerp(vLerp(Wrest,Wpre,reachE),Wgr,graspE);
  const aRest=vN(vA(vM(f,0.25),[0,-0.95,0])),dRest=f;
  const A=vN(vLerp(aRest,ar,oE)),D0=vN(vLerp(dRest,dr,oE)),N=vN(vX(A,D0)),D=vN(vX(N,A));
  const open=0.017*(1-smooth(1.95,2.3,tau));
  const hp=q=>vA(vA(vA(W,vM(D,q[0])),vM(A,q[1])),vM(N,q[2]));
  const ER=ik2(SR,W,0.335,0.268,vA(vA(vM(r,0.25),[0,-1,0]),vM(f,-0.25)));
  /* left hand: in the hoodie pocket when standing, resting on the knee when crouched */
  const pocket=vA(vA(vMad(vMad(Pp,tu,0.0),f,0.115),vM(r,-0.15)),[0,0.04,0]);
  const kneeW=vA(kneeL,[0,0.10,0.0]);
  const WL=vLerp(pocket,kneeW,smooth(0.25,0.85,kap));
  const EL=ik2(SL,WL,0.335,0.268,vA(vA(vM(r,-0.5),[0,-1,0]),vM(f,-0.3)));
  /* head: looks at the ring, then (during the hold) glances into the lens */
  const nh=vN(vLerp(tu,UP,0.55)),HCp=vA(vMad(SM,nh,0.21),vM(f,0.02*kap));
  const look=smooth(1.6,2.7,sw)*wH;
  const tgt=vLerp(X.c,CUT.camM,look*0.9);
  const dir=vN(vS(tgt,HCp));
  const psi0=Math.atan2(f[0],f[2]);let dy=angDiff(Math.atan2(dir[0],dir[2]),psi0);dy=clamp(dy,-1.15,1.15);
  const pit=clamp(Math.asin(clamp(dir[1],-1,1)),-1.0,0.5);
  const fh=[Math.sin(psi0+dy),0,Math.cos(psi0+dy)];
  const zh=vN([fh[0]*Math.cos(pit),Math.sin(pit),fh[2]*Math.cos(pit)]);
  const yh=vN(vS(UP,vM(zh,vD(UP,zh)))),xh=vX(yh,zh);
  const hold=(wH>0?1:0);
  return {tau,f,r,G,Pp,tu,SM,SR,SL,ER,EL,W,WL,A,D,N,open,hp,ankR,ankL,kneeR,kneeL,hipR,hipL,HC:HCp,nh,hax:[xh,yh,zh],kap,X,breath,wH,reachErr:Math.max(0,vL(vS(W,SR))-0.6)};
}
/* ------------------------------------------------ drawing the hero into the instanced capsule / primitive batches */
function heroDraw(P){
  const I=world.dyn.cap,PR=world.dyn.prim,H=HH,f=P.f,r=P.r,tu=P.tu,C=HC;
  const cap=(t,b,rx,rz,tp,col,hint,sh)=>addCap(I,t,b,rx,rz,tp,col,hint,sh);
  const blob=(c,ax,rx,rz,col)=>addBlob(I,c,ax,rx,rz,col);
  const col4=(c,m)=>[c[0],c[1],c[2],m||0];
  /* ---- legs: wide, washed denim pooling on chunky sneakers */
  for(const s of [0,1]){
    const hip=s?P.hipR:P.hipL,knee=s?P.kneeR:P.kneeL,ank=s?P.ankR:P.ankL;
    const toe=s?-0.12:0.12,ff=vN(vA(vM(f,Math.cos(toe)),vM(P.r,Math.sin(toe)*(s?1:-1)*-1)));
    cap(hip,knee,0.112,0.104,0.9,C.jeans,f,0.5);
    cap(knee,vA(ank,[0,0.02,0]),0.100,0.098,1.26,C.jeans,f,0.4);
    const yaw=Math.atan2(ff[0],ff[2]);
    addPrim(PR[K_CYL],vA(ank,[0,0.045,0]),axYaw(yaw),[0.128,0.020,0.138,0.97],col4(C.jeansD),null);
    addPrim(PR[K_CYL],vA(ank,[0,0.085,0]),axYaw(yaw+0.3),[0.122,0.018,0.130,1.0],col4(C.jeans),null);
    /* sneaker */
    const heelU=vA(vMad(ank,ff,-0.052),[0,-0.012,0]),toeU=vA(vMad(ank,ff,0.168),[0,-0.024,0]);
    cap(toeU,heelU,0.052,0.044,0.93,C.shoe,UP,0.2);
    blob(vA(vMad(ank,ff,0.150),[0,-0.020,0]),[vX(UP,ff),UP,ff],0.056,0.062,C.shoeD);
    const heelS=vA(vMad(ank,ff,-0.056),[0,-0.052,0]),toeS=vA(vMad(ank,ff,0.176),[0,-0.052,0]);
    cap(toeS,heelS,0.057,0.021,1,C.sole,UP,0.05);
  }
  /* ---- torso: oversized boxy heavyweight hoodie */
  const hv=vN(vS(f,vM(tu,vD(f,tu))));
  cap(vMad(P.SM,tu,0.045),vMad(P.Pp,tu,0.02),0.236,0.150,1.1,C.hood,hv,0.5);
  addPrim(PR[K_CYL],vMad(P.Pp,tu,-0.01),[P.r,tu,vX(P.r,tu)],[0.246,0.095,0.160,0.97],col4(C.hood),null);
  addPrim(PR[K_CYL],vMad(P.Pp,tu,-0.098),[P.r,tu,vX(P.r,tu)],[0.234,0.024,0.152,0.95],col4(C.hoodD),null);   /* ribbed hem */
  /* kangaroo pocket */
  addPrim(PR[K_BOX],vMad(vMad(P.Pp,tu,0.012),hv,0.160),[P.r,tu,vX(P.r,tu)],[0.150,0.072,0.010,1],col4(C.hoodP),null);
  /* hood: bunched behind the neck, cords down the chest */
  blob(vMad(vMad(P.SM,tu,0.075),hv,-0.075),[P.r,tu,hv],0.130,0.095,C.hood);
  addPrim(PR[K_CYL],vMad(P.SM,tu,0.045),[P.r,tu,vX(P.r,tu)],[0.118,0.034,0.098,0.88],col4(C.hoodD),null);
  for(const sg of [-1,1]){const L=sg<0?-0.105:-0.07;const t0=vA(vMad(vMad(P.SM,tu,0.015),P.r,sg*0.030),vM(hv,0.150)),t1=vA(vMad(vMad(P.SM,tu,L),P.r,sg*0.040),vM(hv,0.166));
    cap(t0,t1,0.0035,0.0035,1,C.cord,hv,0);blob(t1,[P.r,tu,hv],0.0062,0.0062,C.cord);}
  /* thin silver chain with a small pendant */
  {const pts=[[-0.080,0.040,0.095],[-0.075,-0.020,0.140],[-0.050,-0.090,0.168],[0,-0.150,0.180],[0.050,-0.090,0.168],[0.075,-0.020,0.140],[0.080,0.040,0.095]].map(q=>vA(vA(vMad(P.SM,P.r,q[0]),vM(tu,q[1])),vM(hv,q[2])));
   for(let i=0;i<pts.length-1;i++)cap(pts[i],pts[i+1],0.0024,0.0024,1,[...C.silver,7],hv,0);
   addPrim(PR[K_CYL],vA(pts[3],vM(hv,0.004)),[P.r,hv,vX(P.r,hv)],[0.009,0.0035,0.009,1],[C.silver[0],C.silver[1],C.silver[2],7],null);}
  /* ---- arms: drop-shoulder sleeves, cuffs shoved up the forearm */
  for(const s of [0,1]){
    const S=s?P.SR:P.SL,E=s?P.ER:P.EL,Wr=s?P.W:P.WL,sg=s?1:-1;
    const cuffAt=vLerp(E,Wr,0.60);
    cap(S,E,0.072,0.070,0.92,C.hood,hv,0.4);
    blob(E,[P.r,tu,hv],0.068,0.068,C.hood);
    cap(E,cuffAt,0.066,0.064,0.80,C.hood,hv,0.3);
    blob(cuffAt,[P.r,tu,hv],0.050,0.050,C.hoodD);
    cap(vMad(cuffAt,vN(vS(Wr,cuffAt)),0.01),Wr,0.034,0.028,0.9,C.skin,UP,0.2);
  }
  /* ---- the right hand, finger by finger (the same joints feed the path-traced close-up) */
  heroHand(P,(t,b,rx,rz,tp,col,hint,sh)=>cap(t,b,rx,rz,tp,col,hint,sh),blob,PT_NOP);
  /* left hand: a loose fist */
  {const d=vN(vS(P.WL,P.EL));blob(vMad(P.WL,d,0.04),[P.r,UP,d],0.036,0.04,C.skin);cap(vMad(P.WL,d,0.07),vMad(P.WL,d,0.01),0.034,0.020,0.95,C.skin,UP,0.2);}
  /* ---- head */
  const [xh,yh,zh]=P.hax,hc=P.HC;
  cap(vMad(P.SM,P.nh,0.10),P.SM,0.034,0.034,1.05,C.skin,f,0);
  blob(hc,P.hax,0.074,0.086,C.skin);
  blob(vA(vMad(hc,yh,-0.046),vM(zh,0.026)),P.hax,0.052,0.060,C.skin);                    /* jaw */
  blob(vA(vMad(hc,yh,-0.012),vM(zh,0.088)),P.hax,0.013,0.015,C.skin);                    /* nose */
  for(const sg of [-1,1]){blob(vMad(vMad(hc,xh,sg*0.074),yh,-0.006),P.hax,0.014,0.013,C.skin);
    addPrim(PR[K_SPH],vMad(vMad(vMad(hc,xh,sg*0.077),yh,-0.016),zh,0.004),AX_ID,[0.0045,0.0045,0.0045,1],[C.silver[0],C.silver[1],C.silver[2],7],null);}
  cap(vA(vMad(hc,yh,-0.052),vM(zh,0.074)),vA(vMad(vMad(hc,yh,-0.052),xh,0.0),vM(zh,0.072)),0.017,0.005,1,C.lip,yh,0);
  /* slouchy black beanie, folded cuff, a little hair at the sides */
  blob(vA(vMad(hc,yh,0.026),vM(zh,-0.006)),P.hax,0.082,0.094,C.beanie);
  blob(vA(vMad(hc,yh,0.046),vM(zh,-0.050)),P.hax,0.058,0.062,C.beanie);
  addPrim(PR[K_CYL],vA(vMad(hc,yh,0.020),vM(zh,-0.003)),[xh,yh,zh],[0.084,0.026,0.096,1.0],col4(C.cuff),null);
  for(const sg of [-1,1])blob(vA(vMad(vMad(hc,xh,sg*0.070),yh,-0.012),vM(zh,-0.012)),P.hax,0.020,0.024,C.hair);
  blob(vA(vMad(hc,yh,-0.020),vM(zh,-0.080)),P.hax,0.055,0.036,C.hair);
  /* round tinted glasses */
  const gz=vMad(hc,zh,0.082);
  for(const sg of [-1,1]){const lc=vMad(vMad(gz,xh,sg*0.031),yh,0.004);
    addPrim(PR[K_CYL],lc,[xh,zh,yh],[0.0235,0.0016,0.0235,1],[C.lens[0],C.lens[1],C.lens[2],6],null);
    addPrim(PR[K_TOR],vMad(lc,zh,0.001),[xh,zh,yh],[0.0245,0.0245,0.0245,1],[C.silver[0],C.silver[1],C.silver[2],7],null);
    cap(vMad(lc,xh,-sg*0.024),vA(vMad(vMad(hc,xh,sg*0.074),yh,0.004),vM(zh,0.012)),0.0016,0.0016,1,[...C.silver,7],yh,0);}
  cap(vMad(vMad(gz,xh,-0.008),yh,0.008),vMad(vMad(gz,xh,0.008),yh,0.008),0.0018,0.0018,1,[...C.silver,7],yh,0);
}
const PT_NOP=()=>{};
/* right hand joints -> raster capsules (and, when `pt` is given, round capsules for the path tracer) */
function heroHand(P,cap,blob,pt){
  const K=CUT.K,C=HC,hp=P.hp,o=P.open;
  const idxTip=hp([K.ti[0]-o,K.ti[1],K.ti[2]]),thTip=hp([K.tt[0]+o,K.tt[1],K.tt[2]]);
  const mcp=K.mcp.map(q=>hp(q)),cm=hp(K.cthumb);
  const poleI=vA(P.N,vM(P.A,0.3)),poleT=vA(vM(P.N,0.5),vM(P.D,-0.4));
  const jI=ik2(mcp[0],idxTip,0.046,0.048,poleI),jT=ik2(cm,thTip,0.056,0.058,poleT);
  cap(mcp[0],jI,0.0094,0.0094,0.86,C.skin,P.N,0.1);cap(jI,idxTip,0.0082,0.0082,0.88,C.skin,P.N,0.1);blob(idxTip,P.hax,0.0074,0.0074,C.skin);
  cap(cm,jT,0.0125,0.0125,0.84,C.skin,P.N,0.1);cap(jT,thTip,0.0105,0.0105,0.82,C.skin,P.N,0.1);blob(thTip,P.hax,0.0086,0.0086,C.skin);
  pt(idxTip,jI,0.0078,0);pt(jI,mcp[0],0.0090,0);pt(thTip,jT,0.0090,0);pt(jT,cm,0.0112,0);
  /* curled middle / ring / little fingers */
  for(let i=1;i<4;i++){const m=mcp[i],pip=hp([K.mcp[i][0],K.mcp[i][1]+0.032,K.mcp[i][2]-0.019]),tp=hp([K.mcp[i][0]+0.002,K.mcp[i][1]+0.020,K.mcp[i][2]-0.050]);
    const rr=[0,0.0092,0.0088,0.0078][i];
    cap(m,pip,rr,rr,0.9,C.skin,P.N,0.1);cap(pip,tp,rr*0.9,rr*0.9,0.9,C.skin,P.N,0.1);pt(m,pip,rr,0);pt(pip,tp,rr*0.9,0);}
  /* palm and wrist */
  const kn=vLerp(mcp[0],mcp[3],0.5),pb=hp([-0.012,0.018,-0.004]);
  cap(kn,pb,0.046,0.020,0.9,C.skin,P.N,0.3);
  pt(vLerp(mcp[0],mcp[1],0.5),hp([-0.006,0.030,0.0]),0.019,0);pt(vLerp(mcp[2],mcp[3],0.5),hp([-0.030,0.030,0.0]),0.018,0);pt(hp([0.030,0.040,-0.012]),hp([0.004,0.015,-0.004]),0.020,0);
  const cuff=vLerp(P.ER,P.W,0.60),fa=vMad(P.W,vN(vS(cuff,P.W)),0.0);
  pt(P.W,vLerp(P.W,cuff,0.30),0.027,0);
  /* sleeve (cloth) */
  pt(vLerp(P.W,cuff,0.40),cuff,0.044,1);pt(cuff,P.ER,0.054,1);pt(P.ER,P.SR,0.066,1);
}
/* ------------------------------------------------ path-traced hand: fill the uniform arrays (mm) */
function heroPT(P){
  let n=0;const A=CUT.capA,B=CUT.capB;
  const put=(a,b,rad,mat)=>{if(n>=24)return;A[4*n]=a[0]*1000;A[4*n+1]=a[1]*1000;A[4*n+2]=a[2]*1000;A[4*n+3]=rad*1000;B[4*n]=b[0]*1000;B[4*n+1]=b[1]*1000;B[4*n+2]=b[2]*1000;B[4*n+3]=mat;n++;};
  heroHand(P,()=>{},()=>{},put);
  CUT.nCap=n;
}
/* ------------------------------------------------ camera */
function cutCam(tau,wH,sw,P){
  const U=CUT.u0,K=CUT.K,X=P.X;
  const rp=vM(X.c,1000);
  const macroEl=clamp(U.el,0.30,0.62);
  const g1=smooth(0,1.1,tau),g2=smooth(1.6,3.8,tau),s1=smooth(3.0,5.6,tau),s2=smooth(5.2,7.4,tau),sp=smooth(3.9,6.5,tau);
  const focus1=vLerp(X.c,P.HC,0.55),focus2=vA(vMad(K.G,K.f,0.0),[0,0.80,0]);
  let pov=vLerp(vLerp(U.pivot,rp,g1),vM(vLerp(focus1,focus2,s2),1000),sp);
  let ln=lerp(Math.log(U.d),Math.log(100),g1);ln=lerp(ln,Math.log(84),g2);ln=lerp(ln,Math.log(3300),s1);ln=lerp(ln,Math.log(6300),s2);
  let az=U.az+0.10*g2+0.50*s1+0.28*s2,el=lerp(U.el,macroEl,g1);el=lerp(el,0.24,g2);el=lerp(el,0.02,s1);el=lerp(el,-0.11,s2);
  az+=0.05*Math.sin(0.35*sw)*wH;ln-=0.04*smooth(0,3,sw)*wH;
  return {pov,d:Math.exp(ln),az,el};
}
/* ------------------------------------------------ controller */
function cutPose(){
  const tau=CUT.t,wH=CUT.phase==='hold'?smooth(0,1.1,CUT.tH):CUT.phase==='out'?1-smooth(0,0.8,CUT.tO):0,sw=CUT.sw;
  CUT.keep=Math.round(lerp(48,5,smooth(0.3,2.4,tau)));
  const P=heroSolve(tau,wH,sw);CUT.P=P;
  CUT.xp=vM(vS(P.X.c,CUT.K.c0),1000);CUT.xr=mCol(P.X.M);heroPT(P);
  const Cm=cutCam(tau,wH,sw,P);cam.az=Cm.az;cam.el=Cm.el;cam.dist=cam.dgoal=Cm.d;cam.pov=Cm.pov;
  const C=getCamera();CUT.camM=vM(C.pos,0.001);
  return P;
}
function cutTick(dt){
  if(!CUT.active)return;
  if(!CUT.frozen){
    if(CUT.abort||CUT.skip){cutEnd();return;}
    if(CUT.phase==='in'){CUT.t+=dt;if(CUT.t>=T_HOLD){CUT.t=T_HOLD;CUT.phase='hold';CUT.tH=0;}}
    else if(CUT.phase==='hold'){CUT.tH+=dt;CUT.sw+=dt;if(CUT.tH>=MIN_HOLD&&CUT.jobDone){CUT.phase='out';CUT.tO=0;}}
    else{CUT.tO+=dt;CUT.sw+=dt;CUT.t=T_HOLD-OUT_SPEED*Math.max(0,CUT.tO-0.5);if(CUT.t<=0){cutEnd();return;}}
  }else return;
  cutPose();
  /* anyone strolling through the hero is nudged aside */
  const G=CUT.K.G;for(const w of crowd.walkers){if(!w.active)continue;const dx=w.x-G[0],dz=w.z-G[2],d=Math.hypot(dx,dz);if(d<1.05&&d>1e-3){const k=(1.05-d)*0.35/d;w.x+=dx*k;w.z+=dz*k;}}
  resetAccum();
  const cap=document.getElementById('cutCap');if(cap)cap.textContent=CUT.jobDone?'Your ring is ready':`Printing your ring · ${Math.round(CUT.prog*100)}%`;
}
function cutEnd(){
  if(!CUT.active)return;
  const U=CUT.u0;cam.az=U.az;cam.el=U.el;cam.dist=U.d;cam.dgoal=U.dgoal;cam.pov=U.pov;
  CUT.active=false;CUT.phase='';CUT.xp=[0,0,0];CUT.xr=new Float32Array([1,0,0,0,1,0,0,0,1]);CUT.nCap=0;CUT.P=null;
  document.body.classList.remove('cut');
  const r=CUT.res;CUT.res=null;if(r)r();
}
function playCutscene(job){
  if(CUT.active)return Promise.resolve();
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
  return new Promise(res=>{
    const C=getCamera();
    CUT.u0={az:cam.az,el:cam.el,d:cam.dist,dgoal:cam.dgoal,pov:cam.pov?cam.pov.slice():null,pivot:C.pivot.slice()};
    cutSetup();
    Object.assign(CUT,{active:true,frozen:false,phase:'in',t:0,tH:0,tO:0,sw:0,jobDone:false,abort:false,skip:false,res,prog:0});
    document.body.classList.add('cut');
    job.then(r=>{CUT.jobDone=true;if(r&&r.err)CUT.abort=true;},()=>{CUT.jobDone=true;CUT.abort=true;});
    cutPose();
  });
}

/* debugging / tests: freeze the cutscene at a given time (tau, in the 'in' timeline) and optionally inside the hold */
function cutSeek(tau,o){
  o=o||{};
  if(!CUT.active)playCutscene(new Promise(()=>{}));
  CUT.frozen=true;CUT.phase=o.hold?'hold':'in';CUT.t=tau;CUT.tH=o.tH||0;CUT.sw=o.sw||0;cutPose();resetAccum();
}
