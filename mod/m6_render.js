/* ====================================================================
   PART 6 — city renderer (WebGL2, instanced, shadow-mapped)
   passes:  shadow map -> scene (colour + view distance in alpha) -> ring overlay
            (ring SDF ray-marched at true 1:1 scale, depth-tested against the scene)
            -> lens (equidistant fisheye remap + grade + grain) -> composite with the path tracer
   ==================================================================== */
const m4mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;};
function m4view(e,f,u,r){return new Float32Array([r[0],u[0],-f[0],0, r[1],u[1],-f[1],0, r[2],u[2],-f[2],0, -vD(r,e),-vD(u,e),vD(f,e),1]);}
function m4persp(tx,ty,asp,n,fa){const o=new Float32Array(16);o[0]=1/(asp*ty);o[5]=1/ty;o[10]=-(fa+n)/(fa-n);o[11]=-1;o[14]=-2*fa*n/(fa-n);return o;}
function m4ortho(h,n,fa){const o=new Float32Array(16);o[0]=1/h;o[5]=1/h;o[10]=-2/(fa-n);o[14]=-(fa+n)/(fa-n);o[15]=1;return o;}
const glc=c=>`vec3(${c.map(v=>v.toFixed(4)).join(',')})`;
const ACC_LIST=[PAL.teal,PAL.terracotta,PAL.mustard,PAL.navy,[0.22,0.04,0.06],[0.07,0.18,0.1]];
const HEAD=`#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n`;
/* ------------------------------------------------ shared GLSL */
const G_RING=`
uniform sampler2D uSDF;uniform float uStep,uRmid,uHalfT,uStripH,uRR,uCy,uStanding,uBarT,uGrvD;uniform vec3 uXP;uniform mat3 uXR;
const float PI=3.14159265359;
float sdTri(vec2 p,vec2 a,vec2 b,vec2 c){vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c;
  vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.0,1.0),q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.0,1.0),q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.0,1.0);
  float sg=sign(e0.x*e2.y-e0.y*e2.x);
  vec2 d=min(min(vec2(dot(q0,q0),sg*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),sg*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),sg*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y);}
float ringSDF(vec3 p){
  float r=length(p.xz);float a=atan(p.x,p.z);
  vec2 uv=vec2(a*(0.5/PI)+0.5,clamp(0.5-p.y/uStripH,0.0,1.0));
  float ex=max(abs(p.y)-0.5*uStripH,0.0);
  vec4 s=(textureLod(uSDF,uv,0.0)+ex)*min(1.0,r/uRmid);
  float qy=abs(r-uRmid)-uHalfT+uRR;
  float qb=abs(r-(uRmid-0.5*uStep))-(uHalfT-0.5*uStep)+uRR;
  float qbar=abs(r-(uRmid-uHalfT+0.5*uBarT))-0.5*uBarT+uRR;
  vec4 qv=vec4(qy,qy,qbar,qb);vec4 qx=s+uRR;vec4 mx=max(qx,0.0);vec4 my=max(qv,0.0);
  vec4 d=sqrt(mx*mx+my*my)+min(max(qx,qv),0.0)-uRR;
  float dm=min(min(d.x,d.z),d.w);
  if(uGrvD>0.0){float gD=uGrvD*smoothstep(0.06,0.42,-s.x);if(gD>0.004){float dg=sdTri(vec2(max(s.y,0.0),uRmid+uHalfT-r),vec2(-0.62*(gD+1.0),-1.0),vec2(0.62*(gD+1.0),-1.0),vec2(0.0,gD));dm=max(dm,-dg);}}
  return dm;}
vec3 toLocal(vec3 p){vec3 q=(p-vec3(0.0,uCy,0.0)-uXP)*uXR;return uStanding>0.5?vec3(q.x,-q.z,q.y):q;}
vec3 toLocalDir(vec3 d){vec3 q=d*uXR;return uStanding>0.5?vec3(q.x,-q.z,q.y):q;}
vec3 toWorldDir(vec3 n){vec3 w=uStanding>0.5?vec3(n.x,n.z,-n.y):n;return uXR*w;}
vec3 ringNormal(vec3 p){const float e=0.06;vec2 k=vec2(1.0,-1.0);
  return normalize(k.xyy*ringSDF(p+k.xyy*e)+k.yyx*ringSDF(p+k.yyx*e)+k.yxy*ringSDF(p+k.yxy*e)+k.xxx*ringSDF(p+k.xxx*e));}
`;
const G_COMMON=`
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
vec3 S(vec3 c){return pow(c,vec3(2.2));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))));}
uniform float uFN;
float ignT(vec2 p){return ign(p+5.588238*uFN);}
float leafCov(vec3 p,vec3 off){p+=off;return 0.5*vnoise(p.xz*4.2+p.y*2.9)+0.3*vnoise(p.yz*9.5+p.x*5.1+4.3)+0.2*vnoise(p.xy*21.0+p.z*11.3+9.1);}
vec2 vogel(int i,int n,float phi){float r=sqrt((float(i)+0.5)/float(n));float th=float(i)*2.39996323+phi;return r*vec2(cos(th),sin(th));}
`;
/* sun / sky / environment description (no samplers) */
const G_SUN=`
uniform vec3 uCam,uSun,uSunCol,uSkyCol,uGndCol,uFogCol;
vec3 hemiAmb(vec3 N){return mix(uGndCol,uSkyCol,N.y*0.5+0.5);}
vec3 skyGrad(vec3 d){float t=pow(clamp(d.y,0.0,1.0),0.5);vec3 c=mix(vec3(0.96,0.88,0.80),vec3(0.50,0.68,0.90),t);
  float s=max(dot(d,uSun),0.0);c+=vec3(1.0,0.82,0.55)*(pow(s,24.0)*0.30+pow(s,500.0)*2.5);return c;}
vec3 cityEnv(vec3 d){
  vec3 sky=skyGrad(d);
  if(d.y<0.0){vec3 pav=S(vec3(0.86,0.80,0.74));return pav*(uGndCol+uSunCol*max(uSun.y,0.0)*0.8)*mix(1.0,0.75,smoothstep(0.0,-0.5,d.y));}
  float band=1.0-smoothstep(0.0,0.5,d.y);vec3 fac=S(vec3(0.90,0.82,0.70))*(uSkyCol*0.9+uSunCol*0.35);
  return mix(sky,fac,band*0.7);}
`;
/* soft sun shadows: PCSS (blocker search -> penumbra estimate -> filtered PCF), receiver-plane depth bias */
const G_SHADOW=`
uniform mat4 uLightVP;uniform sampler2DShadow uShadow;uniform sampler2D uShadowRaw;
uniform float uShScale,uShRng,uSunTan;uniform vec3 uLr,uLu;uniform ivec2 uShTaps;
float shadowAt(vec3 wp,vec3 n){
  float nl0=dot(n,uSun);if(nl0<-0.32)return 0.0;
  vec3 p=wp+n*0.03;vec4 lp=uLightVP*vec4(p,1.0);vec3 s=lp.xyz/lp.w*0.5+0.5;
  if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z>=1.0)return 1.0;
  float rz=s.z*uShRng;float nl=max(nl0,0.12);
  vec2 g=vec2(dot(n,uLr),dot(n,uLu))/nl;
  float phi=6.2831853*ignT(gl_FragCoord.xy);
  float srch=0.38*uShScale;float bs=0.0,bn=0.0;
  for(int i=0;i<16;i++){if(i>=uShTaps.y)break;vec2 o=vogel(i,uShTaps.y,phi)*srch;float zr=rz+dot(g,o/uShScale);
    float bz=texture(uShadowRaw,s.xy+o).r*uShRng;if(bz<zr-0.08){bs+=bz;bn+=1.0;}}
  if(bn<0.5)return 1.0;
  float pen=clamp((rz-bs/bn)*uSunTan,0.01,1.2);float rr=pen*uShScale;
  float bias=0.04+0.35*pen;float sum=0.0;
  for(int i=0;i<32;i++){if(i>=uShTaps.x)break;vec2 o=vogel(i,uShTaps.x,phi+1.7)*rr;float zr=rz+dot(g,o/uShScale)-bias;
    sum+=texture(uShadow,vec3(s.xy+o,zr/uShRng));}
  return sum/float(uShTaps.x);}
`;
/* G-buffer outputs: direct sun light, albedo + baked AO, normal + material, distance + sun visibility */
const G_GOUT=`
layout(location=0)out vec4 oDir;layout(location=1)out vec4 oAlb;layout(location=2)out vec4 oNrm;layout(location=3)out vec4 oDst;
vec3 directLit(vec3 alb,vec3 N,float sh){float nl=dot(N,uSun);float wrap=clamp((nl+0.3)/1.3,0.0,1.0);float dif=mix(max(nl,0.0),wrap,0.4);return alb*uSunCol*(dif*sh);}
void gput(vec3 alb,vec3 N,float sh,float rough,float metal,float d,float bao){
  oDir=vec4(directLit(alb*(1.0-metal),N,sh),1.0);oAlb=vec4(alb,bao);oNrm=vec4(N,rough+2.0*metal);oDst=vec4(d,sh,0.0,1.0);}
`;
/* ------------------------------------------------ vertex shaders */
const VS_PRIM=HEAD+`
layout(location=0)in vec3 a_p;layout(location=1)in vec3 a_n;
layout(location=2)in vec4 i_r0;layout(location=3)in vec4 i_r1;layout(location=4)in vec4 i_r2;
layout(location=5)in vec4 i_dim;layout(location=6)in vec4 i_col;layout(location=7)in vec4 i_fac;
uniform mat4 uVP;uniform int uTaper;uniform float uTW;
out vec3 vW;out vec3 vN;out vec3 vL;out vec3 vLN;out vec4 vCol;out vec4 vFac;out vec3 vHf;
void main(){
  vec3 hf=i_dim.xyz;float tp=i_dim.w;vec3 lp=a_p*hf;vec3 nl=a_n/hf;
  if(uTaper==1){float s=mix(1.0,tp,0.5*(a_p.y+1.0));lp.xz*=s;
    if(abs(a_n.y)<0.01){float k=0.5*(1.0-tp)*length(a_n.xz*hf.xz)/hf.y;nl=vec3(a_n.x,k,a_n.z);}}
  nl=normalize(nl);
  vec3 w=vec3(dot(i_r0.xyz,lp)+i_r0.w,dot(i_r1.xyz,lp)+i_r1.w,dot(i_r2.xyz,lp)+i_r2.w);
  vN=normalize(vec3(dot(i_r0.xyz,nl),dot(i_r1.xyz,nl),dot(i_r2.xyz,nl)));
  if(i_col.w>7.5&&i_col.w<8.5){float ph=uTW;w+=vec3(sin(ph*1.1+w.x*0.7+w.z*0.5),0.25*sin(ph*0.8+w.x*0.9),cos(ph*1.3+w.z*0.6+w.x*0.3))*(0.03+0.018*sin(ph*0.37))*clamp(w.y*0.17,0.0,1.4);}
  vW=w;vL=lp;vLN=nl;vCol=i_col;vFac=i_fac;vHf=hf;gl_Position=uVP*vec4(w,1.0);}`;
