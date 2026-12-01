/* ====================================================================
   PART 5 — the crowd. Global routes: A* on a cost grid (zebra-only crossings),
   local steering: ORCA with static circles for furniture; behaviours on top.
   ==================================================================== */
const crowd={walkers:[],sitters:[],readers:[],cyclist:null,waiter:null,nav:null,R:mulberry(31337),t:0,meetT:12,idc:1,revealed:false};
class Walker{
  constructor(ap){this.id=crowd.idc++;this.ap=ap;this.v0=ap.v0;this.x=0;this.z=0;this.vx=0;this.vz=0;this.yaw=0;this.vs=0;this.phi=Math.random();this.gw=0;this.tm=Math.random()*100;
    this.lookYaw=0;this.lookT=0;this.lookGoal=0;this.turn=0;this.r=ap.H<1.4?0.22:0.27;this.maxSpeed=1.75;this.tasks=[];this.path=null;this.pi=0;this.act=null;this.speaking=false;this.spkT=0;
    this.active=false;this.timer=0;this.leader=null;this.slot=0;this.followers=[];this.waitT=0;this.face=null;this.noise=Math.random()*6;this.role='walker';this.pvx=0;this.pvz=0;this.nvx=0;this.nvz=0;this.dir=1;}
}
const RS=()=>crowd.R;
function sidewalkBand(side){return side>0?[1.2,7.5]:[-16.8,-11.8];}
function placeFree(side,avoidX){const nav=crowd.nav,R=RS();
  for(let k=0;k<80;k++){const [a,b]=sidewalkBand(side);const x=(R()-0.5)*110,z=lerp(a,b,R());
    if(avoidX&&Math.abs(x-avoidX)<8)continue;const i=nav.ci(x,z);if(i<0||nav.blocked[i]||nav.cost[i]>1.5)continue;
    if(crowd.walkers.some(w=>w.active&&Math.hypot(w.x-x,w.z-z)<1.4))continue;return [x,z];}
  return [(R()-0.5)*100,lerp(...sidewalkBand(side),R())];}
function planTrip(w){
  const R=RS(),nav=crowd.nav,side=w.z>-5.5?1:-1,dir=w.dir||(R()<0.5?1:-1);w.dir=dir;const T=[];
  const [zb0,zb1]=sidewalkBand(side);const lane=lerp(zb0,zb1,R());
  const endGoal=(sd,x)=>({k:'go',x,z:lerp(...sidewalkBand(sd),R())});
  const r=R();
  if(r<0.14){ /* window shopping */
    let x=(R()-0.5)*100;if(Math.abs(x-3)<9)x+=x>3?14:-14;
    T.push({k:'go',x,z:side>0?CITY.zS-1.3:CITY.zN+1.3},{k:'wait',t:6+R()*8,act:'look',face:side>0?0:Math.PI});
  }else if(r<0.26){ /* pop into a shop */
    const doors=side>0?world.doors.S:world.doors.N;let best=null,bd=1e9;
    for(const d of doors){const dd=Math.abs(d.x-w.x)+R()*40;if(dd<bd&&Math.abs(d.x-w.x)<45){bd=dd;best=d;}}
    if(best){T.push({k:'go',x:best.x,z:best.z+(side>0?-0.5:0.5)},{k:'enter'});w.tasks=T;return;}
  }else if(r<0.34){ /* stop for the phone */
    const x=w.x+dir*(6+R()*14);T.push({k:'go',x,z:lane},{k:'wait',t:5+R()*8,act:'phone',face:null});
  }else if(r<0.4){ /* stop by the advertising column */
    T.push({k:'go',x:-17,z:-11.7},{k:'wait',t:5+R()*5,act:'look',face:0});
  }
  const crossing=R()<0.28;const sd=crossing?-side:side;
  T.push(endGoal(sd,dir*61),{k:'leave'});
  w.tasks=T;
}
function respawn(w,doorExit){
  const R=RS();w.ap=makeAppearance(R,w.role==='child'?'child':'walker');w.r=w.ap.H<1.4?0.22:0.27;w.v0=w.ap.v0;
  w.dir=R()<0.5?1:-1;const side=R()<0.5?1:-1;let x,z,yaw;
  if(doorExit){const doors=side>0?world.doors.S:world.doors.N;const d=doors[(R()*doors.length)|0];x=d.x;z=d.z+(side>0?-0.7:0.7);yaw=side>0?Math.PI:0;}
  else{x=-w.dir*60;z=lerp(...sidewalkBand(side),R());yaw=w.dir>0?Math.PI/2:-Math.PI/2;}
  Object.assign(w,{x,z,vx:0,vz:0,yaw,vs:0,gw:0,active:true,path:null,tasks:[],act:null});planTrip(w);
  for(const f of w.followers){const o=RS();f.ap=makeAppearance(o,f.role==='child'?'child':'walker');f.r=f.ap.H<1.4?0.22:0.27;f.x=x+(f.slot)*0.8*(w.dir);f.z=z+0.6;f.vx=f.vz=0;f.vs=0;f.gw=0;f.active=true;f.yaw=yaw;}
}
function spawnWalker(opts){
  const R=RS();const w=new Walker(makeAppearance(R,opts.role==='child'?'child':'walker'));w.role=opts.role||'walker';
  const side=opts.side||(R()<0.55?1:-1);const [x,z]=placeFree(side,3);w.x=x;w.z=z;w.dir=R()<0.5?1:-1;w.yaw=w.dir>0?Math.PI/2:-Math.PI/2;w.active=true;
  crowd.walkers.push(w);return w;}
