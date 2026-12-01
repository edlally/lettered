/* ====================================================================
   PART 4 — people: appearance, procedural gait (distance-phased, foot-locked,
            two-bone IK), seated cafe poses, cyclist, drawing into capsule batches.
   Segment ratios after Drillis & Contini (fractions of stature H):
     thigh .245  shank .246  ankle height .039  upper arm .186  forearm .146  hand .108
     shoulder height .818  head centre .935  shoulder breadth .259
   ==================================================================== */
const SKINS=['#F2CDB0','#E5AD87','#C68C64','#9A6B49','#6E4630','#EBBF9F'].map(lin);
const HAIRS=['#1C1613','#3A261A','#5A3A22','#C9A263','#9B4A26','#A9A8AA','#E9E3D6'].map(lin);
const TOPS=['#E6B94A','#E6A9A8','#9DBCE2','#A6C29E','#F1E9D6','#8B3340','#2F4268','#CF7556','#2F6F70','#B7A6D6','#464A52','#C79B61','#F4F1EA','#D8845C'].map(lin);
const BOTS=['#3A4A70','#2B3350','#C3B08B','#3F4249','#EFE7D6','#1C1D21','#6C7050','#7C3744','#5B7A8C'].map(lin);
const SHOES=['#F2EFE8','#2A2A2E','#7A4B2E','#C46A4A','#E4C15A','#3A4A70'].map(lin);
const pick=(R,a)=>a[(R()*a.length)|0];
function makeAppearance(R,role){
  const child=role==='child';
  const H=child?1.1+R()*0.1:clamp(1.72+(R()+R()+R()-1.5)*0.16,1.55,1.93);
  const ap={H,b:child?0.9:0.92+R()*0.2,skin:pick(R,SKINS),hair:pick(R,HAIRS),top:pick(R,TOPS),bottom:pick(R,BOTS),shoes:pick(R,SHOES),
    hairStyle:['short','short','long','bun','bald','short'][(R()*6)|0],coat:null,coatLen:0.14,skirt:false,sleeves:R()<0.5,bag:'none',cup:false,hat:null,
    stepK:0.93+R()*0.14,armK:0.7+R()*0.6,slouch:R()*0.05,elbow:0.1+R()*0.12,v0:child?0.95:1.12+R()*0.34,phone:false};
  if(role==='waiter'){ap.top=lin('#F4F1EA');ap.bottom=lin('#1C1D21');ap.sleeves=true;ap.hairStyle='short';}
  else if(role==='rider'){ap.top=lin('#3E7FA3');ap.sleeves=true;ap.bottom=lin('#2B3350');ap.hairStyle='bun';}
  else if(!child){
    const r=R();
    if(r<0.3){ap.coat=pick(R,[...TOPS,...BOTS]);ap.coatLen=R()<0.5?0.13:0.225;ap.sleeves=true;}
    else if(r<0.5){ap.skirt=true;}
    const b=R();ap.bag=b<0.22?'shoulder':b<0.32?'backpack':b<0.42?'tote':'none';
    ap.cup=R()<0.12&&ap.bag!=='tote';ap.hat=R()<0.1?pick(R,[lin('#E8D9B5'),lin('#2F4268'),lin('#C46A4A')]):null;
    ap.phone=R()<0.07&&!ap.cup;
  }
  if(child){ap.hairStyle='short';ap.top=pick(R,[lin('#E6B94A'),lin('#CF7556'),lin('#9DBCE2')]);}
  return ap;
}
const C_WHITE=lin('#F6F2EA'),C_DARK=lin('#26282D'),C_COFFEE=lin('#3A2418'),C_PAPER=lin('#EFE9DA');
/* ---------------------------------------------------------- body renderer */
function renderBody(P,B){
  const ap=P.ap,H=ap.H,b=ap.b,I=world.dyn.cap,PR=world.dyn.prim;
  const fwdP=B.fwdP,rightP=[-fwdP[2],0,fwdP[0]];
  const fwdT=yawRel(fwdP,B.twist||0),rightT=[-fwdT[2],0,fwdT[0]];
  const tilt=B.tilt||0,roll=B.roll||0;
  const tu=vN(vA(vA(vM(UP,Math.cos(tilt)),vM(fwdT,Math.sin(tilt))),vM(rightT,Math.sin(roll))));
  const Pp=B.pelvis,SM=vMad(Pp,tu,0.285*H);
  const hipL=vMad(vMad(Pp,rightP,-0.078*H),UP,-0.012*H),hipR=vMad(vMad(Pp,rightP,0.078*H),UP,-0.012*H);
  const L1=0.245*H,L2=0.246*H;
  const legCol=ap.skirt&&!ap.coat?ap.skin:ap.bottom;
  /* legs */
  for(const s of [0,1]){
    const hip=s?hipR:hipL,ank=s?B.ankR:B.ankL,fd=s?B.footR:B.footL;
    const knee=ik2(hip,ank,L1,L2,vA(fwdP,vM(rightP,(s?1:-1)*0.12)));
    addCap(I,hip,knee,0.054*H*b,0.054*H*b,0.76,legCol,fwdP);
    addCap(I,knee,ank,0.042*H*b,0.042*H*b,0.62,legCol,fwdP);
    const ff=vN(vA(vM(fd.fwd,Math.cos(fd.pitch)),vM(UP,Math.sin(fd.pitch))));
    const heel=vMad(vMad(ank,fd.fwd,-0.045*H),UP,-0.022*H), toe=vMad(vMad(ank,ff,0.095*H),UP,-0.034*H+Math.min(0,fd.pitch)*0.02*H);
    addCap(I,toe,heel,0.036*H,0.03*H,0.95,ap.shoes,UP,0.4);
  }
  /* torso, pelvis, coat/skirt */
  const topCol=ap.coat||ap.top;
  addCap(I,vMad(SM,tu,0.035*H),vMad(Pp,tu,-0.01*H),0.106*H*b,0.072*H*b,0.82,topCol,fwdT);
  addCap(I,vMad(Pp,UP,0.03*H),vMad(Pp,UP,-0.055*H),0.094*H*b,0.074*H*b,0.92,ap.coat&&ap.coatLen<0.2?ap.coat:ap.bottom,fwdP);
  /* coat skirt / skirt: a flat-hemmed, gently flared frustum hanging from the waist (draped short when seated) */
  const garment=(hemDrop,hx,hz,flare,col)=>{const topY=Pp[1]+0.03*H,hemY=Pp[1]-hemDrop*H,hy=Math.max(0.015,(topY-hemY)/2);
    addPrim(PR[K_CYL],[Pp[0],(topY+hemY)/2,Pp[2]],axYaw(Math.atan2(fwdP[0],fwdP[2])),[hx*H*b,hy,hz*H*b,flare],[col[0],col[1],col[2],0],null);};
  if(ap.coat)garment(B.seated?0.075:ap.coatLen,0.112,0.088,1.2,ap.coat);
  else if(ap.skirt)garment(B.seated?0.075:0.195,0.104,0.082,1.28,ap.bottom);
  /* neck + head */
  const HC=vMad(SM,tu,0.117*H);
  addCap(I,vMad(SM,tu,0.085*H),SM,0.03*H,0.03*H,1,ap.skin,fwdT);
  const hf=yawRel(fwdT,B.headYaw||0),hp=B.headPitch||0;
  const z=vN(vA(vM(hf,Math.cos(hp)),vM(UP,Math.sin(hp))));const y=vN(vS(UP,vM(z,vD(UP,z))));const x=vX(y,z);const hax=[x,y,z];
  addBlob(I,HC,hax,0.066*H,0.07*H,ap.skin);
  addBlob(I,vMad(HC,z,0.066*H),hax,0.011*H,0.011*H,ap.skin);
  const hs=ap.hairStyle;
  if(ap.hat){addPrim(PR[K_CYL],vMad(HC,y,0.05*H),[x,y,z],[0.1*H,0.006*H,0.1*H,1],[ap.hat[0],ap.hat[1],ap.hat[2],0],null);
    addPrim(PR[K_CYL],vMad(HC,y,0.075*H),[x,y,z],[0.068*H,0.03*H,0.068*H,0.92],[ap.hat[0],ap.hat[1],ap.hat[2],0],null);}
  else if(hs!=='bald'){addBlob(I,vMad(vMad(HC,y,0.008*H),z,-0.014*H),hax,0.071*H,0.074*H,ap.hair);
    if(hs==='bun')addBlob(I,vMad(vMad(HC,y,0.07*H),z,-0.045*H),hax,0.028*H,0.028*H,ap.hair);
    if(hs==='long')addCap(I,vMad(vMad(HC,y,0.015*H),z,-0.045*H),vMad(vMad(SM,tu,-0.02*H),fwdT,-0.07*H),0.062*H,0.034*H,0.8,ap.hair,z);}
  /* arms */
  const A1=0.186*H,A2=0.166*H;const sleeveCol=ap.sleeves||ap.coat?topCol:ap.skin;
  const wr=[B.wristL,B.wristR];
  for(const s of [0,1]){
    const S=vMad(vMad(SM,rightT,(s?1:-1)*0.128*H),tu,-0.028*H);
    const W=wr[s];const E=ik2(S,W,A1,A2,vA(vM(fwdT,-1),vM(rightT,(s?1:-1)*0.7)));
    addCap(I,S,E,0.035*H*b,0.035*H*b,0.78,ap.sleeves||ap.coat?topCol:topCol,fwdT);
    addCap(I,E,W,0.027*H*b,0.027*H*b,0.8,sleeveCol,fwdT);
    const fd=vN(vS(W,E));addBlob(I,vMad(W,fd,0.036*H),[x,y,z],0.026*H,0.026*H,ap.skin);
    const it=s?B.itemR:B.itemL;
    if(it)drawItem(P,it,vMad(W,fd,0.04*H),fwdT,fd,H);
  }
  if(ap.bag==='shoulder'){const sd=(P.id&1)?1:-1;addPrim(PR[K_BOX],vMad(vMad(vMad(Pp,rightP,sd*0.145*H),UP,-0.06*H),fwdP,-0.01*H),axYaw(Math.atan2(fwdP[0],fwdP[2])),[0.018*H,0.06*H,0.065*H,1],[0.62,0.34,0.2,0],null);
    addCap(I,vMad(SM,rightT,-sd*0.12*H),vMad(vMad(Pp,rightP,sd*0.145*H),UP,0.0),0.006*H,0.006*H,1,[0.3,0.2,0.12],fwdT,0);}
  if(ap.bag==='backpack')addPrim(PR[K_BOX],vMad(vMad(SM,tu,-0.1*H),fwdT,-0.1*H),axYaw(Math.atan2(fwdT[0],fwdT[2])),[0.085*H,0.1*H,0.04*H,1],[0.3,0.38,0.5,0],null);
  if(ap.bag==='tote'&&!B.itemR)addPrim(PR[K_BOX],vMad(B.wristR,UP,-0.15*H),axYaw(Math.atan2(fwdT[0],fwdT[2])+0.3*Math.sin((B.sw||0))),[0.07*H,0.075*H,0.02*H,1],[0.9,0.85,0.7,0],null);
}
function drawItem(P,it,pos,fwdT,fd,H){const PR=world.dyn.prim,yaw=Math.atan2(fwdT[0],fwdT[2]);
  if(it==='cup'){addPrim(PR[K_CYL],vMad(pos,UP,0.0),AX_ID,[0.034,0.052,0.034,0.78],[C_WHITE[0],C_WHITE[1],C_WHITE[2],0],null);
    addPrim(PR[K_CYL],vMad(pos,UP,0.056),AX_ID,[0.036,0.006,0.036,1],[C_DARK[0],C_DARK[1],C_DARK[2],0],null);}
  else if(it==='tray'){addPrim(PR[K_BOX],vMad(pos,UP,0.03),axYaw(yaw),[0.21,0.008,0.15,1],[0.8,0.8,0.82,0],null);
    for(const dx of [-0.08,0.08]){const q=vMad(vMad(vMad(pos,UP,0.075),[Math.cos(yaw),0,-Math.sin(yaw)],dx),fwdT,0.0);
      addPrim(PR[K_CYL],q,AX_ID,[0.034,0.04,0.034,0.78],[C_WHITE[0],C_WHITE[1],C_WHITE[2],0],null);}}
  else if(it==='phone'){addPrim(PR[K_BOX],pos,axYaw(yaw),[0.03,0.005,0.062,1],[C_DARK[0],C_DARK[1],C_DARK[2],0],null);}
  else if(it==='paper'){addPrim(PR[K_BOX],pos,axYawPitch(yaw,-0.9),[0.2,0.004,0.15,1],[C_PAPER[0],C_PAPER[1],C_PAPER[2],0],null);}
}
/* ---------------------------------------------------------- gait */
const A0=0.039;
function gaitFoot(phi,S,E,stepH,H){ /* returns {x,lift,pitch}; phi in [0,1); stance first */
  let x,lift=0,pitch=0;
  if(phi<S){const u=phi/S;x=lerp(E*0.52,-E*0.48,u);
    pitch=(1-smooth(0,0.14,u))*0.30-smooth(0.62,1,u)*0.62;lift=smooth(0.7,1,u)*0.04*H;}
  else{const u=(phi-S)/(1-S),e=u*u*(3-2*u);x=lerp(-E*0.48,E*0.52,e);
    lift=Math.max(0,1-u*3)*0.04*H+Math.sin(Math.PI*u)*stepH;pitch=lerp(-0.62,0.30,smooth(0,1,u));}
  return {x,lift,pitch};}