const VS_CAP=HEAD+`
layout(location=0)in vec3 a_n;layout(location=1)in float a_cy;
layout(location=2)in vec4 i_r0;layout(location=3)in vec4 i_r1;layout(location=4)in vec4 i_r2;
layout(location=5)in vec4 i_dim;layout(location=6)in vec4 i_col;
uniform mat4 uVP;out vec3 vW;out vec3 vN;out vec4 vCol;
void main(){
  float rx=i_dim.x,rz=i_dim.y,hl=i_dim.z,tp=i_dim.w;float t=0.5*(a_cy+1.0);float s=mix(tp,1.0,t);
  float ry=0.5*(rx+rz);
  vec3 lp=vec3(a_n.x*rx*s,a_cy*hl+a_n.y*ry*s,a_n.z*rz*s);
  vec3 nl=normalize(vec3(a_n.x/(rx*s),a_n.y/(ry*s),a_n.z/(rz*s)));
  vec3 w=vec3(dot(i_r0.xyz,lp)+i_r0.w,dot(i_r1.xyz,lp)+i_r1.w,dot(i_r2.xyz,lp)+i_r2.w);
  vN=normalize(vec3(dot(i_r0.xyz,nl),dot(i_r1.xyz,nl),dot(i_r2.xyz,nl)));vW=w;vCol=i_col;gl_Position=uVP*vec4(w,1.0);}`;
const FS_NULL=`#version 300 es\nprecision lowp float;void main(){}`;
const FS_SHPRIM=HEAD+G_COMMON+`
in vec3 vW;in vec3 vL;in vec4 vCol;
void main(){if(vCol.w>7.5&&vCol.w<8.5){float c=leafCov(vL,vCol.rgb*17.0);float fwv=length(fwidth(vL));float con=1.0-smoothstep(0.08,0.4,fwv);
  if(c<0.42*con||ignT(gl_FragCoord.xy)<0.1)discard;}}`;
/* ------------------------------------------------ fragment shaders */
const FS_CAP=HEAD+G_COMMON+G_SUN+G_SHADOW+G_GOUT+`
in vec3 vW;in vec3 vN;in vec4 vCol;
void main(){vec3 N=normalize(vN);float sh=shadowAt(vW,N);int mat=int(vCol.w+0.5);float d=length(vW-uCam);
  float rough=0.74,metal=0.0;if(mat==6)rough=0.3;if(mat==7){rough=0.26;metal=1.0;}
  gput(vCol.rgb,N,sh,rough,metal,d,1.0);}`;
const FS_PRIM=HEAD+G_COMMON+G_SUN+G_SHADOW+G_GOUT+`
in vec3 vW;in vec3 vN;in vec3 vL;in vec3 vLN;in vec4 vCol;in vec4 vFac;in vec3 vHf;
float gGlass=0.0;
const float GH=${CITY.GH.toFixed(2)},FH=${CITY.FH.toFixed(2)};
const vec3 ACCS[6]=vec3[6](${ACC_LIST.map(glc).join(',')});
float aa(float d,float w){return 1.0-smoothstep(-w,w,d);}
float sqw(float x){float w=fwidth(x);return mix(step(0.5,fract(x)),0.5,smoothstep(0.1,0.38,w));}
float rectm(vec2 p,vec2 c,vec2 h,float w){vec2 q=abs(p-c)-h;return aa(max(q.x,q.y),w);}
float rectd(vec2 p,vec2 c,vec2 h){vec2 q=abs(p-c)-h;return max(q.x,q.y);}
/* what you see through a window: dark rooms, curtains, roller blinds (uv: x in [-1,1], y in [0,1]) */
vec3 roomInterior(vec2 uv,float h){
  vec3 wall=mix(vec3(0.10,0.085,0.075),vec3(0.34,0.27,0.20),h);
  vec3 c=mix(vec3(0.04,0.036,0.04),wall,smoothstep(0.05,0.75,uv.y)*0.9);
  float m=hash21(vec2(h*91.7,3.3));
  if(m<0.30){float side=step(0.5,hash21(vec2(h*13.1,7.7)));float cw=0.45+0.5*hash21(vec2(h*5.3,1.1));
    float inC=side>0.5?step(uv.x,-1.0+2.0*cw):step(1.0-2.0*cw,uv.x);float pleat=0.62+0.38*sin(uv.x*24.0+h*40.0);
    vec3 cc=mix(vec3(0.66,0.58,0.48),vec3(0.55,0.64,0.68),step(0.5,hash21(vec2(h*3.1,9.9))));c=mix(c,cc*pleat*mix(0.6,1.0,uv.y),inC*step(0.16,uv.y));}
  else if(m<0.50){float lvl=0.32+0.55*hash21(vec2(h*2.7,4.4));float sl=0.8+0.2*sqw(uv.y*22.0);c=mix(c,vec3(0.82,0.78,0.70)*sl*0.75,step(lvl,uv.y));}
  return c;}
/* shop window: shelves with coloured goods on a warm back wall */
vec3 shopInterior(vec2 q,float v,float h){
  vec3 c=mix(vec3(0.08,0.065,0.055),vec3(0.46,0.34,0.22),smoothstep(0.0,2.6,v)*(0.35+0.65*h));
  float sh=sqw((v-0.55)/0.55);vec2 cell=floor(vec2(q.x*7.0,(v-0.55)/0.55));float it=hash21(cell+h*31.0);
  vec3 gc=ACCS[int(hash21(cell*1.7+h*5.0)*5.99)];
  float shelf=step(0.5,sh)*step(0.55,v)*step(v,2.95);
  c=mix(c,gc*(0.7+0.5*h),shelf*step(0.45,it)*0.85);
  return c;}
vec3 gW;
vec3 facadeCol(vec3 base,vec3 lp,vec3 ln,vec3 hf,vec4 fac){
  if(abs(ln.y)>0.5)return base*0.6;
  bool zf=abs(ln.z)>0.5;float u=zf?lp.x:lp.z;float W=2.0*(zf?hf.x:hf.z);float v=lp.y+hf.y;
  float fw=max(max(fwidth(u),fwidth(v)),0.003);
  float Ht=GH+(fac.x-1.0)*FH+1.0;
  vec3 trim=mix(base,vec3(0.96,0.92,0.85),0.62);
  vec3 acc=ACCS[int(fac.w)];vec3 acc2=ACCS[int(mod(fac.w+2.0,6.0))];
  float nb=max(2.0,floor(W/2.7+0.5));float bw=W/nb;float ub=(u+0.5*W)/bw;float bayI=floor(ub);float bu=(fract(ub)-0.5)*bw;
  vec3 col=base*(0.97+0.06*vnoise(vec2(u,v)*3.0));
  if(v<GH){
    vec2 q=vec2(bu,v);
    float inOpen=rectm(q,vec2(0.0,1.85),vec2(bw*0.5-0.17,1.3),fw);
    float seedG=hash21(vec2(floor((zf?gW.x:gW.z)*0.37-0.5*0.0),floor(bayI)+fac.w*3.0));
    vec3 glass=shopInterior(q,v,seedG);
    float mull=max(rectm(q,vec2(0.0,1.85),vec2(0.025,1.3),fw),rectm(q,vec2(0.0,2.55),vec2(bw,0.03),fw));
    glass=mix(glass,trim*0.8,mull);gGlass=inOpen*(1.0-mull);
    if(abs(bayI-fac.z)<0.5){
      vec3 door=acc;float dg=rectm(q,vec2(0.0,1.75),vec2(0.4,0.62),fw);door=mix(door,glass*0.9,dg);
      float dm=rectm(q,vec2(0.0,1.28),vec2(0.64,1.28),fw);col=mix(col,glass,inOpen);col=mix(col,door,dm);gGlass*=1.0-dm*0.85;
    }else col=mix(col,glass,inOpen);
    float fr=rectm(q,vec2(0.0,1.85),vec2(bw*0.5-0.1,1.37),fw);col=mix(col,trim,clamp(fr-inOpen,0.0,1.0));
    col=mix(col,base*0.55,aa(v-0.5,fw));
    float fas=aa(abs(v-3.62)-0.4,fw);vec3 fcol=mix(acc2,trim,aa(abs(abs(v-3.62)-0.3)-0.03,fw));
    col=mix(col,fcol,fas);
    col=mix(col,trim,aa(abs(v-4.1)-0.1,fw)*(1.0-fas));
  }else{
    float fi=floor((v-GH)/FH);float vv=(v-GH)-fi*FH;float top=Ht-1.0;
    if(v>top){col=trim;col=mix(col,trim*0.82,aa(abs(v-(top+0.36))-0.045,fw));col*=1.0-0.2*aa(abs(v-(Ht-0.06))-0.06,fw);}
    else{
      float wW=1.1;float wb=fi<0.5?0.12:0.58;float wH=fi<0.5?2.38:2.0;vec2 q=vec2(bu,vv);vec2 wc=vec2(0.0,wb+wH*0.5);
      float win=rectm(q,wc,vec2(wW*0.5,wH*0.5),fw);float gm=rectm(q,wc,vec2(wW*0.5-0.07,wH*0.5-0.07),fw);
      float seedW=hash21(vec2(floor((zf?gW.x:gW.z)*0.37)+fi*7.3,floor(bayI)*1.3+fac.w));
      float dIn=-rectd(q,wc,vec2(wW*0.5-0.07,wH*0.5-0.07));float dTop=(wc.y+wH*0.5-0.07)-q.y;
      float rev=mix(0.32,1.0,smoothstep(0.0,0.12,dIn))*mix(0.55,1.0,smoothstep(0.0,0.28,dTop));
      vec3 gc_=roomInterior(vec2((q.x-wc.x)/(wW*0.5),(q.y-wb)/wH),seedW)*rev+vec3(0.02,0.026,0.034);
      float mul=max(rectm(q,wc,vec2(0.02,wH*0.5),fw),rectm(q,vec2(0.0,wb+wH*0.72),vec2(wW*0.5,0.025),fw));
      gc_=mix(gc_,trim*0.85,mul);
      if(fac.y>0.5){float sh1=max(rectm(q,vec2(wW*0.5+0.21,wb+wH*0.5),vec2(0.2,wH*0.5),fw),rectm(q,vec2(-wW*0.5-0.21,wb+wH*0.5),vec2(0.2,wH*0.5),fw));
        float lou=0.86+0.14*sqw(vv*14.0);col=mix(col,acc*lou,sh1);}
      col=mix(col,trim,win);col=mix(col,gc_,gm);gGlass=gm*(1.0-mul);
      col=mix(col,trim,rectm(q,vec2(0.0,wb-0.05),vec2(wW*0.5+0.12,0.04),fw)*step(0.5,fi));
      col=mix(col,trim,rectm(q,vec2(0.0,wb+wH+0.07),vec2(wW*0.5+0.1,0.07),fw));
      if(fi<0.5){float zone=rectm(q,vec2(0.0,0.62),vec2(bw*0.5-0.13,0.5),fw);float bars=sqw(bu*10.0);
        col=mix(col,vec3(0.025,0.027,0.032),zone*(0.15+0.75*bars));gGlass*=1.0-zone*bars*0.6;col=mix(col,vec3(0.025,0.027,0.032),rectm(q,vec2(0.0,1.13),vec2(bw*0.5-0.1,0.035),fw));
        col=mix(col,trim*0.92,rectm(q,vec2(0.0,0.0),vec2(bw*0.5,0.07),fw));}
      col=mix(col,trim,aa(abs(vv-0.03)-0.06,fw)*0.9);
      col*=1.0-0.15*smoothstep(top-0.9,top,v);
    }
  }
  float edge=min(u+0.5*W,0.5*W-u);col=mix(col,trim*0.97,aa(edge-0.32,fw)*sqw(v*0.7)*0.55);
  /* weathering: plaster grain, soiling near the ground, rain streaks under sills and cornices */
  float fine=1.0-smoothstep(0.004,0.03,fw);
  col*=1.0+(vnoise(vec2(u,v)*55.0)-0.5)*0.09*fine+(vnoise(vec2(u*9.0,v*1.3))-0.5)*0.07;
  col*=mix(0.86,1.0,smoothstep(0.0,1.1,v));
  float strk=vnoise(vec2(u*22.0,v*0.35));col*=1.0-0.085*smoothstep(0.55,0.85,strk)*smoothstep(Ht-0.4,Ht-2.6,v);
  return col;}
void main(){
  gW=vW;vec3 N=normalize(vN);int mat=int(vCol.w+0.5);vec3 alb=vCol.rgb;float d=length(vW-uCam);
  float rough=0.78,metal=0.0;float leaf=0.0;
  if(mat==8){vec3 V=normalize(uCam-vW);float c=leafCov(vL,vCol.rgb*17.0);float fwv=length(fwidth(vL));float con=1.0-smoothstep(0.08,0.4,fwv);
    float thr=(0.42+0.16*(1.0-abs(dot(N,V))))*con;if(c<thr)discard;
    alb=mix(alb*0.78,alb*1.15+vec3(0.03,0.045,0.0),smoothstep(0.38,0.72,c));leaf=1.0;}
  float sh=shadowAt(vW,(leaf>0.5&&dot(N,uSun)<0.0)?-N:N);
  if(mat==1){alb=facadeCol(alb,vL,normalize(vLN),vHf,vFac);rough=mix(0.8,0.07,gGlass);alb*=mix(1.0,0.6,gGlass);}
  else if(mat==2){float rows=0.92+0.08*sqw(vL.y*5.0);float rw=floor(vL.y*5.0);float tl=hash21(vec2(floor((vL.x+vL.z)*5.0+0.5*rw),rw));
    alb*=rows*(0.84+0.3*tl)*(0.9+0.2*vnoise(vL.xz*4.0));alb=mix(alb,vec3(0.13,0.17,0.1),0.35*smoothstep(0.62,0.8,vnoise(vL.xz*1.3+vL.y)));rough=0.42+0.2*tl;}
  else if(mat==3){float st=sqw(vL.x/0.6);vec3 alt=vFac.x>1.5?vec3(0.78,0.36,0.34):vec3(0.96,0.92,0.85);alb=mix(alb,alt,st);if(vFac.x<1.5)alb=mix(alb,vec3(0.93,0.88,0.80),st);rough=0.86;}
  else if(mat==4){float ang=atan(vL.z,vL.x);float cell=hash21(vec2(floor(ang*5.0),floor(vL.y*2.4)));vec3 pc=mix(vec3(0.85,0.55,0.4),vec3(0.35,0.55,0.62),step(0.5,cell));alb=mix(alb,pc,step(0.35,cell)*0.85);rough=0.6;}
  else if(mat==6)rough=0.3;
  else if(mat==7){rough=0.26;metal=1.0;}
  if(mat==5){oDir=vec4(alb,1.0);oAlb=vec4(0.0,0.0,0.0,1.0);oNrm=vec4(N,1.0);oDst=vec4(d,1.0,0.0,1.0);return;}
  gput(alb,N,sh,rough,metal,d,1.0);
  if(leaf>0.5)oDir.rgb+=alb*uSunCol*vec3(1.0,1.0,0.5)*(max(-dot(N,uSun),0.0)*sh*0.5);}`;
