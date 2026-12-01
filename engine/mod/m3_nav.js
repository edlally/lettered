/* ====================================================================
   PART 3 — navigation: cost grid + A* (octile) + line-of-sight string pulling,
            and ORCA (optimal reciprocal collision avoidance) local steering.
   ==================================================================== */
class Nav{
  constructor(obstacles){
    this.cs=0.5;this.X0=-64;this.Z0=-19;this.NX=256;this.NZ=60;const N=this.NX*this.NZ;
    this.blocked=new Uint8Array(N);this.cost=new Float32Array(N).fill(1);
    const pad=0.32;
    for(let iz=0;iz<this.NZ;iz++)for(let ix=0;ix<this.NX;ix++){const x=this.X0+(ix+0.5)*this.cs,z=this.Z0+(iz+0.5)*this.cs,i=iz*this.NX+ix;
      if(z<-18.05||z>10.05)this.blocked[i]=1;
      if(z<CITY.kS&&z>CITY.kN)this.cost[i]=(x>CITY.zebra[0]&&x<CITY.zebra[1])?1:7;   /* carriageway: only cheap at the zebra */
      if(x>-6.2&&x<12&&z<-11.4&&z>-17.4)this.cost[i]=2.3;                              /* cafe terrace: walkers avoid, waiter tolerates */
    }
    for(const o of obstacles){const R=o.r+pad,ix0=Math.floor((o.x-R-this.X0)/this.cs),ix1=Math.floor((o.x+R-this.X0)/this.cs),iz0=Math.floor((o.z-R-this.Z0)/this.cs),iz1=Math.floor((o.z+R-this.Z0)/this.cs);
      for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){if(ix<0||iz<0||ix>=this.NX||iz>=this.NZ)continue;
        const x=this.X0+(ix+0.5)*this.cs,z=this.Z0+(iz+0.5)*this.cs;if(Math.hypot(x-o.x,z-o.z)<R)this.blocked[iz*this.NX+ix]=1;}}
    /* clearance penalty: cells that touch blocked cells cost a little more (keeps paths off walls/furniture) */
    const c2=this.cost.slice();
    for(let iz=1;iz<this.NZ-1;iz++)for(let ix=1;ix<this.NX-1;ix++){const i=iz*this.NX+ix;if(this.blocked[i])continue;
      if(this.blocked[i-1]||this.blocked[i+1]||this.blocked[i-this.NX]||this.blocked[i+this.NX])c2[i]*=1.4;}
    this.cost=c2;
    this.g=new Float32Array(N);this.par=new Int32Array(N);this.state=new Uint8Array(N);
  }
  ci(x,z){const ix=Math.floor((x-this.X0)/this.cs),iz=Math.floor((z-this.Z0)/this.cs);return (ix<0||iz<0||ix>=this.NX||iz>=this.NZ)?-1:iz*this.NX+ix;}
  cx(i){return this.X0+((i%this.NX)+0.5)*this.cs;}cz(i){return this.Z0+(((i/this.NX)|0)+0.5)*this.cs;}
  free(x,z){const i=this.ci(x,z);return i>=0&&!this.blocked[i];}
  nearest(x,z){let i=this.ci(x,z);if(i>=0&&!this.blocked[i])return i;const ix0=Math.floor((x-this.X0)/this.cs),iz0=Math.floor((z-this.Z0)/this.cs);
    for(let r=1;r<30;r++){let best=-1,bd=1e9;for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dz))!==r)continue;
      const ix=ix0+dx,iz=iz0+dz;if(ix<0||iz<0||ix>=this.NX||iz>=this.NZ)continue;const j=iz*this.NX+ix;if(this.blocked[j])continue;const d=dx*dx+dz*dz;if(d<bd){bd=d;best=j;}}
      if(best>=0)return best;}return -1;}
  los(ax,az,bx,bz){const ia=this.ci(ax,az),ib=this.ci(bx,bz);if(ia<0||ib<0)return false;
    const lim=Math.max(this.cost[ia],this.cost[ib],1.5)+0.01,L=Math.hypot(bx-ax,bz-az),n=Math.ceil(L/0.2);
    for(let k=0;k<=n;k++){const t=k/n,i=this.ci(ax+(bx-ax)*t,az+(bz-az)*t);if(i<0||this.blocked[i]||this.cost[i]>lim)return false;}return true;}
  /* A* with a binary heap; returns smoothed waypoints [[x,z],...] (excludes start) */
  path(sx,sz,gx,gz){
    const s=this.nearest(sx,sz),g=this.nearest(gx,gz);if(s<0||g<0)return [[gx,gz]];
    const NX=this.NX,N=NX*this.NZ,G=this.g,P=this.par,ST=this.state;G.fill(1e9);ST.fill(0);
    const gx_=g%NX,gz_=(g/NX)|0;const heap=[];const push=(f,i)=>{heap.push([f,i]);let k=heap.length-1;while(k>0){const p=(k-1)>>1;if(heap[p][0]<=heap[k][0])break;[heap[p],heap[k]]=[heap[k],heap[p]];k=p;}};
    const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let k=0;for(;;){let l=2*k+1,r=l+1,m=k;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===k)break;[heap[m],heap[k]]=[heap[k],heap[m]];k=m;}}return top;};
    const h=i=>{const dx=Math.abs((i%NX)-gx_),dz=Math.abs(((i/NX)|0)-gz_);return (dx+dz+(Math.SQRT2-2)*Math.min(dx,dz))*this.cs;};
    G[s]=0;P[s]=-1;push(h(s),s);let found=false;
    const D=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    while(heap.length){const [f,i]=pop();if(ST[i])continue;ST[i]=1;if(i===g){found=true;break;}
      const ix=i%NX,iz=(i/NX)|0;
      for(const [dx,dz] of D){const jx=ix+dx,jz=iz+dz;if(jx<0||jz<0||jx>=NX||jz>=this.NZ)continue;const j=jz*NX+jx;if(this.blocked[j]||ST[j])continue;
        if(dx&&dz&&(this.blocked[iz*NX+jx]||this.blocked[jz*NX+ix]))continue;  /* no corner cutting */
        const step=(dx&&dz?Math.SQRT2:1)*this.cs*0.5*(this.cost[i]+this.cost[j]),ng=G[i]+step;
        if(ng<G[j]){G[j]=ng;P[j]=i;push(ng+h(j),j);}}}
    if(!found)return [[gx,gz]];
    const raw=[];for(let i=g;i>=0;i=P[i])raw.push([this.cx(i),this.cz(i)]);raw.reverse();raw[0]=[sx,sz];raw[raw.length-1]=[gx,gz];
    /* string pulling: drop waypoints that are line-of-sight from the previous kept one (A* + post-smoothing) */
    const out=[];let i=0;while(i<raw.length-1){let j=raw.length-1;while(j>i+1&&!this.los(raw[i][0],raw[i][1],raw[j][0],raw[j][1]))j--;out.push(raw[j]);i=j;}
    return out;
  }
}
/* ---------------------------------------------------------------- ORCA (after RVO2, 2-D) */
const det2=(ax,ay,bx,by)=>ax*by-ay*bx;
function lp1(L,no,rad,ox,oy,dirOpt,res){
  const l=L[no],dot=l.px*l.dx+l.py*l.dy,disc=dot*dot+rad*rad-(l.px*l.px+l.py*l.py);if(disc<0)return false;
  const sq=Math.sqrt(disc);let tl=-dot-sq,tr=-dot+sq;
  for(let i=0;i<no;i++){const m=L[i],den=det2(l.dx,l.dy,m.dx,m.dy),num=det2(m.dx,m.dy,l.px-m.px,l.py-m.py);
    if(Math.abs(den)<=1e-5){if(num<0)return false;continue;}
    const t=num/den;if(den>=0)tr=Math.min(tr,t);else tl=Math.max(tl,t);if(tl>tr)return false;}
  let t;
  if(dirOpt){t=(ox*l.dx+oy*l.dy>0)?tr:tl;}
  else{t=l.dx*(ox-l.px)+l.dy*(oy-l.py);if(t<tl)t=tl;else if(t>tr)t=tr;}
  res.x=l.px+t*l.dx;res.y=l.py+t*l.dy;return true;}