/* P: {x,z,yaw,vs(smoothed speed),phi,gw,tm,lookYaw,turn,act,id,ap}  */
function bodyLoco(P,dt,dist){
  const ap=P.ap,H=ap.H,v=P.vs;
  const step=0.415*H*Math.pow(clamp(v,0.25,2.4)/1.3,0.5)*ap.stepK,Ls=2*step;
  P.phi=(P.phi+dist/Ls)%1;if(P.phi<0)P.phi+=1;
  const gwT=smooth(0.1,0.42,v);P.gw+=(gwT-P.gw)*Math.min(1,dt*7);const gw=P.gw;
  const S=clamp(0.62-0.04*(v-1.0),0.5,0.66),E=Ls*S*0.8,stepH=0.045*H*clamp(v/1.3,0.5,1.3);
  const fwd=fwdOf(P.yaw),right=[-fwd[2],0,fwd[0]],ph=P.phi,tm=P.tm;
  const vf=clamp(v/1.3,0,1.3)*gw;
  const dp=0.085*vf*Math.cos(2*Math.PI*ph),fwdP=yawRel(fwd,dp);
  const lat=0.072*H,idleX=[-0.01*H,0.03*H];
  const L1=0.245*H,L2=0.246*H,xmax=E*0.55;
  const hipStand=A0*H+(L1+L2)*0.985, hipGait=A0*H+Math.sqrt(Math.max(0.04,Math.pow((L1+L2)*0.992,2)-xmax*xmax));
  const bob=0.035*H*(clamp(v/1.3,0.3,1.4))*(0.5-0.5*Math.cos(4*Math.PI*ph))*gw;
  const idleSway=(1-gw)*0.012*H*Math.sin(tm*0.7+P.id);
  const hipH=lerp(hipStand,hipGait,gw)+bob;
  const sway=-0.02*H*vf*Math.sin(2*Math.PI*ph);
  const pel=[P.x+right[0]*(sway+idleSway),hipH,P.z+right[2]*(sway+idleSway)];
  const feet=[];
  for(const s of [0,1]){const g=gaitFoot((ph+(s?0.5:0))%1,S,E,stepH,H);
    const x=lerp(idleX[s],g.x,gw),lift=g.lift*gw,pitch=g.pitch*gw;
    const side=(s?1:-1)*(lat);
    const a=[P.x+fwd[0]*x+right[0]*side,A0*H+lift,P.z+fwd[2]*x+right[2]*side];
    feet.push({a,f:{fwd:fwd,pitch}});}
  /* arms */
  const tilt=(0.03+0.05*clamp(v/1.4,0,1.2))*gw+ap.slouch+(P.act==='phone'?0.12:0)+(1-gw)*0.0;
  const roll=clamp(-P.turn*0.035,-0.14,0.14)+0.02*vf*Math.sin(2*Math.PI*ph);
  const twist=-0.17*vf*Math.cos(2*Math.PI*ph);
  const fwdT=yawRel(fwdP,twist),rightT=[-fwdT[2],0,fwdT[0]];
  const tu=vN(vA(vA(vM(UP,Math.cos(tilt)),vM(fwdT,Math.sin(tilt))),vM(rightT,Math.sin(roll))));
  const SM=vMad(pel,tu,0.285*H);
  const A1=0.186*H,A2=0.166*H,Aa=0.5*clamp(v/1.3,0.2,1.3)*ap.armK*gw+0.04;
  const wrist=[null,null];
  for(const s of [0,1]){
    const sg=s?1:-1;const al=(s?1:-1)*Aa*Math.cos(2*Math.PI*ph); /* right arm forward when left foot forward */
    const flex=ap.elbow+gw*(0.12+0.38*(0.5+0.5*Math.cos(2*Math.PI*ph+(s?0.4:Math.PI+0.4))));
    const S0=vMad(vMad(SM,rightT,sg*0.128*H),tu,-0.028*H);
    const dU=vN(vA(vA(vM(tu,-Math.cos(al)),vM(fwdT,Math.sin(al))),vM(rightT,sg*0.1)));
    const dF=vN(vA(vA(vM(tu,-Math.cos(al+flex)),vM(fwdT,Math.sin(al+flex))),vM(rightT,sg*0.06)));
    wrist[s]=vMad(vMad(S0,dU,A1),dF,A2);}
  const B={fwdP,tilt,roll,twist,pelvis:pel,ankL:feet[0].a,ankR:feet[1].a,footL:feet[0].f,footR:feet[1].f,
    headYaw:P.lookYaw,headPitch:P.act==='phone'?-0.45:0.0,wristL:wrist[0],wristR:wrist[1],sw:2*Math.PI*ph};
  const handAt=(sgn,fw,up,sd)=>vA(vA(vMad(SM,fwdT,fw*H),vM(tu,up*H)),vM(rightT,sgn*sd*H));
  if(P.act==='phone'){B.wristR=handAt(1,0.17,-0.1,0.05);B.itemR='phone';B.wristL=handAt(-1,0.16,-0.14,0.0);B.headYaw=0;}
  else if(ap.cup&&P.act!=='chat'){B.wristL=handAt(-1,0.15,-0.115,0.06);B.itemL='cup';}
  else if(P.act==='tray'){B.wristR=handAt(1,0.2,-0.17,0.08);B.itemR='tray';B.wristL=handAt(-1,0.22,-0.18,0.14);}
  else if(P.act==='chat'||P.act==='look'){
    const sp=P.speaking?1:0.25,t=tm+P.id;
    const g=(f,ph)=>Math.sin(2*Math.PI*f*t+ph);
    B.wristR=vA(handAt(1,0.17+0.05*g(0.7,1)*sp,-0.07+0.06*g(1.3,2)*sp+0.03*sp,0.1+0.04*g(0.9,0)*sp),[0,0,0]);
    B.wristL=handAt(-1,0.13+0.02*g(0.5,3)*sp,-0.19+0.04*g(1.1,1)*sp,0.1);
    B.headPitch=0.05*g(1.7,0)*sp;
    if(ap.cup){B.itemL='cup';B.wristL=handAt(-1,0.16,-0.115,0.05);}
  }
  renderBody(P,B);
}
/* ---------------------------------------------------------- seated (cafe / bench) */
function bodySit(P,chair,tm,dt){
  const ap=P.ap,H=ap.H,S=P.sit;const yaw=chair.yaw,fwd=fwdOf(yaw),right=[-fwd[2],0,fwd[0]];
  S.t+=dt;
  if(S.t>=S.dur){S.t=0;const T=chair.table,partnerBusy=T&&T.chairs.some(c=>c!==chair&&c.person&&c.person.sit.kind==='talk');
    const r=Math.random();
    S.kind=r<(partnerBusy?0.18:0.62)?'talk':r<0.8?'sip':r<0.9?'look':partnerBusy?'listen':'talk';
    if(P.ap.phone&&r>0.93)S.kind='phone';
    S.dur=S.kind==='sip'?4.4:S.kind==='talk'?5+Math.random()*7:S.kind==='phone'?6+Math.random()*5:3+Math.random()*4;
    if(S.kind==='look')S.lookTo=(Math.random()-0.5)*1.6;}
  const k=S.kind,u=S.t;
  const hipY=0.455+0.08*H;
  const pel=[chair.x-fwd[0]*0.035,hipY,chair.z-fwd[2]*0.035];
  const lat=0.085*H;
  const ank=(s)=>{const sg=s?1:-1;return [chair.x+fwd[0]*0.3*H*1.0+right[0]*sg*lat*1.2,A0*H,chair.z+fwd[2]*0.3*H*1.0+right[2]*sg*lat*1.2];};
  let tilt=0.03+(k==='sip'?0.05:0)+(k==='listen'?0.1:0)+(k==='phone'?0.2:0)+(k==='talk'?0.09:0);
  const tmx=tm+P.id*3.1;
  const laugh=k==='talk'&&Math.sin(tmx*0.37)>0.93?0.03*Math.sin(tmx*22):0;tilt+=laugh;
  const fwdT=fwd,rightT=right,tu=vN(vA(vM(UP,Math.cos(tilt)),vM(fwdT,Math.sin(tilt))));
  const SM=vMad(pel,tu,0.285*H),HC=vMad(SM,tu,0.117*H);
  const T=chair.table;const rest=(sg)=>[chair.x+fwd[0]*0.30+right[0]*sg*0.15,0.775,chair.z+fwd[2]*0.30+right[2]*sg*0.15];
  const cupPos=[T.x-fwd[0]*0.2+right[0]*(-0.08*(chair.i%2?-1:1)),0.79,T.z-fwd[2]*0.2+right[2]*(-0.08*(chair.i%2?-1:1))];
  let wL=rest(-1),wR=rest(1),itemR=null,itemL=null,headYaw=0,headPitch=0;
  const g=(f,ph)=>Math.sin(2*Math.PI*f*tmx+ph);
  const partner=T.chairs.find(c=>c!==chair&&c.person);
  let toP=0;if(partner){const d=[partner.x-chair.x,partner.z-chair.z];toP=angDiff(Math.atan2(d[0],d[1]),yaw)*0.75;}
  if(k==='talk'){wR=vA(rest(1),[right[0]*0.07*g(0.9,0)+fwd[0]*0.06*g(0.6,1),0.14+0.07*g(1.3,2),right[2]*0.07*g(0.9,0)+fwd[2]*0.06*g(0.6,1)]);
    wL=vA(rest(-1),[fwd[0]*0.03*g(0.5,2),0.05+0.03*g(1.1,1),fwd[2]*0.03*g(0.5,2)]);headYaw=toP+0.08*g(0.4,0);headPitch=0.07*g(2.1,0);}
  else if(k==='listen'){headYaw=toP;headPitch=0.07*Math.max(0,g(0.8,0));}
  else if(k==='look'){headYaw=S.lookTo*smooth(0,0.5,u)*(1-smooth(S.dur-0.8,S.dur,u));}
  else if(k==='phone'){const ph=handAtBody(pel,tu,fwdT,rightT,H);wR=ph.r;wL=ph.l;itemR='phone';headPitch=-0.5;}
  else if(k==='sip'){
    const mouth=vMad(vMad(HC,fwd,0.07*H),UP,-0.03*H);
    const e=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
    const reach=e(0,0.9,u),lift=e(0.9,1.9,u),lower=e(2.9,3.8,u),back=e(3.8,4.4,u);
    let h=vLerp(rest(1),cupPos,reach);h=vLerp(h,mouth,lift*(1-lower));h=vLerp(h,cupPos,lower*0+0);
    if(u>=2.9&&u<3.8)h=vLerp(mouth,cupPos,lower);else if(u>=3.8)h=vLerp(cupPos,rest(1),back);
    wR=h;itemR=(u>0.8&&u<3.9)?'cup':null;headPitch=0.2*e(1.3,1.9,u)*(1-e(2.9,3.4,u));
  }
  const B={fwdP:fwd,tilt,roll:0,twist:0,pelvis:pel,ankL:ank(0),ankR:ank(1),footL:{fwd:fwd,pitch:0.08},footR:{fwd:fwd,pitch:0.08},
    headYaw,headPitch,wristL:wL,wristR:wR,itemR,itemL,seated:true};
  renderBody(P,B);
  /* cup on the table when it is not in a hand */
  if(!(itemR==='cup'))addPrim(world.dyn.prim[K_CYL],[cupPos[0],0.8,cupPos[2]],AX_ID,[0.034,0.032,0.034,0.78],[C_WHITE[0],C_WHITE[1],C_WHITE[2],0],null);
}
function handAtBody(pel,tu,fwdT,rightT,H){const SM=vMad(pel,tu,0.285*H);const f=(sg,fw,up,sd)=>vA(vA(vMad(SM,fwdT,fw*H),vM(tu,up*H)),vM(rightT,sg*sd*H));return {r:f(1,0.16,-0.12,0.04),l:f(-1,0.15,-0.16,0.0)};}
/* bench reader */
function bodyRead(P,bench,tm,dt){
  const ap=P.ap,H=ap.H,yaw=bench.yaw,fwd=fwdOf(yaw),right=[-fwd[2],0,fwd[0]];
  const pel=[bench.x+fwd[0]*0.0-fwd[0]*0.05,0.455+0.08*H,bench.z-fwd[2]*0.05];
  const ank=s=>[bench.x+fwd[0]*0.3*H+right[0]*(s?1:-1)*0.1*H,A0*H,bench.z+fwd[2]*0.3*H+right[2]*(s?1:-1)*0.1*H];
  const tilt=0.1,fwdT=fwd,rightT=right,tu=vN(vA(vM(UP,Math.cos(tilt)),vM(fwdT,Math.sin(tilt))));
  const SM=vMad(pel,tu,0.285*H),turn=Math.max(0,Math.sin(tm*0.25))>0.97?1:0;
  const hold=vMad(vMad(SM,fwdT,0.22*H),tu,-0.16*H);
  const B={fwdP:fwd,tilt,roll:0,twist:0,pelvis:pel,ankL:ank(0),ankR:ank(1),footL:{fwd,pitch:0.08},footR:{fwd,pitch:0.08},
    headYaw:0.1*Math.sin(tm*0.4),headPitch:-0.45,wristL:vMad(hold,rightT,-0.1),wristR:vMad(hold,rightT,0.1),itemR:'paper',seated:true};
  renderBody(P,B);
}
/* ---------------------------------------------------------- bicycle + rider */
function drawBike(Bk,dt){
  const PR=world.dyn.prim,I=world.dyn.cap;const f=fwdOf(Bk.yaw),r=[-f[2],0,f[0]];
  const O=[Bk.x,0,Bk.z];const at=(a,y,s)=>vA(vA(vMad(O,f,a),[0,y,0]),vM(r,s||0));
  const frame=[...lin('#2F7B7C'),6],dark=lin('#1E2023'),steel=[...lin('#B9BCC2'),7],brown=lin('#7A4B2E');
  const rw=at(-0.52,0.34),fw=at(0.54,0.34),bb=at(0,0.3),st=at(-0.2,0.88),ht=at(0.43,0.96),hb=at(0.47,0.82);
  addCap(I,st,bb,0.017,0.017,1,frame,r,0);addCap(I,ht,st,0.016,0.016,1,frame,r,0);addCap(I,hb,bb,0.019,0.019,1,frame,r,0);
  addCap(I,rw,bb,0.012,0.012,1,frame,r,0);addCap(I,rw,st,0.011,0.011,1,frame,r,0);
  addCap(I,fw,hb,0.012,0.012,1,steel,r,0);addCap(I,at(0.42,1.03),at(0.46,0.9),0.012,0.012,1,steel,r,0);
  addCap(I,at(0.4,1.03,0.3),at(0.4,1.03,-0.3),0.011,0.011,1,steel,f,0);
  addCap(I,at(0.4,1.03,0.34),at(0.4,1.03,0.25),0.016,0.016,1,dark,f,0);addCap(I,at(0.4,1.03,-0.34),at(0.4,1.03,-0.25),0.016,0.016,1,dark,f,0);
  addCap(I,at(-0.2,0.93),at(-0.2,0.88),0.01,0.01,1,steel,r,0);
  addCap(I,at(-0.1,0.925),at(-0.3,0.925),0.05,0.04,0.8,brown,r,0.3);
  const ww=(c,ang)=>{const ax=[f,[0,1,0],r];
    /* tyre: torus lies in the f/up plane -> axes: torus local y = r (axle), x=f, z=up */
    addPrim(PR[K_TOR],c,[f,r,[0,1,0]],[0.34,0.34,0.34,1],[dark[0],dark[1],dark[2],0],null);
    addPrim(PR[K_TOR],c,[f,r,[0,1,0]],[0.29,0.29,0.29,1],[steel[0],steel[1],steel[2],7],null);
    for(let k=0;k<6;k++){const a=ang+k*Math.PI/6*2/2;const d=vA(vM(f,Math.cos(a)),vM([0,1,0],Math.sin(a)));const n=vX(r,d);
      addPrim(PR[K_BOX],c,[d,n,r],[0.29,0.0015,0.0015,1],[steel[0],steel[1],steel[2],7],null);}};
  ww(rw,Bk.wheel);ww(fw,Bk.wheel);
  /* basket */
  addPrim(PR[K_BOX],at(0.5,1.1),axYaw(Bk.yaw),[0.17,0.09,0.14,1],[0.78,0.62,0.4,0],null);
  /* rider */
  const P=Bk.rider,H=P.ap.H;
  const crank=Bk.crank,cl=0.17,ped=(s)=>{const a=crank+(s?Math.PI:0);return vA(vA(vMad(bb,f,Math.cos(a)*cl),[0,Math.sin(a)*cl,0]),vM(r,(s?1:-1)*0.12));};
  const ankle=s=>vMad(ped(s),[0,1,0],0.085);
  const pel=at(-0.2,0.95+0.03*H);
  const tilt=0.5,fwdT=f,rightT=r,tu=vN(vA(vM(UP,Math.cos(tilt)),vM(fwdT,Math.sin(tilt))));
  const SM=vMad(pel,tu,0.285*H);
  const grip=s=>at(0.4,1.04,(s?1:-1)*0.3);
  const B={fwdP:f,tilt,roll:0,twist:0,pelvis:pel,ankL:ankle(0),ankR:ankle(1),footL:{fwd:f,pitch:-0.15},footR:{fwd:f,pitch:-0.15},
    headYaw:0,headPitch:0.35,wristL:grip(0),wristR:grip(1)};
  renderBody(P,B);
}