const VS_GROUND=HEAD+`layout(location=0)in vec3 a_p;uniform mat4 uVP;out vec3 vW;void main(){vW=a_p;gl_Position=uVP*vec4(a_p,1.0);}`;
const FS_GROUND=HEAD+G_COMMON+G_SUN+G_SHADOW+G_GOUT+G_RING+`
in vec3 vW;
float aa(float d,float w){return 1.0-smoothstep(-w,w,d);}
void main(){
  vec2 p=vW.xz;float z=p.y;float fw=max(length(fwidth(p)),1e-4);
  bool road=z<${CITY.kS.toFixed(2)}&&z>${CITY.kN.toFixed(2)};
  vec3 col;float rough=0.5;vec3 gN=vec3(0.0,1.0,0.0);
  if(!road){
    float zz=z+0.3;float row=floor(zz/0.6);float off=mod(row,2.0)*0.6;float ux=(p.x+off+0.6)/1.2;vec2 cell=vec2(floor(ux),row);
    vec2 loc=vec2(fract(ux)*1.2,fract(zz/0.6)*0.6);float dj=min(min(loc.x,1.2-loc.x),min(loc.y,0.6-loc.y));
    float h=hash21(cell);vec3 slab=S(vec3(0.88,0.82,0.76))*(0.9+0.14*h)*mix(vec3(1.0,0.97,0.94),vec3(0.96,0.98,1.0),hash21(cell+7.0));
    float joint=aa(dj-0.006,fw+0.0015);col=mix(slab,slab*0.32,joint);col*=1.0-0.12*(1.0-smoothstep(0.0,0.03+fw,dj));rough=mix(mix(0.3,0.52,hash21(cell+3.0)),0.92,joint);
    float ex=min(loc.x,1.2-loc.x),ey=min(loc.y,0.6-loc.y);vec2 ed=vec2(loc.x<1.2-loc.x?-1.0:1.0,loc.y<0.6-loc.y?-1.0:1.0);
    vec2 bev=(ex<ey)?vec2(ed.x,0.0):vec2(0.0,ed.y);float bevS=smoothstep(0.024,0.004,dj);
    gN=normalize(vec3((hash21(cell+11.0)-0.5)*0.03+bev.x*bevS*0.6,1.0,(hash21(cell+23.0)-0.5)*0.03+bev.y*bevS*0.6));
  }else{
    col=S(vec3(0.47,0.48,0.53));rough=0.56;
    float wear=mix(0.5,1.0,smoothstep(0.3,0.6,vnoise(p*6.0)*0.7+vnoise(p*29.0)*0.3));
    float ln=aa(abs(z+3.6)-0.9,fw);col=mix(col,S(vec3(0.82,0.52,0.44)),ln);
    float lw=aa(abs(z+7.4)-0.9,fw);col=mix(col,S(vec3(0.82,0.52,0.44)),lw);
    float l1=aa(abs(z+4.5)-0.05,fw)+aa(abs(z+6.5)-0.05,fw)+aa(abs(z+2.7)-0.04,fw)+aa(abs(z+8.3)-0.04,fw);col=mix(col,S(vec3(0.94,0.93,0.9)),clamp(l1,0.0,1.0)*0.9*wear);
    float dash=aa(abs(z+5.5)-0.05,fw)*step(0.4,fract(p.x/5.0));col=mix(col,S(vec3(0.94,0.93,0.9)),dash*wear);
    float zb=aa(abs(p.x+11.0)-1.5,fw)*step(0.5,mod(floor((p.x+12.5)/0.5),2.0)<0.5?1.0:0.0);col=mix(col,S(vec3(0.95,0.94,0.91))*(0.9+0.1*vnoise(p*30.0)),zb*wear);
    float sp=step(0.965,hash21(floor(p*350.0)));col*=1.0+0.35*sp*(1.0-smoothstep(0.001,0.004,fw));
  }
  /* kerb stones */
  float kerb=max(aa(abs(z-(${CITY.kS.toFixed(2)}+0.12))-0.12,fw),aa(abs(z-(${CITY.kN.toFixed(2)}-0.12))-0.12,fw));col=mix(col,S(vec3(0.84,0.82,0.80)),kerb);
  /* tree pits */
  float tx=4.5+9.0*floor((p.x-4.5)/9.0+0.5);if(tx>-59.0&&tx<50.0){float dd=length(p-vec2(tx,-10.3));
    col=mix(col,S(vec3(0.62,0.55,0.48))*(0.85+0.3*vnoise(p*40.0)),aa(dd-0.8,fw));col=mix(col,S(vec3(0.16,0.17,0.19)),aa(abs(dd-0.86)-0.05,fw));}
  /* large soft stains, tiny dark spots (gum / dirt) and utility covers */
  float stn=vnoise(p*0.8+7.0)*0.6+vnoise(p*3.1)*0.4;col*=1.0-0.11*smoothstep(0.55,0.8,stn);
  {vec2 gp=p*6.0,gc=floor(gp);float gh=hash21(gc+3.3);float gd=length(fract(gp)-0.5+(hash21(gc+8.8)-0.5)*0.5);col*=1.0-0.3*step(0.94,gh)*aa(gd-0.1,fw*6.0);}
  {vec2 mcs[3]=vec2[3](vec2(-21.0,-5.5),vec2(31.0,-5.5),vec2(12.0,5.3));float mh=0.0,mr=0.0;
   for(int i=0;i<3;i++){float dm=length(p-mcs[i]);mh=max(mh,aa(dm-0.4,fw));mr=max(mr,aa(abs(dm-0.29)-0.012,fw)+aa(abs(dm-0.15)-0.01,fw));}
   col=mix(col,S(vec3(0.2,0.2,0.21))*(0.85+0.3*vnoise(p*45.0)),mh);col=mix(col,col*0.55,mr*mh);rough=mix(rough,0.34,mh);}
  /* fine stone grain, faded by pixel footprint so far views stay clean */
  float g1=vnoise(p*1100.0)-0.5,g2=vnoise(p*95.0)-0.5,g3=vnoise(p*0.6)-0.5;
  col*=1.0+g1*0.14*(1.0-smoothstep(0.0006,0.003,fw))+g2*0.12*(1.0-smoothstep(0.006,0.05,fw))+g3*0.07;
  float sh=shadowAt(vW,vec3(0,1,0));float ring=1.0;
  /* the ring's own contact shadow & occlusion, from the same SDF the ring is drawn with */
  vec3 rp=vec3(p.x,0.0,p.y)*1000.0;
  if(length(rp.xz)<45.0){
    vec3 lo=toLocal(rp+vec3(0.0,0.03,0.0));float d0=ringSDF(lo);ring*=1.0-0.55*exp(-max(d0,0.0)*0.42);
    float res=1.0,t=0.06;vec3 ld=toLocalDir(uSun);
    for(int i=0;i<40;i++){float h2=ringSDF(toLocal(rp+vec3(0.0,0.03,0.0)+uSun*t));res=min(res,7.0*h2/t);t+=clamp(h2,0.04,2.0);if(res<0.001||t>40.0)break;}
    sh=min(sh,clamp(res,0.0,1.0));}
  float d=length(vW-uCam);gput(col,gN,sh,rough,0.0,d,ring);}`;