function lp2(L,rad,ox,oy,dirOpt,res){
  if(dirOpt){res.x=ox*rad;res.y=oy*rad;}
  else if(ox*ox+oy*oy>rad*rad){const n=Math.hypot(ox,oy);res.x=ox/n*rad;res.y=oy/n*rad;}
  else{res.x=ox;res.y=oy;}
  for(let i=0;i<L.length;i++){if(det2(L[i].dx,L[i].dy,L[i].px-res.x,L[i].py-res.y)>0){const tx=res.x,ty=res.y;
    if(!lp1(L,i,rad,ox,oy,dirOpt,res)){res.x=tx;res.y=ty;return i;}}}
  return L.length;}
function lp3(L,begin,rad,res){
  let dist=0;
  for(let i=begin;i<L.length;i++){if(det2(L[i].dx,L[i].dy,L[i].px-res.x,L[i].py-res.y)>dist){const proj=[];
    for(let j=0;j<i;j++){const d=det2(L[i].dx,L[i].dy,L[j].dx,L[j].dy);let px,py;
      if(Math.abs(d)<=1e-5){if(L[i].dx*L[j].dx+L[i].dy*L[j].dy>0)continue;px=0.5*(L[i].px+L[j].px);py=0.5*(L[i].py+L[j].py);}
      else{const k=det2(L[j].dx,L[j].dy,L[i].px-L[j].px,L[i].py-L[j].py)/d;px=L[i].px+k*L[i].dx;py=L[i].py+k*L[i].dy;}
      let dx=L[j].dx-L[i].dx,dy=L[j].dy-L[i].dy;const n=Math.hypot(dx,dy)||1;proj.push({px,py,dx:dx/n,dy:dy/n});}
    const tx=res.x,ty=res.y;
    if(lp2(proj,rad,-L[i].dy,L[i].dx,true,res)<proj.length){res.x=tx;res.y=ty;}
    dist=det2(L[i].dx,L[i].dy,L[i].px-res.x,L[i].py-res.y);}}}