function initCrowd(){
  const R=RS();crowd.nav=new Nav(world.obstacles);
  for(let i=0;i<40;i++){const w=spawnWalker({side:i%5<3?1:-1});planTrip(w);const q=R();if(q<0.35)w.tasks.shift();}
  /* couples + a family: followers hold a slot beside the leader */
  for(let c=0;c<5;c++){const L=spawnWalker({side:c%2?1:-1}),role=c===4?'child':'walker';const F=new Walker(makeAppearance(R,role==='child'?'child':'walker'));F.role=role;F.leader=L;F.slot=c%2?1:-1;
    F.x=L.x+0.8;F.z=L.z+0.2;F.yaw=L.yaw;F.active=true;F.r=F.ap.H<1.4?0.22:0.27;L.followers.push(F);crowd.walkers.push(F);if(c===4)L.ap.cup=false;L.dir=c%2?1:-1;L.yaw=L.dir>0?Math.PI/2:-Math.PI/2;planTrip(L);}
  /* two pre-placed chatting groups */
  for(const [x,side] of [[-23,1],[31,-1]]){const a=spawnWalker({side}),b=spawnWalker({side});const z=side>0?4.2:-12.2;a.x=x;a.z=z;b.x=x+0.9;b.z=z+0.1;
    a.yaw=Math.PI/2;b.yaw=-Math.PI/2;const t=18+R()*25;
    a.tasks=[{k:'wait',t,act:'chat',face:Math.PI/2}];b.tasks=[{k:'wait',t,act:'chat',face:-Math.PI/2}];
    const pa={tasks:[],x:a.x,z:a.z,dir:1},pb={tasks:[],x:b.x,z:b.z,dir:-1};planTrip(pa);planTrip(pb);a.tasks.push(...pa.tasks);b.tasks.push(...pb.tasks);}
  /* seated cafe guests */
  const chairs=world.chairs;
  chairs.forEach((c,i)=>{if(R()<0.72||c.i===0&&R()<0.9){const ap=makeAppearance(R,'walker');ap.coat=ap.coat&&R()<0.4?ap.coat:null;ap.skirt=false;ap.bag='none';ap.cup=false;
    const p={ap,id:crowd.idc++,sit:{t:R()*4,dur:R()*3+1,kind:'talk'},chair:c};c.person=p;crowd.sitters.push(p);}});
  /* benches */
  world.benches.slice(0,2).forEach(b=>{const ap=makeAppearance(R,'walker');ap.bag='none';ap.cup=false;ap.coat=null;crowd.readers.push({ap,id:crowd.idc++,bench:b});});
  /* waiter */
  const W=new Walker(makeAppearance(R,'waiter'));W.role='waiter';W.act='tray';W.v0=1.15;crowd.waiter=W;crowd.walkers.push(W);
  const doors=world.doors.N.slice().sort((a,b)=>Math.abs(a.x-3.5)-Math.abs(b.x-3.5));world.cafe.door=doors[0];
  W.active=false;W.timer=2;
  /* cyclist */
  const rider={ap:makeAppearance(R,'rider'),id:crowd.idc++};
  crowd.cyclist={x:-60,z:CITY.laneE,yaw:Math.PI/2,vx:0,vz:0,dir:1,vs:0,wheel:0,crank:0,rider,active:true,timer:0,r:0.42,maxSpeed:9,target:7};
  crowd.cyclist.x=-20;crowd.cyclist.vx=6;crowd.cyclist.vs=6;
  /* a minute of pre-roll so that nobody starts in lock-step */
  for(let i=0;i<60;i++)stepCrowd(0.1,true);
}
function waiterPlan(){
  const W=crowd.waiter,R=RS(),d=world.cafe.door;
  const occ=world.tables.filter(t=>t.chairs.some(c=>c.person));const T=[];
  const n=1+((R()*2)|0);
  for(let k=0;k<n&&occ.length;k++){const t=occ[(R()*occ.length)|0];const a=t.chairs[0].yaw-Math.PI+Math.PI/2;
    const sx=t.x+Math.sin(a)*1.05,sz=t.z+Math.cos(a)*1.05;
    T.push({k:'go',x:sx,z:sz},{k:'wait',t:3.2,act:'tray',face:Math.atan2(t.x-sx,t.z-sz)});}
  T.push({k:'go',x:d.x,z:d.z+0.5},{k:'enter'});W.tasks=T;
}
/* ---------------------------------------------------------- stepping */
function stepCrowd(dt,silent){
  if(crowd.frozen)return;
  const R=RS(),nav=crowd.nav;crowd.t+=dt;
  const act=crowd.walkers.filter(w=>w.active);
  const cy=crowd.cyclist;
  /* occasional street encounters: two nearby walkers stop to chat */
  crowd.meetT-=dt;if(crowd.meetT<=0){crowd.meetT=18+R()*25;tryMeet();}
  for(const w of crowd.walkers){
    w.tm+=dt;
    if(!w.active){w.timer-=dt;
      if(w.timer<=0){
        if(w===crowd.waiter){const d=world.cafe.door;Object.assign(w,{x:d.x,z:d.z+0.7,vx:0,vz:0,yaw:0,vs:0,gw:0,active:true,path:null,act:'tray'});waiterPlan();}
        else if(!w.leader)respawn(w,R()<0.55);
      }continue;}
    if(w.leader){ /* follower: hold a slot next to the leader */
      const L=w.leader;if(!L.active){w.active=false;continue;}
      const lf=fwdOf(L.yaw),lr=[-lf[2],0,lf[0]];
      const sx=L.x+lr[0]*w.slot*0.78-lf[0]*0.25,sz=L.z+lr[2]*w.slot*0.78-lf[2]*0.25;
      const dx=sx-w.x,dz=sz-w.z,d=Math.hypot(dx,dz),sp=Math.min(1.9,d*1.8);
      w.pvx=d>0.05?dx/d*sp:0;w.pvz=d>0.05?dz/d*sp:0;w.act=L.act==='chat'?'chat':L.act==='look'?'look':L.act==='phone'?null:null;
      w.waitT=L.waitT;if(L.waitT>0){w.face=L.face;}else w.face=null;
      continue;}
    /* leader / lone walker: execute task list */
    if(!w.tasks.length){if(w===crowd.waiter)waiterPlan();else planTrip(w);}
    const T=w.tasks[0];let spd=0,dirx=0,dirz=0;w.waitT=0;
    if(T.k==='go'){
      if(!w.path){w.path=nav.path(w.x,w.z,T.x,T.z);w.pi=0;}
      let tgt=w.path[w.pi];
      while(tgt){const d=Math.hypot(tgt[0]-w.x,tgt[1]-w.z),last=w.pi===w.path.length-1;
        if(d<(last?0.45:0.7)){w.pi++;tgt=w.path[w.pi];if(!tgt){}}else break;}
      if(!tgt){w.tasks.shift();w.path=null;if(w.tasks.length)continue;}
      else{
        /* look-ahead: skip to the next waypoint when it is visible and close */
        const nx=w.path[w.pi+1];if(nx&&Math.hypot(nx[0]-w.x,nx[1]-w.z)<4&&nav.los(w.x,w.z,nx[0],nx[1]))tgt=nx;
        const dx=tgt[0]-w.x,dz=tgt[1]-w.z,d=Math.hypot(dx,dz)||1;dirx=dx/d;dirz=dz/d;
        const dFin=Math.hypot(T.x-w.x,T.z-w.z);spd=w.v0*(w.role==='waiter'?1:1)*Math.min(1,0.25+dFin/2.2);
        /* walking on the right (continental) and a touch of personal wander */
        const wob=Math.sin(w.tm*0.4+w.noise)*0.08;const rx=-dirz,rz=dirx;w.pvx=dirx*spd+(rx*(0.09+wob));w.pvz=dirz*spd+(rz*(0.09+wob));
        w.act=w.ap.phone?'phone':w.role==='waiter'?'tray':null;
        if(w.act==='phone'){w.pvx*=0.8;w.pvz*=0.8;}
      }
    }else if(T.k==='wait'){
      w.pvx=w.pvz=0;w.timer2=(w.timer2||0)+dt;w.waitT=1;w.act=T.act;w.face=T.face;
      if(T.act==='chat'){w.spkT-=dt;if(w.spkT<=0){w.speaking=!w.speaking;w.spkT=2.5+R()*4;}}
      if(w.timer2>=T.t){w.tasks.shift();w.timer2=0;w.act=null;w.face=null;w.speaking=false;}
    }else if(T.k==='enter'||T.k==='leave'){
      w.active=false;w.timer=3+R()*10;w.tasks=[];for(const f of w.followers)f.active=false;
    }
    if(!w.active)continue;
  }
  /* bicycle */
  if(cy){
    if(!cy.active){cy.timer-=dt;if(cy.timer<=0){cy.dir=-cy.dir;cy.x=-cy.dir*(CITY.xEnd-2);cy.z=cy.dir>0?CITY.laneE:CITY.laneW;cy.vx=cy.dir*5;cy.vz=0;cy.active=true;cy.target=6.2+R()*2.2;}}
    else{const lz=cy.dir>0?CITY.laneE:CITY.laneW;cy.pvx=cy.dir*cy.target;cy.pvz=clamp((lz-cy.z)*1.4,-0.9,0.9);
      if(Math.abs(cy.x)>CITY.xEnd+3){cy.active=false;cy.timer=9+R()*10;}}
  }
  /* ORCA */
  const agents=[];for(const w of crowd.walkers)if(w.active){agents.push(w);}
  if(cy&&cy.active)agents.push(cy);
  const obst=world.obstacles;
  for(const a of agents){
    const neigh=[];
    for(const b of agents){if(b===a)continue;const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz;if(d<(a===cy?100:36))neigh.push({x:b.x,z:b.z,vx:b.vx,vz:b.vz,r:b.r,d,stat:false});}
    for(const o of obst){const dx=o.x-a.x,dz=o.z-a.z,d=dx*dx+dz*dz;if(d<16)neigh.push({x:o.x,z:o.z,vx:0,vz:0,r:o.r,d,stat:true});}
    neigh.sort((p,q)=>p.d-q.d);if(neigh.length>10)neigh.length=10;
    a.maxSpeed=a===cy?9:Math.max(1.75,a.v0*1.25);
    /* an agent that has to stand still keeps its position but still gives way */
    orca(a,neigh,Math.max(dt,0.02),a===cy?2.2:3.2);
  }
  for(const a of agents){
    let ax=(a.nvx-a.vx),az=(a.nvz-a.vz),al=Math.hypot(ax,az),amax=(a===cy?2.2:1.7)*dt;if(al>amax){ax*=amax/al;az*=amax/al;}
    a.vx+=ax;a.vz+=az;a.x+=a.vx*dt;a.z+=a.vz*dt;
    if(a!==cy){a.z=clamp(a.z,-17.7,9.9);
      for(const o of obst){const dx=a.x-o.x,dz=a.z-o.z,d=Math.hypot(dx,dz),m=o.r+a.r*0.8;if(d<m&&d>1e-4){a.x+=dx/d*(m-d)*0.5;a.z+=dz/d*(m-d)*0.5;}}}
    const sp=Math.hypot(a.vx,a.vz);
    if(a===cy){cy.vs=sp;cy.yaw=Math.atan2(cy.vx,cy.vz);const dd=sp*dt;cy.wheel+=dd/0.34;cy.crank+=dd/0.34*16/44;continue;}
    a.vs+=(sp-a.vs)*Math.min(1,dt*6);
    let target=a.yaw;
    if(a.waitT&&a.face!==null&&a.face!==undefined)target=a.face;
    else if(sp>0.22)target=Math.atan2(a.vx,a.vz);
    else if(a.leader&&a.leader.active&&a.face===null&&sp<=0.22)target=a.leader.yaw;
    const dy=angDiff(target,a.yaw),w=lerp(2.2,6,Math.min(1,sp/1.3));const step=clamp(dy,-w*dt,w*dt);a.yaw+=step;a.turn+=(step/dt-a.turn)*Math.min(1,dt*5);
    a.lookT-=dt;if(a.lookT<=0){a.lookT=1.5+RS()()*4;a.lookGoal=(RS()()-0.5)*(sp>0.3?0.7:1.2);}
    a.lookYaw+=(a.lookGoal-a.lookYaw)*Math.min(1,dt*3);a.dist=sp*dt;
  }
}
function tryMeet(){
  const R=RS(),nav=crowd.nav;const c=crowd.walkers.filter(w=>w.active&&!w.leader&&w.followers.length===0&&w.role==='walker'&&w.tasks[0]&&w.tasks[0].k==='go'&&(w.z>0||w.z<-12)&&Math.abs(w.x)<40);
  if(c.length<2)return;const a=c[(R()*c.length)|0];let b=null,bd=22;
  for(const o of c){if(o===a||(o.z>-5)!==(a.z>-5))continue;const d=Math.hypot(o.x-a.x,o.z-a.z);if(d<bd&&d>2){bd=d;b=o;}}
  if(!b)return;
  let mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;const i=nav.nearest(mx,mz);if(i<0)return;mx=nav.cx(i);mz=nav.cz(i);if(nav.cost[i]>1.5)return;
  const px=0.5,fa=Math.atan2(b.x-a.x,b.z-a.z);const sx=Math.cos(fa),sz=-Math.sin(fa);
  const A={x:mx-sx*px,z:mz-sz*px},B={x:mx+sx*px,z:mz+sz*px},t=12+R()*16;
  a.tasks.unshift({k:'go',x:A.x,z:A.z},{k:'wait',t,act:'chat',face:Math.atan2(B.x-A.x,B.z-A.z)});a.path=null;a.timer2=0;
  b.tasks.unshift({k:'go',x:B.x,z:B.z},{k:'wait',t,act:'chat',face:Math.atan2(A.x-B.x,A.z-B.z)});b.path=null;b.timer2=0;
}
/* ---------------------------------------------------------- per-frame drawing */
function drawCrowd(dt){
  const D=world.dyn;D.cap.clear();for(const k of D.prim)k.clear();
  const tm=crowd.t;
  for(const w of crowd.walkers){if(!w.active)continue;bodyLoco(w,dt,w.dist||0);}
  for(const s of crowd.sitters)bodySit(s,s.chair,tm,dt);
  for(const r of crowd.readers)bodyRead(r,r.bench,tm,dt);
  const cy=crowd.cyclist;if(cy&&cy.active)drawBike(cy,dt);
  if(CUT.active&&CUT.P)heroDraw(CUT.P);
}