const VS_FS=`#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;
const FS_SKY=HEAD+G_COMMON+G_SUN+`
uniform vec2 uRes,uJit;uniform vec3 uRight,uUp,uFwd;uniform float uTy,uTime;out vec4 outc;
void main(){vec2 ndc=(gl_FragCoord.xy-uJit-0.5*uRes)/(0.5*uRes.y);vec3 d=normalize(uFwd+ndc.x*uTy*uRight+ndc.y*uTy*uUp);
  vec3 c=skyGrad(d);
  if(d.y>0.0){vec2 q=d.xz/(d.y+0.22)*0.8+vec2(uTime*0.004,0.0);float n=0.5*vnoise(q*2.0)+0.3*vnoise(q*4.3)+0.2*vnoise(q*9.0);
    float cl=smoothstep(0.56,0.66,n)*smoothstep(0.0,0.14,d.y);vec3 cc=mix(vec3(0.92,0.86,0.82),vec3(1.05,1.0,0.96),smoothstep(0.55,0.8,n));c=mix(c,cc,cl*0.85);}
  outc=vec4(c,10000.0);}`;
const FS_RING=HEAD+G_COMMON+G_SUN+G_RING+`
uniform sampler2D uScene;uniform vec2 uRes,uJit;uniform vec3 uRight,uUp,uFwd;uniform float uTy;uniform vec3 uCamMM;
uniform vec3 uF0;uniform float uRough;out vec4 outc;
vec2 cylHit(vec3 ro,vec3 rd,float R,float hh){float a=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-R*R;float t0=-1e9,t1=1e9;
  if(a>1e-10){float di=b*b-a*c;if(di<0.0)return vec2(1.0,-1.0);float s=sqrt(di);t0=(-b-s)/a;t1=(-b+s)/a;}else if(c>0.0)return vec2(1.0,-1.0);
  if(abs(rd.y)>1e-10){float ta=(-hh-ro.y)/rd.y,tb=(hh-ro.y)/rd.y;t0=max(t0,min(ta,tb));t1=min(t1,max(ta,tb));}else if(abs(ro.y)>hh)return vec2(1.0,-1.0);
  return vec2(t0,t1);}
void main(){
  vec4 sc=texelFetch(uScene,ivec2(gl_FragCoord.xy),0);outc=sc;
  vec2 ndc=(gl_FragCoord.xy-uJit-0.5*uRes)/(0.5*uRes.y);vec3 rd=normalize(uFwd+ndc.x*uTy*uRight+ndc.y*uTy*uUp);
  vec3 lo=toLocal(uCamMM),ld=toLocalDir(rd);
  vec2 iv=cylHit(lo,ld,${'uBR'},${'uBH'});
  if(iv.y<0.0)return;
  float t=max(iv.x,0.0);float hit=-1.0;
  for(int i=0;i<110;i++){float d=ringSDF(lo+ld*t);if(d<0.0008+0.0001*t){hit=t;break;}t+=d*0.9;if(t>iv.y)break;}
  if(hit<0.0)return;
  if(hit*0.001>=sc.a)return;
  vec3 p=lo+ld*hit;vec3 N=toWorldDir(ringNormal(p));vec3 V=-rd;float NoV=max(dot(N,V),0.0);vec3 R=reflect(rd,N);
  vec3 env=cityEnv(R);vec3 envB=cityEnv(normalize(mix(R,N,clamp(uRough*1.4,0.0,1.0))));env=mix(env,envB,smoothstep(0.08,0.5,uRough));
  vec3 F=uF0+(1.0-uF0)*pow(1.0-NoV,5.0);vec3 c=F*env;
  float a2=max(uRough*uRough,0.004);float s=max(dot(R,uSun),0.0);c+=F*uSunCol*pow(s,min(2.0/(a2)-1.0,900.0))*(0.6+4.0*a2)*0.35;
  float ao=0.55+0.45*clamp(N.y*0.5+0.5,0.0,1.0);c*=mix(1.0,ao,0.6);
  outc=vec4(c,hit*0.001);}`.replace('uBR','uBoundR').replace('uBH','uBoundH').replace('uniform vec3 uF0;','uniform float uBoundR,uBoundH;uniform vec3 uF0;');
/* ------------------------------------------------ screen-space passes */
const G_SS=`
uniform vec2 uRes,uJit;uniform vec3 uRight,uUp,uFwd;uniform float uTy;
vec3 rayDirAt(vec2 fc){vec2 ndc=(fc-uJit-0.5*uRes)/(0.5*uRes.y);return normalize(uFwd+ndc.x*uTy*uRight+ndc.y*uTy*uUp);}
vec2 projPix(vec3 q,out float z){z=dot(q,uFwd);float x=dot(q,uRight),y=dot(q,uUp);float k=0.5*uRes.y/(z*uTy);return vec2(x*k+0.5*uRes.x,y*k+0.5*uRes.y)+uJit;}
bool onScreen(vec2 p){return p.x>=0.5&&p.y>=0.5&&p.x<uRes.x-0.5&&p.y<uRes.y-0.5;}
`;
/* direct + ambient with no occlusion: the buffer the screen-space passes gather light from */
const FS_PRELIT=HEAD+G_COMMON+G_SUN+`
uniform sampler2D uDir,uAlb,uNrm,uDst;out vec4 o;
void main(){ivec2 f=ivec2(gl_FragCoord.xy);vec4 d=texelFetch(uDir,f,0);
  if(texelFetch(uDst,f,0).r>9000.0){o=vec4(d.rgb,1.0);return;}
  vec4 a=texelFetch(uAlb,f,0);vec4 n=texelFetch(uNrm,f,0);float metal=step(1.5,n.w);
  o=vec4(d.rgb+a.rgb*(1.0-metal)*hemiAmb(n.xyz)*a.a,1.0);}`;
/* horizon-style ambient occlusion + one bounce of colour gathered from the lit buffer (half resolution) */
const FS_AO=HEAD+G_COMMON+G_SUN+G_SS+`
uniform sampler2D uNrm,uDst,uLit;uniform float uAOR,uAOStr;uniform int uDirs,uSteps;out vec4 o;
void main(){
  ivec2 h=ivec2(gl_FragCoord.xy);ivec2 f=h*2+1;o=vec4(0.0,0.0,0.0,1.0);
  float d0=texelFetch(uDst,f,0).r;if(d0>9000.0)return;
  vec3 N=texelFetch(uNrm,f,0).xyz;vec3 P=rayDirAt(vec2(f)+0.5)*d0;
  float z=dot(P,uFwd);float ppm=0.5*uRes.y/(uTy*max(z,0.05));float Rp=clamp(uAOR*ppm,3.0,0.2*uRes.y);
  float rot=6.2831853*ignT(vec2(h));float jit=ignT(vec2(h)+17.0);
  float occSum=0.0;vec3 gi=vec3(0.0);float giW=0.0;ivec2 sz=ivec2(uRes);
  for(int j=0;j<8;j++){if(j>=uDirs)break;
    float ang=rot+float(j)*6.2831853/float(uDirs);vec2 dir=vec2(cos(ang),sin(ang));float m=0.0;
    for(int i=0;i<10;i++){if(i>=uSteps)break;
      float tt=(float(i)+jit)/float(uSteps);tt=tt*tt*0.9+0.04;
      ivec2 sp=f+ivec2(floor(dir*Rp*tt+0.5));
      if(sp.x<0||sp.y<0||sp.x>=sz.x||sp.y>=sz.y)break;
      float sd=texelFetch(uDst,sp,0).r;if(sd>9000.0)continue;
      vec3 v=rayDirAt(vec2(sp)+0.5)*sd-P;float l2=dot(v,v);if(l2<1e-6)continue;
      vec3 vh=v*inversesqrt(l2);float att=clamp(1.0-l2/(uAOR*uAOR),0.0,1.0);
      float oc=max(dot(N,vh)-0.1,0.0)*att;m=max(m,oc);
      if(oc>0.0){vec3 Ns=texelFetch(uNrm,sp,0).xyz;float w=oc*clamp(dot(Ns,-vh)*1.5+0.25,0.0,1.0);gi+=texelFetch(uLit,sp,0).rgb*w;giW+=w;}
    }
    occSum+=m;}
  float ao=clamp(1.0-occSum/float(uDirs)*uAOStr,0.0,1.0);
  vec3 b=giW>1e-4?gi/giW:vec3(0.0);
  o=vec4(b*(1.0-ao),ao);}`;
/* depth/normal-aware 4x4 blur: removes the rotation noise of the AO pass */
const FS_BLUR=HEAD+`
uniform sampler2D uAO,uNrm,uDst;out vec4 o;
void main(){
  ivec2 h=ivec2(gl_FragCoord.xy);ivec2 f=2*h+1;float d0=texelFetch(uDst,f,0).r;
  if(d0>9000.0){o=vec4(0.0,0.0,0.0,1.0);return;}
  vec3 n0=texelFetch(uNrm,f,0).xyz;vec4 acc=vec4(0.0);float ws=0.0;ivec2 hs=textureSize(uAO,0);
  for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){
    ivec2 q=clamp(h+ivec2(x,y),ivec2(0),hs-1);ivec2 fq=2*q+1;float dq=texelFetch(uDst,fq,0).r;if(dq>9000.0)continue;
    vec3 nq=texelFetch(uNrm,fq,0).xyz;float w=exp(-abs(dq-d0)/(0.035*d0+0.03))*pow(max(dot(n0,nq),0.0),10.0);
    acc+=texelFetch(uAO,q,0)*w;ws+=w;}
  o=ws>1e-4?acc/ws:texelFetch(uAO,h,0);}`;
/* screen-space reflections, half resolution, ray-marched against the distance buffer, cone-blurred through the lit mip chain */
const FS_SSR=HEAD+G_COMMON+G_SUN+G_SS+`
uniform sampler2D uNrm,uDst,uLit;uniform int uSteps;out vec4 o;
void main(){
  ivec2 h=ivec2(gl_FragCoord.xy);ivec2 f=h*2+1;o=vec4(0.0);
  float d0=texelFetch(uDst,f,0).r;if(d0>9000.0)return;
  vec4 nv=texelFetch(uNrm,f,0);float metal=step(1.5,nv.w);float rough=nv.w-2.0*metal;if(rough>0.66)return;
  vec3 N=nv.xyz;vec3 rd=rayDirAt(vec2(f)+0.5);vec3 P=rd*d0;vec3 R=reflect(rd,N);
  float facing=smoothstep(-0.35,0.25,dot(R,rd));if(facing<=0.0)return;
  float t=0.05+0.05*ignT(vec2(h)+3.0);float tp=0.0;bool hit=false;vec2 pix=vec2(0.0);float ht=0.0;
  for(int i=0;i<64;i++){if(i>=uSteps)break;
    vec3 Q=P+R*t;float z;vec2 pp=projPix(Q,z);
    if(z<0.03||!onScreen(pp))break;
    float sd=texelFetch(uDst,ivec2(pp),0).r;float diff=length(Q)-sd;float th=0.06+0.1*t;
    if(diff>0.0&&diff<th*2.0){
      float lo=tp,hi=t;
      for(int k=0;k<5;k++){float m=0.5*(lo+hi);float zq;vec2 pq=projPix(P+R*m,zq);float sq=texelFetch(uDst,ivec2(clamp(pq,vec2(0.5),uRes-0.5)),0).r;if(length(P+R*m)-sq>0.0)hi=m;else lo=m;}
      float zq;vec2 pq=projPix(P+R*hi,zq);
      if(onScreen(pq)){vec3 Nh=texelFetch(uNrm,ivec2(pq),0).xyz;
        if(dot(Nh,R)<0.3&&texelFetch(uDst,ivec2(pq),0).r<9000.0){hit=true;pix=pq;ht=hi;break;}}
    }
    tp=t;t+=0.06+t*0.1;}
  if(!hit)return;
  vec2 e=min(pix/uRes,1.0-pix/uRes);float conf=smoothstep(0.0,0.07,min(e.x,e.y))*facing*(1.0-smoothstep(9.0,22.0,ht));
  float zh=max(dot(rd*d0+R*ht,uFwd),0.2);float px=rough*0.9*ht/zh*0.5*uRes.y/uTy;float lod=clamp(log2(1.0+px),0.0,6.0);
  vec3 c=textureLod(uLit,pix/uRes,lod).rgb;c=mix(c,uFogCol,1.0-exp(-ht*0.0068));
  o=vec4(c,conf);}`;
/* deferred resolve: direct + occluded ambient + bounce + specular + atmosphere */
const FS_RESOLVE=HEAD+G_COMMON+G_SUN+G_SS+`
uniform sampler2D uDir,uAlb,uNrm,uDst,uAO,uSSR;uniform sampler2DShadow uShadow;uniform mat4 uLightVP;uniform vec2 uHalf;uniform float uAmbK,uGIK,uSpecK,uCS,uAOon,uSSRon,uShaft;uniform int uDbg,uVolN;out vec4 o;
vec3 mbounce(float ao,vec3 a){vec3 A=2.0404*a-0.3324;vec3 B=-4.7951*a+0.6417;vec3 C=2.7552*a+0.6903;return max(vec3(ao),((ao*A+B)*ao+C)*ao);}
vec3 envBRDF(vec3 F0,float r,float nv){const vec4 c0=vec4(-1.0,-0.0275,-0.572,0.022);const vec4 c1=vec4(1.0,0.0425,1.04,-0.04);
  vec4 q=r*c0+c1;float a004=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a004+q.zw;return F0*ab.x+ab.y;}