/* a: {x,z,vx,vz,r,maxSpeed,pvx,pvz}; neigh: [{x,z,vx,vz,r,stat}] -> writes a.nvx,a.nvz */
function orca(a,neigh,dt,T){
  const L=[],invT=1/T,invDt=1/dt;
  for(const o of neigh){
    const rpx=o.x-a.x,rpy=o.z-a.z,rvx=a.vx-o.vx,rvy=a.vz-o.vz,dSq=rpx*rpx+rpy*rpy,cr=a.r+o.r,crSq=cr*cr;let dx,dy,ux,uy;
    if(dSq>crSq){
      const wx=rvx-invT*rpx,wy=rvy-invT*rpy,wLSq=wx*wx+wy*wy,d1=wx*rpx+wy*rpy;
      if(d1<0&&d1*d1>crSq*wLSq){const wl=Math.sqrt(wLSq),uwx=wx/wl,uwy=wy/wl;dx=uwy;dy=-uwx;const k=cr*invT-wl;ux=k*uwx;uy=k*uwy;}
      else{const leg=Math.sqrt(dSq-crSq);
        if(det2(rpx,rpy,wx,wy)>0){dx=(rpx*leg-rpy*cr)/dSq;dy=(rpx*cr+rpy*leg)/dSq;}
        else{dx=-(rpx*leg+rpy*cr)/dSq;dy=-(-rpx*cr+rpy*leg)/dSq;}
        const d2=rvx*dx+rvy*dy;ux=d2*dx-rvx;uy=d2*dy-rvy;}
    }else{const wx=rvx-invDt*rpx,wy=rvy-invDt*rpy,wl=Math.hypot(wx,wy)||1e-6,uwx=wx/wl,uwy=wy/wl;dx=uwy;dy=-uwx;const k=cr*invDt-wl;ux=k*uwx;uy=k*uwy;}
    const resp=o.stat?1:0.5;L.push({px:a.vx+resp*ux,py:a.vz+resp*uy,dx,dy});
  }
  const res={x:0,y:0};const fail=lp2(L,a.maxSpeed,a.pvx,a.pvz,false,res);if(fail<L.length)lp3(L,fail,a.maxSpeed,res);
  a.nvx=res.x;a.nvz=res.y;
}
