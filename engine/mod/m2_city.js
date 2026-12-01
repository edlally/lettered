/* ====================================================================
   PART 2 — the street (static geometry, layout constants, obstacles)
   World: metres. Ring at the origin on the SOUTH pavement.
   x runs along the street, z across it (+z = south / behind the default camera).
   ==================================================================== */
const K_BOX=0,K_CYL=1,K_PYR=2,K_SPH=3,K_TOR=4;
const CITY={zS:10.5,zN:-18.5,kS:-2.0,kN:-9.0,zebra:[-12.5,-9.5],laneE:-3.6,laneW:-7.4,xEnd:63,
  sun:vN([0.78,0.52,0.34]),GH:4.2,FH:3.35};
const lin=h=>{const n=parseInt(h.slice(1),16);return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255].map(v=>Math.pow(v,2.2));};
const PAL={
  facade:['#F0E1C4','#EBCE86','#E2A9A2','#AEC8DC','#BAD6C2','#EFC2A0','#E3D1B2','#D8C6DC'].map(lin),
  slate:lin('#6F7C8E'),brick:lin('#C69A86'),darkGreen:lin('#2C3B35'),iron:lin('#2A2D33'),wood:lin('#B98B5E'),
  cream:lin('#F4ECDD'),teal:lin('#2E6F70'),mustard:lin('#E0B13C'),blush:lin('#E9B4B0'),mint:lin('#A9D3C0'),
  terracotta:lin('#C9694F'),navy:lin('#2D3B5E'),lamp:lin('#FFE2A8'),leafs:['#9CC79A','#A9D0A0','#8DBB92','#B3D6A6'].map(lin),
  trunk:lin('#7A6658')};
const GLOSS=c=>[c[0],c[1],c[2],6];
const world={stat:null,statS:null,statN:null,dyn:null,obstacles:[],doors:{N:[],S:[]},chairs:[],tables:[],benches:[],cafe:{door:null},trees:[]};
function newLayers(){const L={prim:[],cap:new Inst(20)};for(let k=0;k<5;k++)L.prim.push(new Inst(24));return L;}