float contactShadow(vec3 P,vec3 N,float jit){
  for(int i=0;i<10;i++){float t=(float(i)+0.5+jit*0.9)/10.0;t=t*t;vec3 Q=P+N*0.015+uSun*(0.6*t+0.01);float z;vec2 pp=projPix(Q,z);
    if(z<0.03||!onScreen(pp))break;float sd=texelFetch(uDst,ivec2(pp),0).r;float diff=length(Q)-sd;
    if(diff>0.012+0.04*t&&diff<0.16)return 0.0;}
  return 1.0;}
/* march the haze through the sun's shadow map: returns (mean lit fraction, accumulated in-scatter) */
vec2 volMarch(vec3 rd,float d){float lit=1.0,shaft=0.0;
  if(uVolN>0){float tEnd=min(d,90.0),stp=tEnd/float(uVolN),jt=ignT(gl_FragCoord.xy+9.0),aV=0.0,aW=0.0;
    for(int i=0;i<32;i++){if(i>=uVolN)break;float t=(float(i)+jt)*stp;vec3 Q=uCam+rd*t;float dn=exp(-max(Q.y,0.0)*0.13);
      vec4 lp=uLightVP*vec4(Q,1.0);vec3 sp=lp.xyz/lp.w*0.5+0.5;float vis=1.0;
      if(sp.x>0.0&&sp.x<1.0&&sp.y>0.0&&sp.y<1.0&&sp.z<1.0)vis=texture(uShadow,vec3(sp.xy,sp.z-0.0016));
      aV+=vis*dn;aW+=dn;}
    lit=aV/max(aW,1e-3);shaft=aV*stp;}
  return vec2(lit,shaft);}
vec3 shaftAdd(float shaft,float sd2){float g=0.45;float hg=(1.0-g*g)/pow(1.0+g*g-2.0*g*sd2,1.5);
  return uSunCol*vec3(1.0,0.86,0.62)*shaft*0.0105*uShaft*mix(1.0,hg*0.31,0.5);}
void main(){
  ivec2 f=ivec2(gl_FragCoord.xy);vec4 dir=texelFetch(uDir,f,0);vec2 ds=texelFetch(uDst,f,0).rg;float d=ds.x;
  if(d>9000.0){vec3 rs=rayDirAt(vec2(f)+0.5);o=vec4(dir.rgb+shaftAdd(volMarch(rs,d).y,dot(rs,uSun)),d);return;}
  vec4 a4=texelFetch(uAlb,f,0);vec4 nv=texelFetch(uNrm,f,0);
  vec3 N=nv.xyz;float metal=step(1.5,nv.w);float rough=nv.w-2.0*metal;vec3 alb=a4.rgb;
  vec3 rd=rayDirAt(vec2(f)+0.5);vec3 V=-rd;float NoV=max(dot(N,V),1e-3);vec3 P=rd*d;
  /* depth-aware upsample of the half-res AO / SSR */
  vec2 hp=(vec2(f)+0.5)*0.5-0.5;ivec2 h0=ivec2(floor(hp));vec2 fr=hp-vec2(h0);ivec2 hm=ivec2(uHalf)-1;
  vec4 ao4=vec4(0.0),sr=vec4(0.0);float ws=0.0;
  for(int k=0;k<4;k++){ivec2 q=clamp(h0+ivec2(k&1,k>>1),ivec2(0),hm);ivec2 fq=2*q+1;float dq=texelFetch(uDst,fq,0).r;
    float wb=(((k&1)==1)?fr.x:1.0-fr.x)*(((k>>1)==1)?fr.y:1.0-fr.y);
    float w=wb*exp(-abs(dq-d)/(0.04*d+0.03))*(0.05+pow(max(dot(N,texelFetch(uNrm,fq,0).xyz),0.0),8.0));
    ao4+=texelFetch(uAO,q,0)*w;sr+=texelFetch(uSSR,q,0)*w;ws+=w;}
  if(ws>1e-5){ao4/=ws;sr/=ws;}else{ao4=vec4(0.0,0.0,0.0,1.0);sr=vec4(0.0);}
  if(uAOon<0.5)ao4=vec4(0.0,0.0,0.0,1.0);if(uSSRon<0.5)sr=vec4(0.0);
  /* sun: screen-space contact shadow on top of the soft shadow map */
  float sh=ds.g;float cs=1.0;if(uCS>0.5&&sh>0.02&&dot(N,uSun)>0.02)cs=contactShadow(P,N,ignT(gl_FragCoord.xy+5.0));
  vec3 direct=dir.rgb*cs;
  float ao=ao4.a*a4.a;vec3 dA=alb*(1.0-metal);
  vec3 amb=dA*(hemiAmb(N)*mbounce(ao,dA)+ao4.rgb*uGIK)*uAmbK;
  /* specular: environment / SSR through the split-sum approximation, plus the sun lobe */
  vec3 F0=mix(vec3(rough<0.1?0.05:0.04),alb,metal);vec3 R=reflect(rd,N);
  vec3 env=cityEnv(R);vec3 envB=cityEnv(normalize(mix(R,N,clamp(rough*1.3,0.0,1.0))));env=mix(env,envB,smoothstep(0.1,0.6,rough));
  vec3 refl=mix(env,sr.rgb,sr.a);
  float so=clamp(pow(NoV+ao,exp2(-16.0*rough-1.0))-1.0+ao,0.0,1.0);
  vec3 spec=envBRDF(F0,rough,NoV)*refl*so*uSpecK;
  vec3 L=uSun;vec3 H=normalize(L+V);float NoL=max(dot(N,L),0.0),NoH=max(dot(N,H),0.0),VoH=max(dot(V,H),0.0);
  float a=max(rough*rough,0.03);float a2=a*a;float dd=NoH*NoH*(a2-1.0)+1.0;float D=min(a2/(3.14159265*dd*dd),30.0);
  float Vis=0.5/(NoL*sqrt(NoV*NoV*(1.0-a2)+a2)+NoV*sqrt(NoL*NoL*(1.0-a2)+a2)+1e-4);
  spec+=(F0+(1.0-F0)*pow(1.0-VoH,5.0))*D*Vis*NoL*uSunCol*(sh*cs)*0.5;
  vec3 col=direct+amb+spec;
  /* atmosphere: distance haze with a little forward scattering towards the sun */
  float sd2=dot(rd,uSun);float sd=max(sd2,0.0);float fogF=1.0-exp(-d*0.0068);
  /* march the haze through the sun's shadow map: lit air glows, shadowed air stays cool -> light shafts */
  vec2 vm=volMarch(rd,d);float lit=vm.x,shaft=vm.y;
  vec3 fogC=uFogCol*mix(vec3(0.62,0.66,0.74),vec3(1.06,1.0,0.9),lit)*(1.0+0.28*pow(sd,5.0))+vec3(1.0,0.82,0.58)*pow(sd,14.0)*0.22;
  col=mix(col,fogC,fogF);
  col+=shaftAdd(shaft,sd2);
  o=vec4(col,d);
  if(uDbg==1)o=vec4(vec3(sh),d);else if(uDbg==2)o=vec4(vec3(ao),d);else if(uDbg==3)o=vec4(ao4.rgb*3.0,d);else if(uDbg==4)o=vec4(sr.rgb*sr.a,d);else if(uDbg==5)o=vec4(N*0.5+0.5,d);else if(uDbg==6)o=vec4(vec3(cs),d);else if(uDbg==7)o=vec4(spec,d);}`;
/* temporal anti-aliasing: reproject last frame through the distance buffer, clip it to the local colour box, blend */
const FS_TAA=HEAD+G_SS+`
uniform sampler2D uCur,uHist;uniform vec3 uCam,uPCam,uPRight,uPUp,uPFwd;uniform float uPTy,uHistOn,uBlend;out vec4 o;
const vec3 LUM=vec3(0.25,0.5,0.25);
vec3 cmp(vec3 c){return c/(1.0+dot(c,LUM));}
vec3 toY(vec3 c){return vec3(dot(c,LUM),0.5*(c.r-c.b),dot(c,vec3(-0.25,0.5,-0.25)));}
vec3 fromY(vec3 y){float t=y.x-y.z;return vec3(t+y.y,y.x+y.z,t-y.y);}
vec3 histCR(vec2 p){vec2 tp=floor(p-0.5)+0.5;vec2 f=p-tp;
  vec2 w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f);
  vec2 w12=w1+w2;vec2 t12=(tp+w2/w12)/uRes,t0=(tp-1.0)/uRes,t3=(tp+2.0)/uRes;
  vec3 r=texture(uHist,vec2(t12.x,t0.y)).rgb*(w12.x*w0.y)+texture(uHist,vec2(t0.x,t12.y)).rgb*(w0.x*w12.y)+texture(uHist,t12).rgb*(w12.x*w12.y)
        +texture(uHist,vec2(t3.x,t12.y)).rgb*(w3.x*w12.y)+texture(uHist,vec2(t12.x,t3.y)).rgb*(w12.x*w3.y);
  return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.0);}
void main(){ivec2 f=ivec2(gl_FragCoord.xy);ivec2 hi=ivec2(uRes)-1;vec4 c0=texelFetch(uCur,f,0);float d=c0.a;
  vec3 m1=vec3(0.0),m2=vec3(0.0),mn=vec3(1e9),mx=vec3(-1e9),cc=vec3(0.0);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 s=toY(cmp(texelFetch(uCur,clamp(f+ivec2(i,j),ivec2(0),hi),0).rgb));m1+=s;m2+=s*s;mn=min(mn,s);mx=max(mx,s);if(i==0&&j==0)cc=s;}
  m1/=9.0;vec3 sg=sqrt(max(m2/9.0-m1*m1,0.0));
  vec3 lo=max(m1-1.2*sg,mn),up=min(m1+1.2*sg,mx);
  /* where was this surface point last frame? (uJit is 0 here: the history lives on the un-jittered grid) */
  vec3 rd=rayDirAt(vec2(f)+0.5);vec3 q=uCam+rd*d-uPCam;float z=dot(q,uPFwd);
  vec2 pp=vec2(dot(q,uPRight),dot(q,uPUp))*(0.5*uRes.y/(max(z,1e-4)*uPTy))+0.5*uRes;
  bool ok=uHistOn>0.5&&z>0.0&&pp.x>=1.0&&pp.y>=1.0&&pp.x<uRes.x-1.0&&pp.y<uRes.y-1.0;
  float w=1.0;vec3 res=cc;
  if(ok){
    float dh=texelFetch(uHist,clamp(ivec2(floor(pp)),ivec2(0),hi),0).a;float dE=length(q);
    float dz=abs(dh-dE)/(0.045*dE+0.04);
    vec3 hist=toY(cmp(histCR(pp)));
    vec3 cen=0.5*(lo+up),ext=0.5*(up-lo)+1e-4;vec3 v=hist-cen;vec3 av=abs(v/ext);float mxa=max(av.x,max(av.y,av.z));
    vec3 hc=mxa>1.0?cen+v/mxa:hist;
    w=uBlend;w=mix(w,0.45,clamp((mxa-1.0)*0.6,0.0,1.0));w=mix(w,1.0,smoothstep(0.7,1.6,dz));
    res=mix(hc,cc,w);}
  vec3 c=fromY(res);float yy=min(dot(c,LUM),0.9995);c=max(c,0.0)/(1.0-yy);
  o=vec4(c,d);}`;
/* bloom: Karis-filtered threshold + 13-tap downsample, tent upsample */
const FS_BDOWN=HEAD+`
uniform sampler2D uSrc;uniform vec2 uTexel;uniform float uFirst,uThr,uKnee;out vec4 o;
vec3 pre(vec3 c){if(uFirst<0.5)return c;float br=max(c.r,max(c.g,c.b));float sf=clamp(br-uThr+uKnee,0.0,2.0*uKnee);sf=sf*sf/(4.0*uKnee+1e-4);return c*(max(sf,br-uThr)/max(br,1e-4));}
vec3 tx(vec2 uv,vec2 d){return pre(texture(uSrc,uv+d*uTexel).rgb);}
void main(){vec2 uv=gl_FragCoord.xy*uTexel*0.5;
  vec3 a=tx(uv,vec2(-2,2)),b=tx(uv,vec2(0,2)),c=tx(uv,vec2(2,2)),d=tx(uv,vec2(-2,0)),e=tx(uv,vec2(0,0)),f=tx(uv,vec2(2,0)),g=tx(uv,vec2(-2,-2)),h=tx(uv,vec2(0,-2)),i=tx(uv,vec2(2,-2));
  vec3 j=tx(uv,vec2(-1,1)),k=tx(uv,vec2(1,1)),l=tx(uv,vec2(-1,-1)),m=tx(uv,vec2(1,-1));
  o=vec4(e*0.125+(a+c+g+i)*0.03125+(b+d+f+h)*0.0625+(j+k+l+m)*0.125,1.0);}`;
const FS_BUP=HEAD+`
uniform sampler2D uLow,uHigh;uniform vec2 uTexel;out vec4 o;
void main(){vec2 uv=(gl_FragCoord.xy)*uTexel;vec2 t=uTexel*1.0;
  vec3 s=texture(uLow,uv).rgb*4.0+(texture(uLow,uv+vec2(t.x,0)).rgb+texture(uLow,uv-vec2(t.x,0)).rgb+texture(uLow,uv+vec2(0,t.y)).rgb+texture(uLow,uv-vec2(0,t.y)).rgb)*2.0
   +texture(uLow,uv+t).rgb+texture(uLow,uv-t).rgb+texture(uLow,uv+vec2(t.x,-t.y)).rgb+texture(uLow,uv+vec2(-t.x,t.y)).rgb;
  o=vec4(texture(uHigh,uv).rgb+s*(1.0/16.0),1.0);}`;
/* lens: equidistant fisheye remap, chromatic fringing, bloom, AgX-style filmic tonemap, grade, vignette, grain */
const FS_LENS=HEAD+`
uniform sampler2D uSrc,uBloom;uniform vec2 uRes;uniform float uAspect,uK,uT0,uTh1,uTy,uExp,uTime,uBloomI;uniform vec3 uLook;out vec4 o;
vec3 agxCurve(vec3 x){vec3 x2=x*x,x4=x2*x2;return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232;}
vec3 agx(vec3 v){
  const mat3 im=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104);
  const mat3 om=mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116);
  const float mn=-12.47393,mx=4.026069;
  v=im*max(v,vec3(1e-5));v=clamp(log2(v),mn,mx);v=(v-mn)/(mx-mn);v=agxCurve(v);
  v=pow(max(v,vec3(0.0)),vec3(uLook.x));float l=dot(v,vec3(0.2126,0.7152,0.0722));v=l+uLook.y*(v-l);   /* look: contrast + saturation */
  return clamp(om*v,0.0,1.0);}
float thetaOf(float r){return mix(atan(r*uT0),r*uTh1,uK);}
vec3 samp(vec2 p){float r=length(p);vec2 uv;if(r<1e-5)uv=vec2(0.5);else{float q=tan(thetaOf(r))/uTy;vec2 qq=p/r*q;uv=vec2(qq.x/uAspect*0.5+0.5,qq.y*0.5+0.5);}
  return texture(uSrc,uv).rgb+texture(uBloom,uv).rgb*uBloomI;}