function buildStreet(){
  const R=mulberry(20261124);world.stat=newLayers();world.statS=newLayers();world.statN=newLayers();world.dyn=newLayers();const S=world.stat;
  const obst=world.obstacles;
  /* ---------------- terraced building rows (Haussmann-ish proportions) */
  for(const side of [1,-1]){
    let x=-76,k=side>0?3:0;
    while(x<76){
      const w=9+R()*7;
      const floors=side>0?3+((R()*2)|0):4+((R()*3)|0);
      const H=CITY.GH+(floors-1)*CITY.FH+1.0, depth=15;
      const cx=x+w/2, cz=side>0?CITY.zS+depth/2:CITY.zN-depth/2;
      k+=1+((R()*2)|0);const col=PAL.facade[k%PAL.facade.length];
      const nb=Math.max(2,Math.round(w/2.7)),door=Math.floor(R()*nb);
      const fac=[floors,R()<0.5?1:0,door,(R()*6)|0];
      const SB=side>0?world.statS:world.statN;
      addPrim(SB.prim[K_BOX],[cx,H/2,cz],AX_ID,[w/2,H/2,depth/2,1],[col[0],col[1],col[2],1],fac);
      const rh=1.3+R()*0.7;
      addPrim(SB.prim[K_PYR],[cx,H+rh,cz],AX_ID,[w/2/0.7071,rh,depth/2/0.7071,0.15],[PAL.slate[0],PAL.slate[1],PAL.slate[2],2],null);
      for(let c=0;c<1+((R()*2)|0);c++){const px=cx+(R()-0.5)*w*0.6,pz=cz+(side>0?1:-1)*(1+R()*4);
        addPrim(SB.prim[K_BOX],[px,H+rh+0.2,pz],AX_ID,[0.4,rh+0.9,0.4,1],[PAL.brick[0],PAL.brick[1],PAL.brick[2],0],null);}
      const bayW=w/nb,dx=cx-w/2+(door+0.5)*bayW,dz=side>0?CITY.zS-0.45:CITY.zN+0.45;
      (side>0?world.doors.S:world.doors.N).push({x:dx,z:dz,face:side>0?Math.PI:0});
      /* shop awning above the ground-floor window for about half the shops */
      if(R()<0.55){const aw=Math.min(w*0.62,6)/2,yaw=side>0?Math.PI:0;
        const ac=[PAL.terracotta,PAL.teal,PAL.mustard,PAL.navy,PAL.blush][(R()*5)|0];
        const az=side>0?CITY.zS-0.85:CITY.zN+0.85;
        const ax=axYawPitch(yaw,0.4);
        addPrim(S.prim[K_BOX],[cx+(R()-0.5)*(w-aw*2)*0.5,2.95,az],ax,[aw,0.025,0.9,1],[ac[0],ac[1],ac[2],3],[1,0,0,0]);}
      /* planter beside the door */
      if(R()<0.6){const px=dx+((R()<0.5)?-1.1:1.1),pz=side>0?CITY.zS-0.55:CITY.zN+0.55;
        addPrim(S.prim[K_BOX],[px,0.28,pz],AX_ID,[0.42,0.28,0.24,1],[PAL.terracotta[0],PAL.terracotta[1],PAL.terracotta[2],0],null);
        for(let f=0;f<3;f++)addPrim(S.prim[K_SPH],[px+(f-1)*0.24,0.66+R()*0.1,pz],AX_ID,[0.2,0.2,0.2,1],[0.9,0.5+R()*0.3,0.55,0],null);
        obst.push({x:px,z:pz,r:0.5});}
      x+=w;
    }
  }
  /* ---------------- lamp posts */
  const lampAt=(x,z,dirZ)=>{
    addCap(S.cap,[x,4.7,z],[x,0,z],0.065,0.065,1.5,GLOSS(PAL.darkGreen),[0,0,1],0);
    addPrim(S.prim[K_CYL],[x,0.3,z],AX_ID,[0.14,0.3,0.14,0.6],[PAL.darkGreen[0],PAL.darkGreen[1],PAL.darkGreen[2],6],null);
    addCap(S.cap,[x,4.75,z+dirZ*0.55],[x,4.55,z],0.04,0.04,1,GLOSS(PAL.darkGreen),[0,0,1],0);
    addPrim(S.prim[K_SPH],[x,4.78,z+dirZ*0.6],AX_ID,[0.2,0.24,0.2,1],[PAL.lamp[0]*2.2,PAL.lamp[1]*2.2,PAL.lamp[2]*2.2,5],null);
    addPrim(S.prim[K_PYR],[x,5.1,z+dirZ*0.6],AX_ID,[0.26/0.7071,0.1,0.26/0.7071,0.1],[PAL.darkGreen[0],PAL.darkGreen[1],PAL.darkGreen[2],6],null);
    obst.push({x,z,r:0.22});};
  for(let x=-58;x<=58;x+=13.2){lampAt(x,-1.45,-1);lampAt(x+6.6,-9.55,1);}
  /* ---------------- plane trees along the north kerb */
  const R2=mulberry(99);
  for(let k=-7;k<=6;k++){const x=4.5+9*k,z=-10.3;world.trees.push({x,z});
    addCap(S.cap,[x,3.6,z],[x,0,z],0.16,0.16,1.35,PAL.trunk,[0,0,1],0);
    addCap(S.cap,[x+0.7,5.2,z+0.1],[x,3.1,z],0.07,0.07,0.8,PAL.trunk,[0,0,1],0);
    addCap(S.cap,[x-0.7,5.0,z-0.1],[x,3.2,z],0.07,0.07,0.8,PAL.trunk,[0,0,1],0);
    for(let b=0;b<6;b++){const c=PAL.leafs[(R2()*4)|0],a=b/6*Math.PI*2+R2(),rr=b===0?0:1.1+R2()*0.35;
      const rad=1.4+R2()*0.45;
      addPrim(S.prim[K_SPH],[x+Math.cos(a)*rr,5.6+R2()*1.6+(b===0?0.7:0),z+Math.sin(a)*rr*0.9],AX_ID,[rad,rad*0.82,rad,1],[c[0],c[1],c[2],8],null);}
    obst.push({x,z,r:0.55});}
  /* ---------------- benches (south pavement) */
  const bench=(x,z,yaw)=>{const f=fwdOf(yaw),r=rightOf(yaw),ax=axYaw(yaw);
    const at=(a,b,y)=>[x+r[0]*a+f[0]*b,y,z+r[2]*a+f[2]*b];
    addPrim(S.prim[K_BOX],at(0,0,0.45),ax,[0.9,0.025,0.22,1],[PAL.wood[0],PAL.wood[1],PAL.wood[2],0],null);
    addPrim(S.prim[K_BOX],at(0,-0.21,0.74),ax,[0.9,0.17,0.02,1],[PAL.wood[0],PAL.wood[1],PAL.wood[2],0],null);
    for(const s of [-1,1])addPrim(S.prim[K_BOX],at(s*0.8,-0.02,0.22),ax,[0.03,0.22,0.22,1],[PAL.iron[0],PAL.iron[1],PAL.iron[2],6],null);
    for(const s of [-0.5,0,0.5])obst.push({x:x+r[0]*s*1.2,z:z+r[2]*s*1.2,r:0.42});
    world.benches.push({x,z,yaw});};
  bench(17,3.0,Math.PI);bench(-26,3.0,Math.PI);bench(-30,-12.8,0);
  /* ---------------- Morris column + kiosk (north pavement) */
  addPrim(S.prim[K_CYL],[-17,0.85,-13],AX_ID,[0.78,0.85,0.78,1],[PAL.darkGreen[0]*1.5,PAL.darkGreen[1]*1.7,PAL.darkGreen[2]*1.6,0],null);
  addPrim(S.prim[K_CYL],[-17,1.0,-13],AX_ID,[0.8,0.55,0.8,1],[PAL.cream[0],PAL.cream[1],PAL.cream[2],4],null);
  addPrim(S.prim[K_PYR],[-17,2.1,-13],AX_ID,[0.95,0.35,0.95,0.15],[PAL.darkGreen[0]*1.3,PAL.darkGreen[1]*1.4,PAL.darkGreen[2]*1.4,0],null);
  addPrim(S.prim[K_SPH],[-17,2.55,-13],AX_ID,[0.1,0.1,0.1,1],[PAL.mustard[0],PAL.mustard[1],PAL.mustard[2],0],null);
  obst.push({x:-17,z:-13,r:1.0});
  addPrim(S.prim[K_BOX],[26,1.25,-14],AX_ID,[0.95,1.25,0.75,1],[PAL.blush[0],PAL.blush[1],PAL.blush[2],0],null);
  addPrim(S.prim[K_PYR],[26,2.9,-14],AX_ID,[1.3/0.7071,0.4,1.1/0.7071,0.55],[PAL.teal[0],PAL.teal[1],PAL.teal[2],2],null);
  addPrim(S.prim[K_BOX],[26,1.85,-13.2],axYawPitch(0,0.35),[0.95,0.02,0.45,1],[PAL.cream[0],PAL.cream[1],PAL.cream[2],3],[1,0,0,0]);
  for(const a of [-0.6,0,0.6])obst.push({x:26+a*1.2,z:-14,r:0.75});
  /* ---------------- bollards at the zebra */
  for(const x of [-13.4,-8.6])for(const z of [-1.7,-9.3]){
    addCap(S.cap,[x,0.75,z],[x,0,z],0.075,0.075,1,GLOSS(PAL.mustard),[0,0,1],0);obst.push({x,z,r:0.14});}
  /* ---------------- cafe terrace on the north pavement */
  const tpos=[[-3,-13.7],[0.2,-13.7],[3.4,-13.7],[6.6,-13.7],[9.8,-13.7],[-1.4,-16.0],[1.8,-16.0],[5,-16.0],[8.2,-16.0]];
  const tcol=[PAL.mint,PAL.cream,PAL.blush,PAL.mint,PAL.cream,PAL.blush,PAL.mint,PAL.cream,PAL.blush];
  const chcol=[PAL.teal,PAL.mustard];
  tpos.forEach((p,ti)=>{const [x,z]=p,tc=tcol[ti];
    addPrim(S.prim[K_CYL],[x,0.745,z],AX_ID,[0.38,0.015,0.38,1],[tc[0],tc[1],tc[2],0],null);
    addPrim(S.prim[K_CYL],[x,0.37,z],AX_ID,[0.025,0.37,0.025,1],[PAL.iron[0],PAL.iron[1],PAL.iron[2],6],null);
    addPrim(S.prim[K_CYL],[x,0.012,z],AX_ID,[0.2,0.012,0.2,1],[PAL.iron[0],PAL.iron[1],PAL.iron[2],6],null);
    obst.push({x,z,r:0.45});
    const base=((ti*0.9)%1)*0.6-0.3, n=ti%4===3?3:2, cc=chcol[ti%2];
    const T={x,z,chairs:[]};
    for(let c=0;c<n;c++){const ang=(n===2?[0,Math.PI]:[0,Math.PI*0.66,Math.PI*1.34])[c]+base+(ti%2?Math.PI/2:0);
      const cx=x+Math.sin(ang)*0.62,cz=z+Math.cos(ang)*0.62, yaw=ang+Math.PI; /* faces the table */
      const f=fwdOf(yaw),r=rightOf(yaw),ax=axYaw(yaw);
      addPrim(S.prim[K_CYL],[cx,0.45,cz],AX_ID,[0.19,0.018,0.19,1],[cc[0],cc[1],cc[2],0],null);
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])addPrim(S.prim[K_CYL],[cx+r[0]*a*0.14+f[0]*b*0.14,0.225,cz+r[2]*a*0.14+f[2]*b*0.14],AX_ID,[0.011,0.225,0.011,1],[PAL.iron[0],PAL.iron[1],PAL.iron[2],6],null);
      addPrim(S.prim[K_BOX],[cx-f[0]*0.18,0.72,cz-f[2]*0.18],ax,[0.17,0.13,0.012,1],[cc[0],cc[1],cc[2],0],null);
      addPrim(S.prim[K_BOX],[cx-f[0]*0.18,0.5,cz-f[2]*0.18],ax,[0.012,0.1,0.012,1],[PAL.iron[0],PAL.iron[1],PAL.iron[2],6],null);
      obst.push({x:cx,z:cz,r:0.3});
      const ch={x:cx,z:cz,yaw,table:T,i:c,free:true};T.chairs.push(ch);world.chairs.push(ch);}
    world.tables.push(T);});
  /* awning over the cafe door/windows */
  addPrim(S.prim[K_BOX],[3.5,3.15,CITY.zN+1.0],axYawPitch(0,0.33),[9.2,0.025,1.05,1],[PAL.cream[0],PAL.cream[1],PAL.cream[2],3],[2,0,0,0]);
  /* distant church tower in the haze */
  addPrim(S.prim[K_BOX],[-98,16,-40],AX_ID,[4,16,4,1],[PAL.facade[6][0],PAL.facade[6][1],PAL.facade[6][2],0],null);
  addPrim(S.prim[K_PYR],[-98,40,-40],AX_ID,[4.2/0.7071,10,4.2/0.7071,0.04],[PAL.slate[0],PAL.slate[1],PAL.slate[2],2],null);
  addPrim(S.prim[K_BOX],[104,14,-52],AX_ID,[7,14,5,1],[PAL.facade[1][0],PAL.facade[1][1],PAL.facade[1][2],0],null);
  addPrim(S.prim[K_PYR],[104,30,-52],AX_ID,[7/0.7071,5,5/0.7071,0.3],[PAL.slate[0],PAL.slate[1],PAL.slate[2],2],null);
  /* the ring keeps clear of pedestrians */
  obst.push({x:0,z:0,r:0.5});
}