void main(){
  vec2 p=(gl_FragCoord.xy-0.5*uRes)/(0.5*uRes.y);float r=length(p);vec2 px=vec2(1.0)/(0.5*uRes.y);
  float ca=0.0035*uK*r*r;vec3 c=vec3(0.0);
  vec2 o4[4]=vec2[4](vec2(0.25,0.1),vec2(-0.1,0.25),vec2(-0.25,-0.1),vec2(0.1,-0.25));
  for(int i=0;i<4;i++){vec2 q=p+o4[i]*px;c+=vec3(samp(q*(1.0+ca)).r,samp(q).g,samp(q*(1.0-ca)).b);}
  c*=0.25*uExp*uLook.z;
  c=agx(c);c=c*vec3(1.015,1.0,0.985);   /* AgX output is already display-referred */
  float vig=1.0-(0.12+0.38*uK)*smoothstep(0.55,2.0,r);c*=vig;
  float n=fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453);c+=(n-0.5)*(1.5/255.0)*(0.5+uK);
  o=vec4(c,1.0);}`;
const FS_COMP=`#version 300 es\nprecision highp float;uniform sampler2D uPT,uCity;uniform float uMix;out vec4 o;
void main(){ivec2 f=ivec2(gl_FragCoord.xy);o=vec4(mix(texelFetch(uPT,f,0).rgb,texelFetch(uCity,f,0).rgb,uMix),1.0);}`;
/* ------------------------------------------------ GL objects */
let CGL=null;
function glBufferOf(target,data,usage){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,usage||gl.STATIC_DRAW);return b;}
function mkProg(vs,fs){const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error('Shader: '+gl.getShaderInfoLog(o)+'\n'+s.split('\n').map((l,i)=>(i+1)+': '+l).slice(0,0).join('\n'));return o;};
  const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('Link: '+gl.getProgramInfoLog(p));
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace(/\[0\]$/,'')]=gl.getUniformLocation(p,a.name);}return {p,u};}
function initCityGL(){
  const G={};
  G.progs={prim:mkProg(VS_PRIM,FS_PRIM),cap:mkProg(VS_CAP,FS_CAP),primSh:mkProg(VS_PRIM,FS_SHPRIM),capSh:mkProg(VS_CAP,FS_NULL),
    ground:mkProg(VS_GROUND,FS_GROUND),sky:mkProg(VS_FS,FS_SKY),ring:mkProg(VS_FS,FS_RING),lens:mkProg(VS_FS,FS_LENS),comp:mkProg(VS_FS,FS_COMP),
    prelit:mkProg(VS_FS,FS_PRELIT),ao:mkProg(VS_FS,FS_AO),blur:mkProg(VS_FS,FS_BLUR),ssr:mkProg(VS_FS,FS_SSR),resolve:mkProg(VS_FS,FS_RESOLVE),bdown:mkProg(VS_FS,FS_BDOWN),bup:mkProg(VS_FS,FS_BUP),taa:mkProg(VS_FS,FS_TAA)};
  /* meshes */
  const prims=[meshBox(),meshCyl(20,false,0),meshCyl(4,true,Math.PI/4),meshSphere(14,20),meshTorus(1,0.05,36,8)];
  const cm=meshCapsule(10,14);
  G.cap={vbo:glBufferOf(gl.ARRAY_BUFFER,cm.v),ibo:glBufferOf(gl.ELEMENT_ARRAY_BUFFER,cm.i),n:cm.i.length};
  G.prim=prims.map(m=>{const nv=m.p.length/3,v=new Float32Array(nv*6);for(let i=0;i<nv;i++){v.set(m.p.subarray(i*3,i*3+3),i*6);v.set(m.n.subarray(i*3,i*3+3),i*6+3);}
    return {vbo:glBufferOf(gl.ARRAY_BUFFER,v),ibo:glBufferOf(gl.ELEMENT_ARRAY_BUFFER,m.i),n:m.i.length};});
  const mkVAO=(isCap,mesh,stride)=>{const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vbo);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ibo);
    if(isCap){gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,16,12);}
    else{gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);}
    const ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ib);const nloc=isCap?5:6;
    for(let i=0;i<nloc;i++){gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,stride*4,i*16);gl.vertexAttribDivisor(2+i,1);}
    gl.bindVertexArray(null);return {vao,ib};};
  const mkLayer=(isCap,mesh,inst,dyn,kind)=>{const v=mkVAO(isCap,mesh,inst.stride);return {vao:v.vao,ib:v.ib,inst,mesh,isCap,dyn,kind,up:0};};
  G.layers=[];
  for(const [dyn,L,cull] of [[false,world.stat,null],[false,world.statS,'S'],[false,world.statN,'N'],[true,world.dyn,null]]){
    G.layers.push(Object.assign(mkLayer(true,G.cap,L.cap,dyn,-1),{cull}));for(let k=0;k<5;k++)G.layers.push(Object.assign(mkLayer(false,G.prim[k],L.prim[k],dyn,k),{cull}));}
  for(const l of G.layers)if(!l.dyn)uploadLayer(l);
  /* ground quad */
  G.ground=gl.createVertexArray();gl.bindVertexArray(G.ground);gl.bindBuffer(gl.ARRAY_BUFFER,glBufferOf(gl.ARRAY_BUFFER,new Float32Array([-500,0,-500,500,0,-500,500,0,500,-500,0,500])));
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,glBufferOf(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2,0,2,3])));gl.bindVertexArray(null);
  G.fsVAO=gl.createVertexArray();
  /* shadow map */
  G.SM=2048;G.shTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,G.shTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,G.SM,G.SM,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  G.shFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,G.shFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,G.shTex,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  G.smpCmp=gl.createSampler();gl.samplerParameteri(G.smpCmp,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.samplerParameteri(G.smpCmp,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.samplerParameteri(G.smpCmp,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.samplerParameteri(G.smpCmp,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(G.smpCmp,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.samplerParameteri(G.smpCmp,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  G.smpRaw=gl.createSampler();gl.samplerParameteri(G.smpRaw,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.samplerParameteri(G.smpRaw,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.samplerParameteri(G.smpRaw,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.samplerParameteri(G.smpRaw,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.samplerParameteri(G.smpRaw,gl.TEXTURE_COMPARE_MODE,gl.NONE);
  G.fx=2;G.fxAuto=true;G.ema=0.016;G.bad=0;
  G.rt={w:0,h:0};CGL=G;
}
function uploadLayer(l){const I=l.inst;gl.bindBuffer(gl.ARRAY_BUFFER,l.ib);
  gl.bufferData(gl.ARRAY_BUFFER,I.f.subarray(0,Math.max(1,I.n)*I.stride),l.dyn?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);l.up=I.n;}
function mkRT(w,h,internal,fmt,type,filter,depth){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,fmt,type,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  let rb=null;if(depth){rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);}
  return {t,f,rb,w,h};}
function freeRT(r){if(!r)return;gl.deleteTexture(r.t);gl.deleteFramebuffer(r.f);if(r.rb)gl.deleteRenderbuffer(r.rb);}
function mkMRT(w,h){
  const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  const mk=(internal,fmt,type)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,fmt,type,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;};
  const tex=[mk(gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT),mk(gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT),mk(gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT),mk(gl.RG32F,gl.RG,gl.FLOAT)];
  tex.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));
  const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
  const st=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(st!==gl.FRAMEBUFFER_COMPLETE)console.warn('G-buffer incomplete',st);
  return {f,dir:tex[0],alb:tex[1],nrm:tex[2],dst:tex[3],rb,w,h,tex};}
function freeMRT(m){if(!m)return;for(const t of m.tex)gl.deleteTexture(t);gl.deleteFramebuffer(m.f);gl.deleteRenderbuffer(m.rb);}
function allocCityTargets(rw,rh){
  const G=CGL;if(G.rt.w===rw&&G.rt.h===rh)return;const o=G.rt;
  freeMRT(o.g);for(const k of ['lit','hdr','ring','lens','pt','ssr'])freeRT(o[k]);(o.ao||[]).forEach(freeRT);(o.taa||[]).forEach(freeRT);G.taaOK=false;(o.bd||[]).forEach(freeRT);(o.bu||[]).forEach(freeRT);
  const ss=Math.min(1.3,Math.sqrt(2.6e6/(rw*rh)));const sw=Math.max(64,Math.round(rw*Math.max(ss,1))),sh=Math.max(64,Math.round(rh*Math.max(ss,1)));
  const hw=Math.max(32,sw>>1),hh=Math.max(32,sh>>1),HF=[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT];
  const rt={w:rw,h:rh,sw,sh,hw,hh};
  rt.g=mkMRT(sw,sh);
  rt.lit=mkRT(sw,sh,...HF,gl.LINEAR,false);gl.bindTexture(gl.TEXTURE_2D,rt.lit.t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  rt.hdr=mkRT(sw,sh,...HF,gl.LINEAR,false);rt.taa=[mkRT(sw,sh,...HF,gl.LINEAR,false),mkRT(sw,sh,...HF,gl.LINEAR,false)];rt.ring=mkRT(sw,sh,...HF,gl.LINEAR,false);
  rt.ao=[mkRT(hw,hh,...HF,gl.NEAREST,false),mkRT(hw,hh,...HF,gl.NEAREST,false)];rt.ssr=mkRT(hw,hh,...HF,gl.NEAREST,false);
  rt.bd=[];rt.bu=[];for(let i=0;i<5;i++){const w=Math.max(4,sw>>(i+1)),h=Math.max(4,sh>>(i+1));rt.bd.push(mkRT(w,h,...HF,gl.LINEAR,false));if(i<4)rt.bu.push(mkRT(w,h,...HF,gl.LINEAR,false));}
  rt.lens=mkRT(rw,rh,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.LINEAR,false);rt.pt=mkRT(rw,rh,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.NEAREST,false);
  G.rt=rt;
}
/* ------------------------------------------------ camera + lens maths */
const LENS={T0:Math.tan(0.2),TH1:0.55};
function lensTheta(r,k){return lerp(Math.atan(r*LENS.T0),r*LENS.TH1,k);}
function lensParams(asp,k){const rc=Math.hypot(asp,1);return {Ty:Math.max(LENS.T0,Math.tan(lensTheta(rc,k))/rc),rc};}
function getCamera(){
  const d=cam.dist,s=smooth(1200,9000,d);
  const pivot=cam.pov?cam.pov.slice():[0,lerp(ringInfo.cy,1100,s),lerp(0,-4000,s)];
  const el=cam.el;
  const ce=Math.cos(el);
  const pos=[pivot[0]+d*Math.sin(cam.az)*ce,pivot[1]+d*Math.sin(el),pivot[2]+d*Math.cos(cam.az)*ce];
  let f=vN(vS(pivot,pos));const r=vN([-f[2],0,f[0]]);const u=vX(r,f);
  return {pos,f,r,u,pivot,d};
}
/* lens projection of a world point (metres) -> CSS pixels in the stage, or null */
function lensProject(pM,C,k,asp,W,H){
  const camM=vM(C.pos,0.001),v=vS(pM,camM),x=vD(v,C.r),y=vD(v,C.u),z=vD(v,C.f);if(z<=0)return null;
  const th=Math.atan2(Math.hypot(x,y),z),l=Math.hypot(x,y)||1e-9;let lo=0,hi=Math.hypot(asp,1)*1.4;
  for(let i=0;i<40;i++){const m=(lo+hi)/2;if(lensTheta(m,k)<th)lo=m;else hi=m;}const r=(lo+hi)/2;
  const px=r*x/l,py=r*y/l;return [(px/asp*0.5+0.5)*W,(0.5-py*0.5)*H,r];}
/* ------------------------------------------------ the city frame */
let cityT0=performance.now();
function renderCity(dt,tC,ptTexObj){
  const G=CGL,rt=G.rt,C=getCamera();
  const asp=rw/rh,k=Math.min(smooth(500,5000,C.d),CUT.active?CUT.kmax:1),L=lensParams(asp,k);
  /* quality governor: drop screen-space effects if the device cannot hold the frame rate */
  if(G.fxAuto&&dt>0){G.ema+=(Math.min(dt,0.1)-G.ema)*0.06;if(G.ema>0.034){if(++G.bad>50&&G.fx>0){G.fx--;G.bad=0;G.ema=0.02;}}else G.bad=0;}
  if(window.__fx!=null){G.fx=window.__fx|0;G.fxAuto=false;}
  const fx=G.fx;G.fn=((G.fn|0)+1)%64;CTW=(performance.now()-cityT0)*0.001;
  /* temporal AA: sub-pixel Halton(2,3) jitter of the whole raster + every screen-space pass */
  const nowMs=performance.now();const useTAA=fx>=1&&window.__taa!==0;
  const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;};
  const hj=(G.fn%16)+1;const jx=useTAA?halton(hj,2)-0.5:0,jy=useTAA?halton(hj,3)-0.5:0;
  const histOK=useTAA&&G.taaOK&&G.prevCam&&G.prevCam.w===rt.sw&&G.prevCam.h===rt.sh&&nowMs-G.lastCity<250;
  G.lastCity=nowMs;
  stepCrowd(dt);drawCrowd(dt);for(const l of G.layers)if(l.dyn)uploadLayer(l);
  /* matrices (metres) */
  const eye=vM(C.pos,0.001),near=Math.max(0.0015,C.d*0.001*0.03),far=900;
  const V=m4view(eye,C.f,C.u,C.r),Pm0=m4persp(0,L.Ty,asp,near,far),Pm=m4mul(new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 2*jx/rt.sw,2*jy/rt.sh,0,1]),Pm0),VP=m4mul(Pm,V);
  /* sun shadow frustum follows the pivot, tighter when zoomed in */
  const sun=CITY.sun,HS=clamp(C.d*0.001*2.4,7,56);const cen=[C.pivot[0]*0.001,0.5,C.pivot[2]*0.001];
  let lf=vM(sun,-1),lr=vN(vX(lf,UP)),lu=vX(lr,lf);const texel=2*HS/G.SM;
  const cx=vD(cen,lr),cy=vD(cen,lu),cxs=Math.round(cx/texel)*texel,cys=Math.round(cy/texel)*texel;
  const c2=vA(vA(cen,vM(lr,cxs-cx)),vM(lu,cys-cy)),leye=vMad(c2,sun,130);
  const LVP=m4mul(m4ortho(HS,1,300),m4view(leye,lf,lu,lr));
  /* ---- shadow pass */
  gl.bindFramebuffer(gl.FRAMEBUFFER,G.shFbo);gl.viewport(0,0,G.SM,G.SM);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.colorMask(false,false,false,false);
  drawLayers(true,LVP);gl.colorMask(true,true,true,true);
  /* ---- G-buffer pass */
  const g=rt.g;gl.bindFramebuffer(gl.FRAMEBUFFER,g.f);gl.viewport(0,0,rt.sw,rt.sh);
  const all4=[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2,gl.COLOR_ATTACHMENT3];gl.drawBuffers(all4);
  gl.depthMask(true);gl.clearBufferfv(gl.COLOR,0,[0,0,0,1]);gl.clearBufferfv(gl.COLOR,1,[0,0,0,1]);gl.clearBufferfv(gl.COLOR,2,[0,0,0,0]);gl.clearBufferfv(gl.COLOR,3,[1e4,1,0,0]);gl.clearBufferfv(gl.DEPTH,0,[1]);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sdfTex);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,G.shTex);gl.bindSampler(2,G.smpCmp);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,G.shTex);gl.bindSampler(3,G.smpRaw);
  const taps=fx>=2?[24,12]:fx===1?[12,8]:[8,6];
  const sunCol=[1.45,1.20,0.90],skyCol=[0.46,0.55,0.70],gndCol=[0.40,0.33,0.28],fogCol=[0.93,0.86,0.79];
  const lightU=(u)=>{const a=(n,v)=>{if(u[n]!=null){if(v.length===3)gl.uniform3fv(u[n],v);else gl.uniform1f(u[n],v);}};
    a('uCam',eye);a('uSun',sun);a('uSunCol',sunCol);a('uSkyCol',skyCol);a('uGndCol',gndCol);a('uFogCol',fogCol);a('uFN',G.fn);
    a('uShScale',0.5/HS);a('uShRng',299);a("uSunTan",0.0105);a('uLr',lr);a('uLu',lu);if(u.uShTaps!=null)gl.uniform2i(u.uShTaps,taps[0],taps[1]);
    if(u.uLightVP)gl.uniformMatrix4fv(u.uLightVP,false,LVP);if(u.uShadow!=null)gl.uniform1i(u.uShadow,2);if(u.uShadowRaw!=null)gl.uniform1i(u.uShadowRaw,3);if(u.uSDF!=null)gl.uniform1i(u.uSDF,0);};
  /* sky -> attachment 0 only */
  gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.NONE,gl.NONE,gl.NONE]);
  let P=G.progs.sky;gl.useProgram(P.p);lightU(P.u);
  gl.uniform2f(P.u.uRes,rt.sw,rt.sh);gl.uniform2f(P.u.uJit,jx,jy);gl.uniform3fv(P.u.uRight,C.r);gl.uniform3fv(P.u.uUp,C.u);gl.uniform3fv(P.u.uFwd,C.f);gl.uniform1f(P.u.uTy,L.Ty);gl.uniform1f(P.u.uTime,(performance.now()-cityT0)*0.001);
  gl.bindVertexArray(G.fsVAO);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.drawBuffers(all4);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
  P=G.progs.ground;gl.useProgram(P.p);lightU(P.u);gl.uniformMatrix4fv(P.u.uVP,false,VP);setRingU(P.u);
  gl.bindVertexArray(G.ground);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0);
  drawLayers(false,VP,lightU,eye);
  gl.bindSampler(2,null);gl.bindSampler(3,null);
  gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(G.fsVAO);
  /* helpers for the full-screen passes */
  const bindT=(Q,name,unit,t)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);if(Q.u[name]!=null)gl.uniform1i(Q.u[name],unit);};
  const camU=(Q)=>{gl.uniform2f(Q.u.uRes,rt.sw,rt.sh);if(Q.u.uJit!=null)gl.uniform2f(Q.u.uJit,jx,jy);gl.uniform3fv(Q.u.uRight,C.r);gl.uniform3fv(Q.u.uUp,C.u);gl.uniform3fv(Q.u.uFwd,C.f);gl.uniform1f(Q.u.uTy,L.Ty);};
  const sunU=(Q)=>{const a=(n,v)=>{if(Q.u[n]!=null)gl.uniform3fv(Q.u[n],v);};if(Q.u.uFN!=null)gl.uniform1f(Q.u.uFN,G.fn);a('uCam',eye);a('uSun',sun);a('uSunCol',sunCol);a('uSkyCol',skyCol);a('uGndCol',gndCol);a('uFogCol',fogCol);};
  const target=(r,w,h)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,r.f);gl.viewport(0,0,w,h);};
  const tri=()=>gl.drawArrays(gl.TRIANGLES,0,3);
  /* ---- lit buffer (direct + unoccluded ambient) with a mip chain for rough reflections and wide gathers */
  target(rt.lit,rt.sw,rt.sh);P=G.progs.prelit;gl.useProgram(P.p);sunU(P);
  bindT(P,'uDir',0,g.dir);bindT(P,'uAlb',1,g.alb);bindT(P,'uNrm',2,g.nrm);bindT(P,'uDst',3,g.dst);tri();
  gl.bindTexture(gl.TEXTURE_2D,rt.lit.t);if(fx>=1)gl.generateMipmap(gl.TEXTURE_2D);
  /* ---- ambient occlusion + colour bounce */
  if(fx>=1){
    target(rt.ao[0],rt.hw,rt.hh);P=G.progs.ao;gl.useProgram(P.p);sunU(P);camU(P);
    bindT(P,'uNrm',1,g.nrm);bindT(P,'uDst',2,g.dst);bindT(P,'uLit',3,rt.lit.t);
    gl.uniform1f(P.u.uAOR,2.6);gl.uniform1f(P.u.uAOStr,1.35);gl.uniform1i(P.u.uDirs,fx>=2?5:3);gl.uniform1i(P.u.uSteps,fx>=2?8:5);tri();
    target(rt.ao[1],rt.hw,rt.hh);P=G.progs.blur;gl.useProgram(P.p);
    bindT(P,'uAO',0,rt.ao[0].t);bindT(P,'uNrm',1,g.nrm);bindT(P,'uDst',2,g.dst);tri();
  }
  /* ---- reflections */
  if(fx>=2){
    target(rt.ssr,rt.hw,rt.hh);P=G.progs.ssr;gl.useProgram(P.p);sunU(P);camU(P);
    bindT(P,'uNrm',1,g.nrm);bindT(P,'uDst',2,g.dst);bindT(P,'uLit',3,rt.lit.t);gl.uniform1i(P.u.uSteps,40);tri();
  }
  /* ---- deferred resolve -> HDR scene colour (alpha = view distance) */
  target(rt.hdr,rt.sw,rt.sh);P=G.progs.resolve;gl.useProgram(P.p);sunU(P);camU(P);
  bindT(P,'uDir',0,g.dir);bindT(P,'uAlb',1,g.alb);bindT(P,'uNrm',2,g.nrm);bindT(P,'uDst',3,g.dst);bindT(P,'uAO',4,rt.ao[1].t);bindT(P,'uSSR',5,rt.ssr.t);
  gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,G.shTex);gl.bindSampler(6,G.smpCmp);gl.uniform1i(P.u.uShadow,6);gl.uniformMatrix4fv(P.u.uLightVP,false,LVP);
  gl.uniform1i(P.u.uVolN,fx>=2?22:fx===1?10:0);gl.uniform1f(P.u.uShaft,window.__shaft==null?1.0:window.__shaft);
  gl.uniform2f(P.u.uHalf,rt.hw,rt.hh);gl.uniform1f(P.u.uAmbK,0.95);gl.uniform1f(P.u.uGIK,1.0);gl.uniform1f(P.u.uSpecK,1.0);
  gl.uniform1i(P.u.uDbg,window.__dbg|0);gl.uniform1f(P.u.uCS,fx>=1?1:0);gl.uniform1f(P.u.uAOon,fx>=1?1:0);gl.uniform1f(P.u.uSSRon,fx>=2?1:0);tri();gl.bindSampler(6,null);
  /* ---- temporal anti-aliasing */
  let sceneT=rt.hdr.t;
  if(useTAA){const pc=G.prevCam||{eye,r:C.r,u:C.u,f:C.f,ty:L.Ty},A=rt.taa[G.taaI|0],B=rt.taa[1-(G.taaI|0)];
    target(B,rt.sw,rt.sh);P=G.progs.taa;gl.useProgram(P.p);camU(P);gl.uniform2f(P.u.uJit,0,0);
    bindT(P,'uCur',0,rt.hdr.t);bindT(P,'uHist',1,A.t);gl.uniform3fv(P.u.uCam,eye);
    gl.uniform3fv(P.u.uPCam,pc.eye);gl.uniform3fv(P.u.uPRight,pc.r);gl.uniform3fv(P.u.uPUp,pc.u);gl.uniform3fv(P.u.uPFwd,pc.f);gl.uniform1f(P.u.uPTy,pc.ty);
    gl.uniform1f(P.u.uHistOn,histOK?1:0);gl.uniform1f(P.u.uBlend,window.__taaBlend==null?0.12:window.__taaBlend);tri();
    G.taaI=1-(G.taaI|0);G.taaOK=true;sceneT=B.t;
    G.prevCam={eye:eye.slice?eye.slice():Array.from(eye),r:C.r,u:C.u,f:C.f,ty:L.Ty,w:rt.sw,h:rt.sh};}
  else G.taaOK=false;
  /* ---- ring overlay at true scale */
  let src=sceneT;
  if(C.d<9000){const R=rt.ring;target(R,rt.sw,rt.sh);
    P=G.progs.ring;gl.useProgram(P.p);lightU(P.u);setRingU(P.u);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,sceneT);gl.uniform1i(P.u.uScene,1);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sdfTex);gl.uniform1i(P.u.uSDF,0);
    gl.uniform2f(P.u.uRes,rt.sw,rt.sh);gl.uniform2f(P.u.uJit,0,0);gl.uniform3fv(P.u.uRight,C.r);gl.uniform3fv(P.u.uUp,C.u);gl.uniform3fv(P.u.uFwd,C.f);gl.uniform1f(P.u.uTy,L.Ty);
    gl.uniform3fv(P.u.uCamMM,C.pos);const mt=METALS[st.metal];gl.uniform3fv(P.u.uF0,mt.f0);gl.uniform1f(P.u.uRough,FINISH[st.finish].r);
    gl.uniform1f(P.u.uBoundR,ringInfo.boundR||ringInfo.rout+0.4);gl.uniform1f(P.u.uBoundH,ringInfo.boundH);
    tri();src=R.t;}
  /* ---- bloom */
  let bloomT=rt.bd[0].t;const bloomI=fx>=1?0.085:0;
  if(fx>=1){
    target(rt.bd[0],rt.bd[0].w,rt.bd[0].h);P=G.progs.bdown;gl.useProgram(P.p);bindT(P,'uSrc',0,src);gl.uniform2f(P.u.uTexel,1/rt.sw,1/rt.sh);gl.uniform1f(P.u.uFirst,1);gl.uniform1f(P.u.uThr,1.0);gl.uniform1f(P.u.uKnee,0.55);tri();
    gl.uniform1f(P.u.uFirst,0);
    for(let i=1;i<5;i++){target(rt.bd[i],rt.bd[i].w,rt.bd[i].h);bindT(P,'uSrc',0,rt.bd[i-1].t);gl.uniform2f(P.u.uTexel,1/rt.bd[i-1].w,1/rt.bd[i-1].h);tri();}
    P=G.progs.bup;gl.useProgram(P.p);
    for(let i=3;i>=0;i--){target(rt.bu[i],rt.bu[i].w,rt.bu[i].h);bindT(P,'uLow',0,i===3?rt.bd[4].t:rt.bu[i+1].t);bindT(P,'uHigh',1,rt.bd[i].t);
      gl.uniform2f(P.u.uTexel,1/rt.bu[i].w,1/rt.bu[i].h);tri();}
    bloomT=rt.bu[0].t;
  }
  /* ---- lens + grade */
  gl.bindFramebuffer(gl.FRAMEBUFFER,rt.lens.f);gl.viewport(0,0,rw,rh);P=G.progs.lens;gl.useProgram(P.p);
  bindT(P,'uSrc',1,src);bindT(P,'uBloom',2,bloomT);gl.uniform1f(P.u.uBloomI,bloomI);
  gl.uniform2f(P.u.uRes,rw,rh);gl.uniform1f(P.u.uAspect,asp);gl.uniform1f(P.u.uK,k);gl.uniform1f(P.u.uT0,LENS.T0);gl.uniform1f(P.u.uTh1,LENS.TH1);gl.uniform1f(P.u.uTy,L.Ty);
  gl.uniform1f(P.u.uExp,st.exposure*0.95);gl.uniform1f(P.u.uTime,(performance.now()%1000)*0.01);gl.uniform3fv(P.u.uLook,window.__look||[1.28,1.3,1.12]);
  tri();
  return {C,k,asp};
}
function setRingU(u){const t=(n,v)=>{if(u[n]!=null)gl.uniform1f(u[n],v);};
  t('uRmid',ringInfo.rmid);t('uHalfT',ringInfo.halfT);t('uStripH',ringInfo.Hs);t('uRR',Math.min(0.34,st.thick*0.19));t('uStep',Math.min(0.4,st.thick*0.2));t('uBarT',barT());t('uGrvD',grvD());t('uCy',ringInfo.cy);t('uStanding',ringInfo.standing);if(u.uXP!=null)gl.uniform3fv(u.uXP,CUT.xp);if(u.uXR!=null)gl.uniformMatrix3fv(u.uXR,false,CUT.xr);}
let CTW=0;
function drawLayers(shadow,VP,lightU,eye){
  const G=CGL;
  for(const l of G.layers){if(!l.up)continue;
    if(!shadow&&eye&&((l.cull==='S'&&eye[2]>9.9)||(l.cull==='N'&&eye[2]<-17.9)))continue;
    const P=l.isCap?(shadow?G.progs.capSh:G.progs.cap):(shadow?G.progs.primSh:G.progs.prim);gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP,false,VP);if(P.u.uTW!=null)gl.uniform1f(P.u.uTW,CTW);if(shadow&&P.u.uFN!=null)gl.uniform1f(P.u.uFN,G.fn);if(!shadow&&lightU)lightU(P.u);if(!l.isCap)gl.uniform1i(P.u.uTaper,(l.kind===K_CYL||l.kind===K_PYR)?1:0);
    gl.bindVertexArray(l.vao);gl.drawElementsInstanced(gl.TRIANGLES,l.mesh.n,gl.UNSIGNED_SHORT,0,l.up);}
  gl.bindVertexArray(null);
}
