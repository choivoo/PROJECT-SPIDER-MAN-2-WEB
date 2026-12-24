// 누리결 — GLSL 셰이더 모음
import { LAYER_INFO, LAYER as L } from './defs.js';
const f = v => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.'; };
export const FRAME_FLOATS = 184;
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DArrayShadow;
#define PI 3.14159265
`;
export const COMMON = `
layout(std140) uniform Frame {
  mat4 uVP, uIVP, uPVP, uUVP; mat4 uSh[3];
  vec4 uCam;   // xyz(원점 기준), 시간
  vec4 uL;     // 주광 방향, 달빛 여부
  vec4 uLC;    // 주광 색, 젖음
  vec4 uSun;   // 태양 방향, 밤 정도
  vec4 uRes;   // 내부 해상도
  vec4 uP0;    // 프레임, near, far, 수중 여부
  vec4 uP1;    // 비, 구름량, 안개, 구름 혼합
  vec4 uSel;   // 선택 블록(월드 mod), 진행도
  vec4 uHit;   // 타격점, 선택 여부
  vec4 uTorch; // 손에 든 빛
  vec4 uWind;  // xy 방향*세기, 돌풍, 번개
  vec4 uRip;   // 물결 중심 xz(원점 기준), 크기
  vec4 uF0; vec4 uF1; // 원경 지도: 중심 xz(원점 기준), 크기, 간격
  vec4 uCas;   // 캐스케이드 반경, 텍셀
  vec4 uOrg;   // 원점의 월드 좌표 mod 4096
  vec4 uMask;  // 청크 마스크 원점, 크기
};
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float dith(vec2 p){ return ign(p+5.588238*mod(uP0.x,64.)); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
vec2 octE(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 e=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); return e*.5+.5; }
vec3 octD(vec2 e){ e=e*2.-1.; vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); float t=max(-n.z,0.); n.xy+=vec2(n.x>=0.?-t:t,n.y>=0.?-t:t); return normalize(n); }
float sat(float x){ return clamp(x,0.,1.); } vec3 sat(vec3 x){ return clamp(x,0.,1.); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
export const FSQ = HEAD + `out vec2 vUV; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vUV=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const LI = `const vec4 LI[24]=vec4[24](${LAYER_INFO.map(a => `vec4(${a.map(f).join(',')})`).join(',')});`;
const GOUT = `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void gbuf(vec3 alb,float rough,vec3 n,float trans,float cls,vec4 li){ o0=vec4(sqrt(sat(alb)),rough); o1=vec4(octE(n),trans,cls/3.); o2=li; }`;

// ============================================================= 지형
const TVS_IN = `layout(location=0) in uvec4 a0; layout(location=1) in uvec4 a1; layout(location=2) in vec4 a2; layout(location=3) in uvec4 a3; uniform mat4 uM;`;
export const terrainVS = HEAD + COMMON + TVS_IN + `
out vec3 vP; out vec4 vLi; out float vW; flat out uvec4 vA; flat out uvec4 vB; flat out uvec4 vC;
void main(){ vec3 p=(uM*vec4(vec3(a0.xyz),1.)).xyz; vP=p; vLi=a2; vW=float(a1.z)/255.; vA=uvec4(a0.w&7u,(a0.w>>5)&1u,(a0.w>>6)&3u,a1.w); vB=a1; vC=a3; gl_Position=uVP*vec4(p,1.); }`;
export const matLib = LI + `
uniform sampler2DArray uA, uN; // 알베도, (nx, ny, 높이)
vec3 lin(vec3 c){ return c*c*(c*.305306011+.682171111)+c*.012522878; }
struct Mat { vec3 alb; vec3 n; float h; float rough; };
Mat smp(vec2 uv,float l,vec2 dx,vec2 dy){ vec4 inf=LI[int(l+.5)]; float k=1./inf.x; Mat m; vec3 t=textureGrad(uA,vec3(uv*k,l),dx*k,dy*k).rgb; vec3 b=textureGrad(uN,vec3(uv*k,l),dx*k,dy*k).rgb;
  m.alb=lin(t); m.n=vec3(b.xy*2.-1.,0.); m.n.z=sqrt(max(.05,1.-dot(m.n.xy,m.n.xy))); m.h=b.z; m.rough=clamp(inf.z+(.5-lum(t))*.22,.08,1.); return m; }
`;
export const terrainFS = HEAD + COMMON + matLib + GOUT + `
in vec3 vP; in vec4 vLi; in float vW; flat in uvec4 vA; flat in uvec4 vB; flat in uvec4 vC; uniform sampler2D uNoise;
const vec3 FN[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));
const vec3 FU[6]=vec3[6](vec3(0,0,-1),vec3(0,0,1),vec3(1,0,0),vec3(1,0,0),vec3(1,0,0),vec3(-1,0,0));
const vec3 FV[6]=vec3[6](vec3(0,1,0),vec3(0,1,0),vec3(0,0,-1),vec3(0,0,1),vec3(0,1,0),vec3(0,1,0));
void main(){
  int fc=int(vA.x); vec3 N=FN[fc],U=FU[fc],V=FV[fc],W=vP+uOrg.xyz; vec2 uv=vec2(dot(W,U),dot(W,V)),uv0=uv; vec2 dx=dFdx(uv),dy=dFdy(uv);
  float la=float(vB.x),lb=float(vB.y),dist=distance(vP,uCam.xyz); vec3 vd=normalize(uCam.xyz-vP); vec4 inf=LI[int(vB.x)];
#ifdef POM
  if(dist<18.&&inf.y>.01){ vec3 t=vec3(dot(vd,U),dot(vd,V),dot(vd,N)); float dep=inf.y*smoothstep(18.,9.,dist)*smoothstep(.06,.42,t.z); const int NS=POM; vec2 st=-t.xy/max(t.z,.30)*dep/float(NS); float ls=1./float(NS),z=1.-ls*dith(gl_FragCoord.xy)*.0,h=0.,ph=1.,pz=1.; vec2 p=uv;
    for(int i=0;i<NS;i++){ h=textureGrad(uN,vec3(p/inf.x,la),dx/inf.x,dy/inf.x).z; if(h>=z) break; ph=h; pz=z; p+=st; z-=ls; }
    float a=(h-z),b=(pz-ph),k=a/max(a+b,1e-4); uv=mix(p,p-st,sat(k)); vec2 lim=floor(uv0+1e-4); 
    if((vA.w&1u)!=0u) uv.y=max(uv.y,lim.y); if((vA.w&2u)!=0u) uv.x=min(uv.x,lim.x+1.); if((vA.w&4u)!=0u) uv.y=min(uv.y,lim.y+1.); if((vA.w&8u)!=0u) uv.x=max(uv.x,lim.x); }
#endif
  Mat m=smp(uv,la,dx,dy); bool natural=la<11.5;
  if(natural){ vec3 mac=textureLod(uA,vec3(uv*.083+.37,la),2.5).rgb,mean=textureLod(uA,vec3(.5,.5,la),9.).rgb; m.alb*=mix(vec3(1.),lin(mac)/max(lin(mean),.004),.45); }
  if(lb!=la&&vW>.003){ Mat q=smp(uv,lb,dx,dy); float wa=1.-vW+m.h*.7,wb=vW+q.h*.7,mx=max(wa,wb)-.16; wa=max(wa-mx,0.); wb=max(wb-mx,0.); float k=wb/(wa+wb); m.alb=mix(m.alb,q.alb,k); m.n=normalize(mix(m.n,q.n,k)); m.h=mix(m.h,q.h,k); m.rough=mix(m.rough,q.rough,k); }
  vec2 fp=fract(uv0);
  if(vC.x>0u){ float gl=(vC.x&1u)==0u?2.:0.,full=vC.x>2u?.66:0.; float nz=texture(uNoise,vec2(uv0.x*.31,W.y*.02+dot(W,N)*.13)).r+.35*texture(uNoise,uv0*vec2(1.7,.35)).b; float t=smoothstep(.84,.94,fp.y+nz*.62-.20+m.h*.06+full); if(t>.001){ Mat q=smp(uv0*vec2(1.,.55),gl,dx,dy); m.alb=mix(m.alb,q.alb*.85,t); m.n=normalize(mix(m.n,q.n,t)); m.rough=mix(m.rough,q.rough,t); } m.alb*=mix(1.,.62+.38*smoothstep(.95,.35,fp.y),1.-t); }
  vec3 alb=m.alb; if(vA.z==1u) alb=mix(alb,vec3(lum(alb))*vec3(1.05,1.,.95),.7)*1.25;
  // 모서리 둥글림
  float rb=(natural?.085:.026)*(.55+.9*m.h); vec2 bn=vec2(0.); float ew=0.;
  if((vA.w&1u)!=0u){ float k=sat(1.-fp.y/rb); bn.y-=k*k; ew=max(ew,k); } if((vA.w&2u)!=0u){ float k=sat(1.-(1.-fp.x)/rb); bn.x+=k*k; ew=max(ew,k); }
  if((vA.w&4u)!=0u){ float k=sat(1.-(1.-fp.y)/rb); bn.y+=k*k; ew=max(ew,k); } if((vA.w&8u)!=0u){ float k=sat(1.-fp.x/rb); bn.x-=k*k; ew=max(ew,k); }
  float nf=mix(1.,.45,smoothstep(20.,120.,dist)); vec3 n=normalize(N*m.n.z+(U*m.n.x+V*m.n.y)*nf); n=normalize(n+(U*bn.x+V*bn.y)*.95); alb*=1.+ew*(natural?.12:.22);
  float sub=float(vA.y),ao=vLi.w*mix(.72,1.,smoothstep(.0,.55,m.h));
  // 고도 적설
  if(la!=${f(L.snow)}){ float sn=smoothstep(102.,122.,W.y+texture(uNoise,W.xz*.013).r*26.-13.)*smoothstep(.35,.8,n.y)*smoothstep(.5,.9,vLi.x); if(sn>.01){ alb=mix(alb,vec3(.80,.85,.92),sn); m.rough=mix(m.rough,.7,sn); } }
  // 젖음: 물가 + 비
  float shore=smoothstep(49.55,48.9,W.y+m.h*.25+texture(uNoise,W.xz*.09).r*.35-.15)*(1.-sub)*step(46.,W.y), wet=max(shore*.85,uLC.w*smoothstep(.55,.95,vLi.x)*(.35+.65*step(.5,N.y))); wet=max(wet,sub*.6);
  if(wet>.01){ float pud=0.; if(fc==2&&uLC.w>.3&&sub<.5){ pud=smoothstep(.52,.66,texture(uNoise,W.xz*.043).r+(.5-m.h)*.22)*uLC.w*smoothstep(.8,.97,vLi.x); vec2 rp=vec2(0.); vec2 c=W.xz*3.; vec2 ic=floor(c); vec2 hh=h22(ic); float t=fract(uCam.w*1.6+hh.x*7.); vec2 dd=fract(c)-.3-.4*hh; float r=length(dd); rp=dd/max(r,.01)*sin((r-t*.6)*38.)*smoothstep(.13,.0,abs(r-t*.6))*(1.-t); n=normalize(mix(n,vec3(0,1,0)+vec3(rp.x,0,rp.y)*.35*uP1.x,pud)); }
    alb*=mix(1.,.52,wet); m.rough=mix(m.rough,mix(.30,.04,pud),wet); }
  // 균열(채굴 진행)과 선택
  float cls=0.,tr=sub*.5; if(uHit.w>.5){ vec3 b=floor(W-N*.02)-uSel.xyz; if(dot(b,b)<.01){ vec2 e=min(fp,1.-fp); float el=smoothstep(.016,.006,min(e.x,e.y)); alb=mix(alb,vec3(.95,.93,.85),el*.5);
      if(uSel.w>.001){ vec3 q=W*4.2,ip=floor(q),fq=fract(q); float d1=9.,d2=9.; for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int k=-1;k<2;k++){ vec3 o=vec3(i,j,k); vec3 r=o+h33(ip+o+uSel.xyz*7.)-fq; float d=dot(r,r); if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d; }
        float reach=smoothstep(.0,.35,uSel.w*1.75-distance(W,uHit.xyz)),cw=(.02+.09*uSel.w)*reach,ck=smoothstep(cw,cw*.25,sqrt(d2)-sqrt(d1))*step(.001,cw); alb*=1.-.88*ck; ao*=1.-.7*ck; n=normalize(n+(h33(ip)-.5)*.35*reach*uSel.w); } } }
  if(vC.y==255u){ float g=smoothstep(.25,.62,lum(m.alb)); cls=2.; tr=.62*g+.02; } else if(vC.y==128u){ float g=smoothstep(.02,.16,m.alb.b-m.alb.r); if(g>.05){ cls=2.; tr=.34*g; m.rough=.12; } }
  gbuf(alb,m.rough,n,tr,cls,vec4(vLi.xy,ao,vLi.z)); }`;
export const terrainShVS = HEAD + COMMON + TVS_IN + `uniform mat4 uLVP; void main(){ gl_Position=uLVP*(uM*vec4(vec3(a0.xyz),1.)); }`;
export const nullFS = HEAD + `void main(){}`;

// ============================================================= 줄기/바위 · 잎/풀 (20B 정점)
const GV = `layout(location=0) in vec3 aP; layout(location=1) in uint aLay; layout(location=2) in vec4 aN; layout(location=3) in vec2 aUV; layout(location=4) in vec4 aL; uniform mat4 uM;`;
const WIND = `vec3 wind(vec3 w,vec3 p,float k){ if(k<=0.) return p; float t=uCam.w; vec2 d=uWind.xy; float g=.55+.45*sin(dot(w.xz,vec2(.11,.07))-t*1.1)+.35*sin(dot(w.xz,vec2(-.05,.19))-t*.63); float s=length(d); vec2 b=d*g*.12; vec3 q=vec3(sin(t*2.6+w.x*1.7+w.y*.9),sin(t*3.1+w.z*1.9+w.x*.6),sin(t*2.3+w.y*1.3+w.z*1.1)); p.xz+=b*k; p+=q*k*.035*(.4+s); return p; }`;
export const woodVS = HEAD + COMMON + GV + `out vec3 vP,vN; out vec2 vUV; out vec4 vLi; flat out uint vL;
void main(){ vec3 p=(uM*vec4(aP*163.835,1.)).xyz; vP=p; vN=mat3(uM)*aN.xyz; vUV=aUV*15.99976; vLi=aL; vL=aLay; gl_Position=uVP*vec4(p,1.); }`;
export const woodFS = HEAD + COMMON + matLib + GOUT + `in vec3 vP,vN; in vec2 vUV; in vec4 vLi; flat in uint vL; uniform sampler2D uNoise;
void main(){ float l=float(vL); vec4 inf=LI[int(vL)]; vec2 uv=vUV*inf.x; vec3 N=normalize(vN),W=vP+uOrg.xyz; vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(uv),d2=dFdy(uv); vec3 p2=cross(dp2,N),p1=cross(N,dp1); vec3 T=p2*d1.x+p1*d2.x,Bt=p2*d1.y+p1*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(Bt,Bt)),1e-12)); T*=iv; Bt*=iv;
#ifdef POM
  float dist=distance(vP,uCam.xyz); if(dist<12.&&inf.y>.01){ vec3 vd=normalize(uCam.xyz-vP); vec3 t=vec3(dot(vd,T),dot(vd,Bt),max(dot(vd,N),.3)); vec2 st=-t.xy/t.z*inf.y/8.; float z=1.,h=0.; vec2 p=uv; for(int i=0;i<8;i++){ h=textureGrad(uN,vec3(p/inf.x,l),d1/inf.x,d2/inf.x).z; if(h>=z) break; p+=st; z-=.125; } uv=p-st*sat((h-z)*4.); }
#endif
  Mat m=smp(uv,l,d1,d2); vec3 n=normalize(T*m.n.x+Bt*m.n.y+N*m.n.z); vec3 alb=m.alb; if(vLi.w*255.>.5&&vLi.w*255.<1.5) alb=mix(alb,vec3(lum(alb))*vec3(1.05,1.,.95),.7)*1.25;
  if(l==${f(L.bark_pine)}){ float g=smoothstep(4.,-3.,mod(vUV.y*1.2,64.)-54.); alb=mix(alb,vec3(lum(alb))*vec3(1.05,.98,.9)*1.1,g*.0); }
  float ms=smoothstep(.55,.75,texture(uNoise,W.xz*.21+W.y*.05).r)*smoothstep(.15,.75,-n.z*.8+.25)*smoothstep(.9,.2,fract(vUV.y)*.0+smoothstep(0.,3.,vUV.y-floor(vUV.y))); alb=mix(alb,vec3(.10,.14,.035)*(0.6+m.h),ms*.35);
  float wet=uLC.w*.7*smoothstep(.4,.9,vLi.x); alb*=mix(1.,.55,wet); float sn=smoothstep(104.,122.,W.y)*smoothstep(.3,.8,n.y); alb=mix(alb,vec3(.8,.85,.92),sn);
  gbuf(alb,mix(m.rough,.4,wet),n,0.,0.,vec4(vLi.xy,vLi.z*mix(.6,1.,m.h),0.)); }`;
export const woodShVS = HEAD + COMMON + GV + `uniform mat4 uLVP; void main(){ gl_Position=uLVP*(uM*vec4(aP*163.835,1.)); }`;
export const folVS = HEAD + COMMON + GV + WIND + `uniform float uHand; uniform mat4 uPr,uIV; out vec3 vP,vN; out vec2 vUV; out vec4 vLi; flat out float vL;
void main(){ vec3 p=(uM*vec4(aP*163.835,1.)).xyz; if(uHand>.5){ vP=uCam.xyz; vN=mat3(uIV)*mat3(uM)*aN.xyz; vUV=aUV*15.99976; vLi=vec4(uTorch.a*0.+aL.xyz,aL.w); vL=float(aLay); gl_Position=uPr*vec4(p,1.); gl_Position.z=(gl_Position.z/gl_Position.w*.01-.985)*gl_Position.w; return; } p=wind(p+uOrg.xyz,p,aN.w); if(aLay>=4u&&aLay<9u){ vec2 d=p.xz-uCam.xz; float r=length(d),h=1.-aUV.y*15.99976; p.xz+=d/max(r,.1)*smoothstep(1.1,.2,r)*h*.5*step(abs(p.y-uCam.y+1.),2.); }
  vP=p; vN=mat3(uM)*aN.xyz; vUV=aUV*15.99976; vLi=aL; vL=float(aLay); gl_Position=uVP*vec4(p,1.); }`;
export const folFS = HEAD + COMMON + GOUT + `in vec3 vP,vN; in vec2 vUV; in vec4 vLi; flat in float vL; uniform sampler2DArray uFol;
uniform float uHand; uniform vec4 uLi; void main(){ vec4 t=texture(uFol,vec3(vUV,vL)); vec2 dx=dFdx(vUV)*512.; float lod=max(0.,.5*log2(dot(dx,dx)+1e-6)); float a=t.a*(1.+min(lod,4.)*.20); if(a<.36+.24*dith(gl_FragCoord.xy)) discard;
  vec3 c=pow(t.rgb,vec3(2.5))*1.12; c=mix(vec3(lum(c)),c,.88); if(vL>4.5&&vL<5.5) c*=.66; else if(vL>3.5&&vL<4.5) c*=mix(vec3(.62,.66,.62),vec3(.16,.17,.12),smoothstep(.45,1.,vUV.y)); if(vL>2.5&&vL<3.5){ float q=sat(.5+.45*sin((vP.x+uOrg.x)*.13+sin((vP.z+uOrg.z)*.11)*2.)+.35*(vLi.w-.5)); c*=mix(vec3(.86,3.0,1.6),vec3(.74,1.15,1.3),q); } c*=mix(vec3(.80,.88,.80),vec3(1.22,1.12,.92),vLi.w); vec3 n=normalize(vN),W=vP+uOrg.xyz; float sn=smoothstep(100.,118.,W.y+vLi.w*8.)*smoothstep(.2,.8,n.y); c=mix(c,vec3(.78,.83,.9),sn*.8);
  float w=uLC.w*.6*vLi.x; gbuf(c*mix(1.,.8,w),mix(.62,.32,w),n,vL>5.5?.45:vL>3.5&&vL<4.5?.18:.30,uHand>.5?3.:1.,uHand>.5?vec4(uLi.xy,vLi.z,uLi.z):vec4(vLi.xyz,0.)); }`;
export const folShVS = HEAD + COMMON + GV + WIND + `uniform mat4 uLVP; out vec2 vUV; flat out float vL; void main(){ vec3 p=(uM*vec4(aP*163.835,1.)).xyz; p=wind(p+uOrg.xyz,p,aN.w); vUV=aUV*15.99976; vL=float(aLay); gl_Position=uLVP*vec4(p,1.); }`;
export const folShFS = HEAD + `in vec2 vUV; flat in float vL; uniform sampler2DArray uFol; void main(){ if(texture(uFol,vec3(vUV,vL)).a<.42) discard; }`;

// ============================================================= 잔디
export const grassVS = HEAD + COMMON + `layout(location=0) in vec3 aB; layout(location=1) in uvec4 aI; layout(location=2) in vec4 aJ; uniform vec3 uOff; uniform vec4 uG; // 풀잎수, 반경, 시작, 폭
uniform sampler2D uNoise; out vec3 vN,vC; out vec4 vLi; 
void main(){ float id=aB.x,s=aB.y,t=aB.z,rnd=aJ.z*255.; vec2 cell=vec2(aI.xz); vec2 h=h22(vec2(id*7.13+rnd,id*3.7+rnd*1.7)+cell*3.1),h2=h22(h*91.7+id); vec3 r=uOff+vec3(aI.xyz); r.xz+=h; vec3 w=r+uOrg.xyz;
  float d=distance(r,uCam.xyz),fade=smoothstep(uG.y,uG.y*.72,d)*(uG.z<.5?1.:smoothstep(uG.z*.88,uG.z,d+h2.x*uG.z*.10)); vec4 nz=textureLod(uNoise,w.xz*.021,0.); float dry=aI.w==1u?.8:smoothstep(.60,.90,nz.a),pt=.5+.95*nz.r;
  float L=(.10+.24*h2.x*h2.x+.10*h2.y)*pt*fade*(aI.w==1u?.8:1.); if(L<.02){ gl_Position=vec4(2,2,2,1); return; }
  float a=h2.y*6.283+nz.g*3.,lean=.25+.75*h.x; vec2 dir=vec2(cos(a),sin(a)); vec2 sd=vec2(-dir.y,dir.x); float tt=uCam.w; float gst=.5+.5*sin(dot(w.xz,uWind.xy)*.42-tt*1.9)+.30*sin(dot(w.xz,vec2(.31,-.23))-tt*1.3); vec2 wb=uWind.xy*gst*.55+vec2(sin(tt*4.+w.x*3.+id),cos(tt*3.6+w.z*3.+id*1.3))*.05;
  vec2 pd=r.xz-uCam.xz; float pr=length(pd); vec2 push=pd/max(pr,.05)*smoothstep(.85,.15,pr)*1.6*step(abs(r.y-uCam.y+1.62),1.);
  vec2 bend=(dir*lean*.55+wb+push)*L*t*t; float dn=1.-.42*min(1.,dot(bend,bend)/(L*L+1e-4)); vec3 p=r+vec3(bend.x,L*t*dn-.015,bend.y); float wd=uG.w*(.7+.6*h.y)*(1.-t*t*.92)*(1.+d*.035); p.xz+=sd*s*wd;
  vec3 bn=normalize(vec3(dir.x+sd.x*s*.6,.35,dir.y+sd.y*s*.6)); vec3 V=normalize(uCam.xyz-p); if(dot(bn.xz,V.xz)<0.) bn.xz=-bn.xz; vN=normalize(mix(bn,vec3(0,1,0),.62));
  vec3 root=vec3(.020,.034,.008),tip=mix(vec3(.105,.165,.026),vec3(.155,.19,.036),h.y); tip=mix(tip,vec3(.34,.26,.105),dry*step(.5,h2.x+dry*.3)*.75); tip*=.75+.5*nz.r; vC=mix(root,tip,t*.95+.05); vLi=vec4(aJ.xy,.32+.68*t,0.); gl_Position=uVP*vec4(p,1.); }`;
export const grassFS = HEAD + COMMON + GOUT + `in vec3 vN,vC; in vec4 vLi; void main(){ gbuf(vC,mix(.55,.3,uLC.w),normalize(vN),.42,1.,vLi); }`;

// ============================================================= 모델 · 블록 아이템
export const modelVS = HEAD + COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in uvec2 aM; uniform mat4 uM; uniform float uS; uniform vec4 uAn; uniform mat4 uPr; uniform float uHand;
out vec3 vP,vN,vO,vON; out vec4 vC; flat out uint vL; 
void rz(inout vec3 p,inout vec3 n,vec2 c,float a){ float s=sin(a),k=cos(a); p.xy=c+mat2(k,s,-s,k)*(p.xy-c); n.xy=mat2(k,s,-s,k)*n.xy; }
void main(){ vec3 p=aP*32767.*uS,n=aN; vO=p; vON=n; uint pt=aM.y; // uAn: 걸음 위상, 보폭, 고개, 날갯짓
  if(pt>=1u&&pt<=4u){ bool hd=pt>2u; float ph=uAn.x+(pt==1u||pt==4u?0.:PI); vec2 hip=hd?vec2(-.36,.74):vec2(.27,.72),kn=hip+(hd?vec2(-.05,-.32):vec2(.01,-.30)); float a=sin(ph)*.52*uAn.y,k=max(0.,cos(ph))*.95*uAn.y; if(p.y<kn.y+.05) rz(p,n,kn,(hd?1.:-1.)*k*smoothstep(kn.y+.05,kn.y-.05,p.y)); rz(p,n,hip,a*smoothstep(.80,.60,p.y)); }
  else if(pt==5u){ rz(p,n,vec2(.36,.86),-uAn.z*smoothstep(.86,1.02,p.y)); if(p.x>.5) rz(p,n,vec2(.52,1.10),uAn.z*.55); }
  else if(pt==6u){ float k=smoothstep(.16,-.30,p.x); p.z+=sin(uAn.x-p.x*13.)*.055*k*uAn.y; n.x+=cos(uAn.x-p.x*13.)*.6*k*uAn.y*sign(n.z)*.5; }
  else if(pt==7u||pt==8u){ float sd=pt==7u?-1.:1.,q=abs(p.z)-.05,a=uAn.w*(.55+.45*smoothstep(0.,1.,q))-smoothstep(.45,1.,q)*.25*cos(uAn.x); float s=sin(a),c=cos(a); p.yz=vec2(p.y,sd*.05)+vec2(q*s-0.,sd*q*c); n.yz=vec2(n.y*c-sd*n.z*s*.0,n.z); }
  vec4 w=uM*vec4(p,1.); vP=w.xyz; vN=mat3(uM)*n; vC=aC; vL=aM.x; if(uHand>.5){ gl_Position=uPr*w; gl_Position.z=(gl_Position.z/gl_Position.w*.01-.985)*gl_Position.w; } else gl_Position=uVP*w; }`;
export const modelFS = HEAD + COMMON + matLib + GOUT + `in vec3 vP,vN,vO,vON; in vec4 vC; flat in uint vL; uniform vec4 uLi; uniform mat4 uIV; uniform float uHand;
void main(){ vec3 N=normalize(vN),alb; float r=.75; if(vL<200u){ float l=float(vL); vec3 w=pow(abs(normalize(vON)),vec3(5.)); w/=w.x+w.y+w.z; vec3 q=vO; vec2 sc=vec2(1.); if(l==${f(L.planks)}) q=q.zxy*vec3(3.,3.,3.);
    vec2 ux=q.zy,uy=q.xz,uz=q.xy; if(l==${f(L.planks)}){ ux=vO.yz*vec2(1.6,.35);uy=vO.xz;uz=vO.yx*vec2(1.6,.35); }
    vec2 ax=dFdx(ux),bx=dFdy(ux),ay=dFdx(uy),by=dFdy(uy),az=dFdx(uz),bz=dFdy(uz);
    Mat a=smp(ux,l,ax,bx),b=smp(uy,l,ay,by),c=smp(uz,l,az,bz); alb=a.alb*w.x+b.alb*w.y+c.alb*w.z; r=a.rough*w.x+b.rough*w.y+c.rough*w.z; vec3 dn=vec3(0.,a.n.y,a.n.x)*w.x+vec3(b.n.x,0.,b.n.y)*w.y+vec3(c.n.x,c.n.y,0.)*w.z; vec3 on=normalize(vON); dn-=on*dot(dn,on);
    N=normalize(N+mat3(dFdx(vP),dFdy(vP),N)*vec3(0.)+dn*.55*(uHand>.5?1.:1.)); vec3 t=vC.rgb*2.; alb*=t*t; if(l==${f(L.leather)}) alb=mix(vec3(lum(alb)),alb,.55)*vec3(.80,.78,.76); } else { alb=vC.rgb*vC.rgb; float nz=h12(floor(vO.xy*340.)+floor(vO.z*340.)*17.); alb*=.82+.36*nz; r=.72; }
  if(uHand>.5) N=normalize(mat3(uIV)*N); gbuf(alb*mix(.75,1.,vC.a),r,N,vL>200u?.12:0.,uHand>.5?3.:0.,vec4(uLi.xy,vC.a,uLi.z)); }`;
export const modelShVS = HEAD + COMMON + `layout(location=0) in vec3 aP; uniform mat4 uM,uLVP; uniform float uS; void main(){ gl_Position=uLVP*(uM*vec4(aP*32767.*uS,1.)); }`;
export const itemVS = HEAD + COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 i0; layout(location=3) in vec4 i1; layout(location=4) in vec4 i2; layout(location=5) in vec4 i3; layout(location=6) in vec4 i4; uniform mat4 uPr,uLVP; uniform float uMode;
out vec3 vP,vN,vO,vON; flat out vec4 vLy; flat out vec4 vLi; void main(){ mat4 M=transpose(mat4(i0,i1,i2,vec4(0,0,0,1))); vec4 w=M*vec4(aP,1.); vO=aP; vON=aN; vP=w.xyz; vN=mat3(M)*aN; vLy=i3; vLi=i4; if(uMode>1.5) gl_Position=uLVP*w; else if(uMode>.5){ gl_Position=uPr*w; gl_Position.z=(gl_Position.z/gl_Position.w*.01-.985)*gl_Position.w; } else gl_Position=uVP*w; }`;
export const itemFS = HEAD + COMMON + matLib + GOUT + `in vec3 vP,vN,vO,vON; flat in vec4 vLy,vLi; uniform mat4 uIV; uniform float uMode; uniform sampler2D uNoise;
void main(){ vec3 a=abs(vO),on=normalize(vON),s=sign(vO); vec3 U,V; vec2 uv; float l; vec3 p=vO+.5; if(a.y>=a.x&&a.y>=a.z){ l=s.y>0.?vLy.x:vLy.z; U=vec3(1,0,0); V=vec3(0,0,-s.y); uv=vec2(p.x,-s.y*p.z); } else if(a.x>=a.z){ l=vLy.y; U=vec3(0,0,-s.x); V=vec3(0,1,0); uv=vec2(-s.x*p.z,p.y); } else { l=vLy.y; U=vec3(s.z,0,0); V=vec3(0,1,0); uv=vec2(s.z*p.x,p.y); }
  float ch=vLi.w; vec2 u2=ch>0.?uv*.22+h22(vec2(ch*37.,ch*91.))*2.:uv; vec2 dx=dFdx(u2),dy=dFdy(u2); Mat m=smp(u2,l,dx,dy); bool g=vLy.w>.5&&vLy.w<2.5; if(g&&l==vLy.y&&ch<=0.){ float t=smoothstep(.80,.92,p.y+texture(uNoise,vec2(uv.x*.4,.3)).r*.16-.04+m.h*.04); Mat q=smp(u2,vLy.x,dx,dy); m.alb=mix(m.alb,q.alb,t); m.n=normalize(mix(m.n,q.n,t)); }
  vec3 N=normalize(vN); mat3 R=mat3(normalize(cross(vec3(.13,.97,.21),N)),vec3(0.),N); vec3 dpx=dFdx(vP),dpy=dFdy(vP); vec2 d1=dFdx(uv),d2=dFdy(uv); vec3 p2=cross(dpy,N),p1=cross(N,dpx),T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); N=normalize(T*iv*m.n.x+B*iv*m.n.y+N*m.n.z);
  vec3 alb=m.alb; if(vLy.w>2.5&&vLy.w<3.5) alb=mix(alb,vec3(lum(alb)),.7)*1.25; float cls=uMode>.5?3.:0.,tr=0.; if(vLy.w>3.5){ float e=vLy.w<4.5?smoothstep(.25,.62,lum(m.alb))*.62:smoothstep(.02,.16,m.alb.b-m.alb.r)*.34; if(e>.02){ cls=2.; tr=e; } }
  if(uMode>.5) N=normalize(mat3(uIV)*N); gbuf(alb,m.rough,N,tr,cls,vec4(vLi.xy,1.*mix(.7,1.,m.h),vLi.z)); }`;

// ============================================================= 원경 지형
export const farVS = HEAD + COMMON + `layout(location=0) in vec2 aP; uniform sampler2D uH; uniform sampler2D uC; uniform vec4 uF; out vec3 vP,vG; out vec2 vT; out float vTr;
void main(){ vec2 x=uF.xy+(aP-.5)*uF.z; vT=aP+.5/ float(textureSize(uH,0).x); float h=textureLod(uH,vT,0.).r,t=textureLod(uC,vT,0.).a; vTr=t; { float e=1./float(textureSize(uH,0).x),m=uF.z*e; vG=vec3(textureLod(uH,vT-vec2(e,0.),0.).r-textureLod(uH,vT+vec2(e,0.),0.).r,2.*m,textureLod(uH,vT-vec2(0.,e),0.).r-textureLod(uH,vT+vec2(0.,e),0.).r); } h+=t*(3.5+3.*h12(floor(aP*1024.)))-.35-uF.w; vec3 p=vec3(x.x,h-uOrg.y,x.y); vP=p; gl_Position=uVP*vec4(p,1.); }`;
export const farFS = HEAD + COMMON + GOUT + `in vec3 vP,vG; in vec2 vT; in float vTr; uniform sampler2D uC,uNoise,uMk; uniform vec4 uHole; 
void main(){ vec2 m=(vP.xz-uMask.xy)/uMask.z; if(all(greaterThan(m,vec2(0.)))&&all(lessThan(m,vec2(1.)))&&texture(uMk,m).r>.5) discard; if(uHole.z>0.&&max(abs(vP.x-uHole.x),abs(vP.z-uHole.y))<uHole.z) discard;
  vec3 W=vP+uOrg.xyz; vec4 cc=texture(uC,vT); vec3 c=cc.rgb*cc.rgb,n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n; float d=distance(vP,uCam.xyz),k=smoothstep(900.,150.,d),kn=smoothstep(420.,70.,d),kk=smoothstep(2400.,300.,d);
  // 기울기에 따라 위·옆 투영을 부드럽게 섞는다(미분이 끊기지 않게 항상 같은 좌표로 읽음)
  vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec2 r1=vec2(W.x*.8-W.z*.6,W.x*.6+W.z*.8);
  vec4 a=texture(uNoise,W.xz*.0121)*w.y+texture(uNoise,W.zy*vec2(.0121,.031))*w.x+texture(uNoise,W.xy*vec2(.0121,.031))*w.z;
  vec4 b=texture(uNoise,r1*.093)*w.y+texture(uNoise,W.zy*vec2(.071,.13))*w.x+texture(uNoise,W.xy*vec2(.071,.13))*w.z; b=mix(vec4(.5,.45,.5,.5),b,kn);
  vec2 q=r1*.0052; float g0=texture(uNoise,q).g,gx=texture(uNoise,q+vec2(.005,0.)).g,gz=texture(uNoise,q+vec2(0.,.005)).g,sp=texture(uNoise,W.xz*.0023+.4).b,cao=1.;
  float gy=normalize(vG).y,tr=smoothstep(.06,.30,cc.a)*smoothstep(.44,.62,gy),rock=smoothstep(.76,.60,gy)*step(50.,W.y)*(1.-tr); n=normalize(mix(n,normalize(vG),tr*.5));
  c=mix(c,vec3(.215,.20,.175)*(.55+.9*a.r)*(.75+.5*b.r),rock); n=normalize(n+vec3(b.r-.5,(a.a-.5)*rock,b.a-.5)*mix(.5,1.1,rock)*k);
  float cg=mix(.5,g0,kk); n=normalize(n+vec3(g0-gx,0.,g0-gz)*vec3(.8,0.,.8)*8.*kk*tr); c*=mix(.72+.45*a.r+.25*(b.g-.45),(.30+1.25*cg)*(.82+.4*sp),tr); cao=mix(1.,.35+.95*cg,tr);
  if(W.y>104.) c=mix(c,vec3(.8,.85,.92),smoothstep(104.,124.,W.y+a.r*20.-10.)*smoothstep(.4,.75,n.y));
  gbuf(c,.92,n,W.y<48.8?.5:tr*.3,tr>.4?1.:0.,vec4(1.,0.,cao,0.)); }`;

// ============================================================= 대기
export const ATMO = `
const float RG=6360.,RT=6460.; const vec3 bR=vec3(5.802,13.558,33.1)*1e-3; const float bM=3.996e-3,bMe=4.44e-3; const vec3 bO=vec3(.650,1.881,.085)*1e-3;
vec2 rsi(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 dens(float h){ return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 ext(vec3 d,float hz){ return bR*d.x+bMe*hz*d.y+bO*d.z; }
float phR(float m){ return .0596831*(1.+m*m); } float phM(float m,float g){ float g2=g*g; return .1193662*((1.-g2)*(1.+m*m))/((2.+g2)*pow(1.+g2-2.*g*m,1.5)); }
vec2 tuv(float h,float mu){ return vec2(.5+.5*atan(max(mu,-.1975)*tan(1.26*1.1))/1.1,h/100.); }
`;
export const transFS = HEAD + ATMO + `in vec2 vUV; out vec4 o; uniform float uHz; void main(){ float h=vUV.y*100.,mu=tan((vUV.x*2.-1.)*1.1)/tan(1.26*1.1); vec3 p=vec3(0.,RG+h+.001,0.),d=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.); float t=rsi(p,d,RT).y,dt=t/40.; vec3 s=vec3(0.); for(int i=0;i<40;i++){ vec3 q=p+d*(float(i)+.5)*dt; s+=ext(dens(length(q)-RG),uHz)*dt; } o=vec4(exp(-s),1.); }`;
export const msFS = HEAD + ATMO + `in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform float uHz; void main(){ float mu=vUV.x*2.-1.,h=vUV.y*60.; vec3 p=vec3(0.,RG+h+.01,0.),sd=vec3(sqrt(1.-mu*mu),mu,0.),L2=vec3(0.),fm=vec3(0.); for(int i=0;i<64;i++){ float a=2.399963*float(i),y=1.-2.*(float(i)+.5)/64.,r=sqrt(1.-y*y); vec3 d=vec3(cos(a)*r,y,sin(a)*r); vec2 g=rsi(p,d,RG); bool hit=g.x>0.&&g.x<1e8; float t=hit?g.x:rsi(p,d,RT).y,dt=t/14.; vec3 T=vec3(1.); for(int k=0;k<14;k++){ vec3 q=p+d*(float(k)+.5)*dt; float r2=length(q),hh=r2-RG; vec3 ds=dens(hh),e=ext(ds,uHz),s=bR*ds.x+bM*uHz*ds.y,st=exp(-e*dt); vec3 si=(1.-st)/max(e,1e-6); float m2=dot(q,sd)/r2; vec2 gs=rsi(q,sd,RG); vec3 sun=(gs.x>0.&&gs.x<1e8)?vec3(0.):texture(uT,tuv(hh,m2)).rgb; L2+=T*s*sun*si*.0795775; fm+=T*s*si; T*=st; } if(hit){ vec3 q=normalize(p+d*t); L2+=T*texture(uT,tuv(0.,dot(q,sd))).rgb*max(0.,dot(q,sd))*.3/PI; } } L2/=64.; fm/=64.; o=vec4(L2/(1.-fm)*1.0,1.); }`;
export const skyUV = `vec2 skyUV(vec3 d){ float a=atan(d.z,d.x)/(2.*PI)+.5,y=clamp(d.y,-1.,1.),e=asin(y)/(PI*.5); return vec2(a,.5+.5*sign(e)*sqrt(abs(e))); }`;
export const skyFS = HEAD + COMMON + ATMO + `in vec2 vUV; out vec4 o; uniform sampler2D uT,uMS; uniform float uHz; vec3 march(vec3 d,vec3 sd,float g0){ vec3 p=vec3(0.,RG+.15,0.); vec2 g=rsi(p,d,RG); bool hit=g.x>0.&&g.x<1e8; float t=hit?g.x:rsi(p,d,RT).y,mu=dot(d,sd),pr=phR(mu),pm=phM(mu,.80); vec3 T=vec3(1.),L=vec3(0.); float tp=0.; for(int i=0;i<30;i++){ float tn=t*pow((float(i)+1.)/30.,2.),dt=tn-tp; vec3 q=p+d*(tp+dt*.4); tp=tn; float r=length(q),h=r-RG,m2=dot(q,sd)/r; vec3 ds=dens(h),e=ext(ds,uHz),st=exp(-e*dt),sR=bR*ds.x,sM=vec3(bM*uHz*ds.y); vec2 gs=rsi(q,sd,RG-.5); vec3 sun=(gs.x>0.&&gs.x<1e8)?vec3(0.):texture(uT,tuv(h,m2)).rgb; vec3 S=(sR*pr+sM*pm)*sun+(sR+sM)*texture(uMS,vec2(m2*.5+.5,h/60.)).rgb; L+=T*S*(1.-st)/max(e,1e-6); T*=st; } return L; }
void main(){ float a=(vUV.x-.5)*2.*PI,q=(vUV.y-.5)*2.,e=sign(q)*q*q*PI*.5; vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a)); d.y=max(d.y,-.02-.0*abs(d.y)); d=normalize(d); vec3 c=march(d,uSun.xyz,0.)*22.; vec3 mc=march(d,normalize(vec3(-uSun.x,max(.25,-uSun.y),-uSun.z)),0.)*22.*vec3(.0014,.0018,.0026)*uSun.w; float ov=smoothstep(.55,1.,uP1.y); c=mix(c,vec3(lum(c))*vec3(.86,.94,1.05)*.75,ov*.85); o=vec4(c+mc+vec3(.00035,.0005,.0010)*uSun.w,1.); }`;
export const irrFS = HEAD + COMMON + skyUV + `in vec2 vUV; out vec4 o; uniform sampler2D uSky,uCA; void main(){ vec3 n=octD(vUV),s=vec3(0.); vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t); vec3 g=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; g+=textureLod(uSky,skyUV(normalize(vec3(cos(a),.6,sin(a)))),0.).rgb/8.; } vec3 gnd=vec3(.16,.17,.11)*(g*2.6+uLC.rgb*max(uL.y,0.)*(1.-.7*smoothstep(.45,.95,uP1.y)));
  for(int i=0;i<56;i++){ float k=float(i)+.5,r=sqrt(k/56.),a=k*2.399963; vec3 d=normalize(t*cos(a)*r+b*sin(a)*r+n*sqrt(1.-r*r)); if(d.y>0.){ vec3 c=textureLod(uSky,skyUV(d),0.).rgb; vec4 cl=textureLod(uCA,d.xz/(1.+d.y)*.5+.5,3.); s+=c*cl.a+cl.rgb; } else s+=gnd; } o=vec4(s/56.,1.); }`;

// ============================================================= 구름
export const noise3FS = HEAD + `in vec2 vUV; out vec4 o; uniform float uZ; vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float wor(vec3 p,float f){ p*=f; vec3 i=floor(p),q=fract(p); float d=1.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 o=vec3(x,y,z),r=o+h3(mod(i+o,f)+f*3.1)-q; d=min(d,dot(r,r)); } return 1.-sqrt(d); }
float vn(vec3 p,float f){ p*=f; vec3 i=floor(p),q=fract(p); q=q*q*q*(q*(q*6.-15.)+10.); float s=0.; for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){ vec3 o=vec3(x,y,z); vec3 w=mix(1.-q,q,o); s+=w.x*w.y*w.z*h3(mod(i+o,f)+f*1.7).x; } return s; }
void main(){ vec3 p=vec3(vUV,uZ); float w0=wor(p,4.),w1=wor(p,8.),w2=wor(p,16.),w3=wor(p,24.); float pf=vn(p,4.)*.5+vn(p,8.)*.27+vn(p,16.)*.15+vn(p,28.)*.08; float wf=w0*.6+w1*.28+w2*.12; o=vec4(clamp((pf-(1.-wf)*.62)/(1.-(1.-wf)*.62)*1.25,0.,1.),w1,w2,w3); }`;
export const CLOUD = `uniform sampler3D uN3; uniform sampler2D uNoise; const float C0=900.,C1=2300.;
float weather(vec2 x){ vec2 w=x+vec2(uCam.w*9.,uCam.w*3.5); float a=texture(uNoise,w*.0000265).r,b=texture(uNoise,w*.000101+.31).a; return smoothstep(1.-uP1.y-.16,1.-uP1.y+.22,a*.72+b*.36); }
float cden(vec3 p,bool hi){ float h=(p.y-C0)/(C1-C0); if(h<0.||h>1.) return 0.; float w=weather(p.xz); if(w<.01) return 0.; float tp=mix(.42,1.,w),prof=smoothstep(0.,.10,h)*smoothstep(tp,tp*.35,h); vec3 q=p+vec3(uCam.w*12.,0.,uCam.w*4.); float n=texture(uN3,q*.00036).r; float d=sat((n-(1.-w*prof))/max(w*prof,.05)); if(d<=0.||!hi) return d*w; vec3 e=texture(uN3,q*.0021+vec3(0.,uCam.w*.004,0.)).gba; float er=e.x*.5+e.y*.32+e.z*.18; er=mix(er,1.-er,smoothstep(.1,.4,h)); return sat((d-er*.42)/(1.-er*.42))*w; }
`;
export const cloudFS = HEAD + COMMON + skyUV + CLOUD + `in vec2 vUV; out vec4 o; uniform sampler2D uSky; void main(){ vec2 q=vUV*2.-1.; float r2=dot(q,q); if(r2>1.12){ o=vec4(0,0,0,1); return; } vec3 d=vec3(2.*q.x,1.-r2,2.*q.y)/(1.+r2); d.y=max(d.y,.012); d=normalize(d);
  const float RE=1.6e6; vec3 oc=vec3(uOrg.x+uCam.x,0.,uOrg.z+uCam.z); float b=RE*d.y,t0=-b+sqrt(b*b+2.*RE*C0+C0*C0),t1=-b+sqrt(b*b+2.*RE*C1+C1*C1); t1=min(t1,t0+7000.); float dt=(t1-t0)/float(CSTEP),t=t0+dt*h12(gl_FragCoord.xy); vec3 L=uL.xyz,S=vec3(0.),T=vec3(1.); float Tr=1.; float mu=dot(d,L); vec3 amb=textureLod(uSky,skyUV(normalize(vec3(d.x,1.6,d.z))),0.).rgb*2.0,hz=textureLod(uSky,skyUV(normalize(vec3(d.x,.10,d.z))),0.).rgb; float ph=mix(.0795775*(1.-.64)/pow(1.64-1.6*mu,1.5),.0795775*(1.-.09)/pow(1.09+.6*mu,1.5),.45)*1.0; float da=0.,dw=0.;
  for(int i=0;i<CSTEP;i++){ vec3 p=d*t; float y=p.y+dot(p.xz,p.xz)/(2.*RE); vec3 w=vec3(oc.x+p.x,y,oc.z+p.z); float e=cden(w,true); if(e>.004){ float s=0.,ls=60.; vec3 lp=w; for(int k=0;k<5;k++){ lp+=L*ls; s+=cden(lp,k<2)*ls; ls*=1.75; } float h=sat((y-C0)/(C1-C0)); float od=s*.030; float li=exp(-od)*.72+exp(-od*.24)*.26+exp(-od*.06)*.05; float pw=1.-exp(-e*9.)*.72; vec3 c=uLC.rgb*li*(ph*9.+.10)*pw*1.0+amb*(.30+.70*h)*.55; float se=e*.045,st=exp(-se*dt); S+=Tr*c*(1.-st); da+=Tr*(1.-st)*t; dw+=Tr*(1.-st); Tr*=st; if(Tr<.01) break; } t+=dt; }
  float dd=dw>0.?da/dw:0.,fg=1.-exp(-dd/16000.); fg=max(fg,smoothstep(.10,.015,d.y)); S=mix(S,hz*(1.-Tr),fg); o=vec4(S,mix(Tr,1.,0.)); }`;

// ============================================================= 물: 파동 타일, 코스틱, 상호작용 물결
export const waveFS = HEAD + `in vec2 vUV; out vec4 o; uniform vec4 uW[40]; uniform float uTm; void main(){ float h=0.; vec2 s=vec2(0.); for(int i=0;i<40;i++){ vec4 w=uW[i]; float k=length(w.xy),p=dot(vUV,w.xy)*6.2831853+w.w-sqrt(9.8*6.2831853*k/12.)*uTm; h+=w.z*sin(p); s+=w.xy*(6.2831853/12.)*w.z*cos(p); } o=vec4(h,s,1.); }`;
export const caustFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uWv; float I(float d){ vec2 e=vec2(1./128.,0.); vec2 a=textureLod(uWv,vUV+e,0.).gb-textureLod(uWv,vUV-e,0.).gb,b=textureLod(uWv,vUV+e.yx,0.).gb-textureLod(uWv,vUV-e.yx,0.).gb; float k=d/(2.*12./128.); mat2 J=mat2(1.+a.x*k,a.y*k,b.x*k,1.+b.y*k); return min(1./max(abs(determinant(J)),.09),7.); } void main(){ o=vec4(I(2.2),I(2.4),I(2.6),1.)*.25; }`;
export const ripFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uR; uniform vec2 uSh; uniform vec4 uD[8]; uniform vec3 uRn; float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } void main(){ vec2 u=vUV+uSh,e=vec2(1./256.,0.); vec2 c=texture(uR,u).rg; float n=texture(uR,u+e).r+texture(uR,u-e).r+texture(uR,u+e.yx).r+texture(uR,u-e.yx).r; float h=(n*.5-c.g)*.984; for(int i=0;i<8;i++){ vec4 d=uD[i]; float r=length(vUV-d.xy)/d.z; h+=d.w*smoothstep(1.,0.,r); } if(uRn.x>0.){ vec2 g=floor(vUV*20.); if(h1(g+uRn.y)<uRn.x*.14){ vec2 q=(g+.2+.6*vec2(h1(g+uRn.y*1.3),h1(g-uRn.y*.7)))/20.; h-=.05*smoothstep(.007,0.,length(vUV-q)); } } vec2 b=smoothstep(vec2(0.),vec2(.06),vUV)*smoothstep(vec2(0.),vec2(.06),1.-vUV); h*=b.x*b.y; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) h=0.; o=vec4(clamp(h,-1.,1.),c.r,0.,1.); }`;

// ============================================================= 그림자/조명 공용
export const SHADOW = `uniform sampler2DArrayShadow uShd; uniform sampler2D uFS,uNoise2;
float cloudSh(vec3 P){ vec2 x=(P.xz+uOrg.xz)+uL.xz/max(uL.y,.12)*900.; vec2 w=x+vec2(uCam.w*9.,uCam.w*3.5); float a=textureLod(uNoise2,w*.0000265,0.).r,b=textureLod(uNoise2,w*.000101+.31,0.).a; float c=smoothstep(1.-uP1.y-.16,1.-uP1.y+.22,a*.72+b*.36); return 1.-.80*smoothstep(.25,.95,c)-.14*smoothstep(.7,1.,uP1.y); }
float farSh(vec3 P){ vec2 u=(P.xz-uF0.xy)/uF0.z+.5; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) return 1.; return smoothstep(-3.,2.5,P.y+uOrg.y-textureLod(uFS,u,0.).r); }
float cas(vec3 P,vec3 N,int c,float rot,int ns,float rad){ float tx=c==0?uCas.w:c==1?uCas.w*uCas.y/uCas.x:uCas.w*uCas.z/uCas.x; vec4 s=uSh[c]*vec4(P+N*tx*2.2,1.); vec3 q=s.xyz*.5+.5; if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.)))) return 1.; float r=0.,ts=1./float(textureSize(uShd,0).x); for(int i=0;i<ns;i++){ float k=sqrt((float(i)+.5)/float(ns)),a=float(i)*2.399963+rot; r+=texture(uShd,vec4(q.xy+vec2(cos(a),sin(a))*k*rad*ts,float(c),q.z-.0006)); } return r/float(ns); }
float shadow(vec3 P,vec3 N,float rot,int ns){ float d=distance(P,uCam.xyz); if(d<uCas.x*.92) return cas(P,N,0,rot,ns,2.6); if(d<uCas.y*.94) return cas(P,N,1,rot,ns,1.8);
#if NCAS>2
  if(d<uCas.z*.95) return mix(cas(P,N,2,rot,max(ns/2,2),1.3),1.,smoothstep(uCas.z*.8,uCas.z*.95,d));
#endif
  return 1.; }
`;
export const SKYBG = `uniform sampler2D uSky,uCA,uCB; ${skyUV}
vec4 clouds(vec3 d){ if(d.y<-.01) return vec4(0,0,0,1); d.y=max(d.y,0.); vec2 u=d.xz/(1.+d.y)*.5+.5; return mix(texture(uCA,u),texture(uCB,u),uP1.w); }
vec3 skyc(vec3 d){ return textureLod(uSky,skyUV(d),0.).rgb; }
vec3 stars(vec3 d){ if(uSun.w<.01||d.y<0.) return vec3(0.); float a=uCam.w*.0006; vec3 e=vec3(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a),d.z); vec3 c=vec3(0.); for(int k=0;k<2;k++){ float s=k==0?90.:170.; vec3 p=e*s,i=floor(p),f=fract(p)-.5; vec3 h=h33(i+float(k)*17.); if(h.x>.93){ float r=length(f-(h-.5)*.5); c+=mix(vec3(1.,.75,.55),vec3(.65,.8,1.),h.y)*smoothstep(.16,.0,r)*pow(h.z,4.)*(k==0?.35:.12)*(.75+.25*sin(uCam.w*5.*h.y+h.z*40.)); } } float mw=dot(e,normalize(vec3(.3,.35,.9))); float b=exp(-mw*mw*16.); vec3 q=e*3.; b*=.35+.9*smoothstep(.3,.8,.5+.5*sin(q.x*2.1+sin(q.y*3.3)*1.4+q.z*2.7)); c+=b*vec3(.0024,.0028,.0045); return c*uSun.w*1.8*smoothstep(0.,.25,d.y); }
vec3 disc(vec3 d){ vec3 c=vec3(0.); float m=dot(d,uSun.xyz); c+=(uL.w<.5?uLC.rgb:vec3(0.))*(smoothstep(.99994,.99997,m)*900.+pow(max(m,0.),1800.)*2.4)*step(-.01,d.y); if(uSun.w>.01){ vec3 md=normalize(vec3(-uSun.x,max(.25,-uSun.y),-uSun.z)); float r=acos(clamp(dot(d,md),-1.,1.))/.021; if(r<1.){ vec3 t=normalize(cross(md,vec3(0,1,0))),b=cross(t,md); vec2 p=vec2(dot(d,t),dot(d,b))/.021; vec3 n=vec3(p,sqrt(max(0.,1.-dot(p,p)))); float cr=0.,am=1.; vec2 q=p*2.3+4.; for(int i=0;i<4;i++){ vec2 g=floor(q),fq=fract(q); float dm=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){ vec2 o=vec2(x,y); dm=min(dm,length(o+h22(g+o)-fq)); } cr+=am*(smoothstep(.12,.42,dm)-.18*smoothstep(.46,.36,abs(dm-.42)*8.)); q=q*2.1+3.7; am*=.55; } float mare=smoothstep(.25,.75,.5+.5*sin(p.x*3.1+sin(p.y*2.7+1.)*1.3)*cos(p.y*2.2)); float a=mix(.45,1.,mare)*(.5+.32*cr)*pow(max(n.z,0.),.35); c+=vec3(1.,.97,.9)*a*.55*uSun.w; } c+=vec3(.6,.75,1.)*exp(-r*.35)*.010*uSun.w; } return c; }
`;
const BRDF = `float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); } float vis(float nl,float nv,float a){ float k=a*.5; return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }`;

export const lightFS = HEAD + COMMON + SHADOW + SKYBG + BRDF + `in vec2 vUV; out vec4 o; uniform sampler2D g0,g1,g2,uD,uAO,uIrr,uCau;
void main(){ float dz=texture(uD,vUV).r; vec4 c4=uIVP*vec4(vUV*2.-1.,dz*2.-1.,1.); vec3 P=c4.xyz/c4.w,V=normalize(P-uCam.xyz);
  if(dz>=1.){ vec4 cl=clouds(V); vec3 s=skyc(V)+stars(V)+disc(V); o=vec4(s*cl.a+cl.rgb,1.); return; }
  vec4 a=texture(g0,vUV),b=texture(g1,vUV),l=texture(g2,vUV); vec3 alb=a.rgb*a.rgb,N=octD(b.xy); float cls=floor(b.a*3.+.5),rough=a.a,tr=b.z,sky=l.x,ao=l.z; bool hand=cls>2.5,fol=cls>.5&&cls<1.5,em=cls>1.5&&!hand; float sub=0.; if(cls<.5){ sub=step(.4,tr); tr=0.; }
  if(hand) P=uCam.xyz+vec3(0.,-.15,0.)+N*.12; float dist=distance(P,uCam.xyz),rot=dith(gl_FragCoord.xy)*6.283,so=1.;
#ifdef SSAO
  if(!hand) so=texture(uAO,vUV).r;
#endif
  vec3 L=uL.xyz; float nl=dot(N,L),wr=fol?.45:0.,df=sat((nl+wr)/(1.+wr)); float sh=0.; if(sky>.02){ sh=(nl>-.05||fol)?shadow(P,fol?mix(N,L,.6):N,rot,PCF):0.; if(sh>0.) sh*=farSh(P)*cloudSh(P)*smoothstep(.02,.18,sky); }
#ifdef CONTACT
  if(sh>.01&&!hand&&dist<40.){ vec3 q=P+N*.012*(1.+dist*.1); float st=.035*(1.+dist*.12),j=dith(gl_FragCoord.xy+7.); for(int i=0;i<8;i++){ vec3 r=q+L*st*(float(i)+j); vec4 s=uVP*vec4(r,1.); vec2 u=s.xy/s.w*.5+.5; float d=texture(uD,u).r; vec4 w=uIVP*vec4(u*2.-1.,d*2.-1.,1.); float dd=distance(uCam.xyz,r)-distance(uCam.xyz,w.xyz/w.w); if(dd>.012&&dd<.22){ sh*=fol?.55:.25; break; } } }
#endif
  float wy=P.y+uOrg.y; vec3 E=uLC.rgb; if(sub>.5||(wy<48.85&&uP0.w>.5)){ float dp=max(0.,48.88-wy); vec2 cu=(P.xz+uOrg.xz+L.xz/max(L.y,.3)*dp)/12.; vec3 ca=texture(uCau,cu*2.1).rgb*.55+texture(uCau,cu*3.3+.37).rgb*.45; float k=smoothstep(0.,.5,dp)*exp(-dp*.12); E*=mix(vec3(1.),ca*4.*.9+.15,k*.85)*exp(-vec3(.30,.055,.04)*dp); }
  vec3 dir=alb*E*df*sh; vec3 Vv=-V,Hh=normalize(L+Vv); float nv=max(dot(N,Vv),.02),al=max(rough*rough,.004); if(nl>0.) dir+=E*sh*nl*ggx(max(dot(N,Hh),0.),al)*vis(max(nl,.001),nv,al)*(.04+.96*pow(1.-max(dot(Vv,Hh),0.),5.))*PI*(fol?.6:1.);
  if(fol){ float bk=pow(sat(dot(V,L)),4.)*1.2+.45*sat(-nl*.7+.3); dir+=alb*vec3(1.15,1.2,.55)*E*bk*tr*sh*1.5; }
  float s2=pow(sky,2.1); vec3 irr=texture(uIrr,octE(N)*.875+.0625).rgb; float A=ao*so; vec3 amb=(irr*1.35+uLC.rgb*max(uL.y,0.)*vec3(.050,.058,.040)*(1.-.6*N.y))*s2*A; if(fol) amb+=irr*s2*A*.25; vec3 wm=vec3(1.,.50,.19)*pow(l.y,2.4)*4.2+vec3(.22,.72,1.)*pow(l.a,2.2)*1.3; amb+=wm*mix(A,1.,.35)+(vec3(.0022,.0024,.0030)+vec3(.0075,.0100,.0165)*uSun.w*s2)*A;
  if(uTorch.a>0.){ vec3 tl=uCam.xyz+vec3(0.,-.25,0.)-P; float d2=dot(tl,tl); amb+=uTorch.rgb*max(0.,hand?.5:dot(N,tl)*inversesqrt(d2)*.8+.2)/(1.+d2*.35)*smoothstep(15.,3.,sqrt(d2)); }
  vec3 R=reflect(V,N); R.y=abs(R.y); float fr=.04+.96*pow(1.-nv,5.)*(1.-rough),gl=pow(1.-rough,2.); vec3 env=skyc(normalize(R)); vec3 col=dir+alb*amb+env*fr*gl*s2*A*1.6; if(uWind.w>0.) col+=alb*uWind.w*vec3(.7,.8,1.)*(.4+.6*max(N.y,0.))*s2;
  if(em){ col+=alb*tr*(cls>1.5&&alb.b>alb.r*1.1?vec3(.5,1.4,1.7)*5.5:vec3(1.35,.78,.36)*13.); }
  o=vec4(col,1.); }`;

// ============================================================= SSAO (수평선 기반)
export const aoFS = HEAD + COMMON + `in vec2 vUV; out vec4 o; uniform sampler2D uD,g1; vec3 pos(vec2 u){ vec4 c=uIVP*vec4(u*2.-1.,textureLod(uD,u,0.).r*2.-1.,1.); return c.xyz/c.w; }
void main(){ float d=textureLod(uD,vUV,0.).r; if(d>=1.){ o=vec4(1.); return; } vec3 P=pos(vUV),N=octD(textureLod(g1,vUV,0.).xy); float dist=distance(P,uCam.xyz); if(dist>110.){ o=vec4(1.); return; } P+=N*.004*dist; float rot=dith(gl_FragCoord.xy)*6.283,R=1.15,ps=min(R*uRes.y*.55/dist,uRes.y*.16),oc=0.; for(int i=0;i<10;i++){ float k=(float(i)+.5)/10.,a=float(i)*2.399963+rot; vec2 u=vUV+vec2(cos(a),sin(a))*k*ps*uRes.zw; vec3 v=pos(u)-P; float l2=dot(v,v),l=sqrt(l2); oc+=max(0.,dot(v,N)/(l+1e-4)-.12)*smoothstep(R*R*1.6,0.,l2); } o=vec4(pow(sat(1.-oc/10.*2.3),1.35)); }`;
export const aoBlurFS = HEAD + COMMON + `in vec2 vUV; out vec4 o; uniform sampler2D uX,uD; float ld(float d){ return uP0.y*uP0.z/(uP0.z-d*(uP0.z-uP0.y)); } void main(){ vec2 e=1./vec2(textureSize(uX,0)); float d0=ld(textureLod(uD,vUV,0.).r),s=0.,w=0.; for(int x=-1;x<3;x++)for(int y=-1;y<3;y++){ vec2 u=vUV+(vec2(x,y)-.5)*e; float d=ld(textureLod(uD,u,0.).r),k=exp(-abs(d-d0)/(d0*.02+.05)*2.); s+=textureLod(uX,u,0.).r*k; w+=k; } o=vec4(s/max(w,1e-4)); }`;

// ============================================================= 물 표면
export const waterVS = HEAD + COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aF; layout(location=2) in vec4 aL; uniform mat4 uM; uniform sampler2D uWv; out vec3 vP; out vec4 vF; out vec4 vL; 
void main(){ vec3 p=(uM*vec4(aP,1.)).xyz; vF=vec4((aF.xy*255.-128.)/127.,aF.zw); vL=aL; vec3 w=p+uOrg.xyz; if(aL.w*255.<.5&&aF.z<.01){ float k=1.-min(1.,length(vF.xy)); vec4 h=textureLod(uWv,w.xz/41.,1.); p.y+=h.r*.13*k*smoothstep(48.5,48.9,w.y)*smoothstep(1.,.2,abs(w.y-48.88)*4.); } else if(aL.w*255.>.5&&aL.w*255.<5.){ float q=sin(w.x*2.3+w.z*1.7+w.y*.9)*.5+.5; p.xz+=vF.xy*(q*.20-.12)*aF.z; } vP=p; gl_Position=uVP*vec4(p,1.); }`;
export const waterFS = HEAD + COMMON + SHADOW + SKYBG + BRDF + `in vec3 vP; in vec4 vF; in vec4 vL; layout(location=0) out vec4 o; uniform sampler2D uD,uScn,uWv,uRp,uIrr,uMk; uniform float uFar; uniform sampler2D uNoise;
vec3 pos(vec2 u,float d){ vec4 c=uIVP*vec4(u*2.-1.,d*2.-1.,1.); return c.xyz/c.w; }
void main(){
  if(uFar>.5){ vec2 m=(vP.xz-uMask.xy)/uMask.z; if(all(greaterThan(m,vec2(0.)))&&all(lessThan(m,vec2(1.)))&&texture(uMk,m).r>.5) discard; }
  vec2 suv=gl_FragCoord.xy*uRes.zw; vec3 W=vP+uOrg.xyz,V=normalize(vP-uCam.xyz); float dist=distance(vP,uCam.xyz),knd=vL.w*255.,t=uCam.w; bool side=knd>.5&&knd<5.,glass=knd>5.; vec3 GN=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(GN,V)>0.) GN=-GN; bool under=uP0.w>.5; float foam=0.; vec3 N; vec2 fl=vF.xy; float fs=length(fl);
  if(glass){ N=GN; vec3 a=abs(GN); vec2 p=a.y>.5?W.xz:a.x>.5?W.zy:W.xy; N=normalize(N+(texture(uNoise,p*.13).rga-.5)*.035); }
  else if(side){ float h=abs(GN.x)>abs(GN.z)?W.z:W.x; float wb=(texture(uNoise,vec2(h*.21,W.y*.05+t*.35)).a-.5)*.35; vec2 u=vec2((h+wb)*.47,W.y*.055+t*.42),u2=vec2((h+wb)*1.31+.3,W.y*.095+t*.66); float a=texture(uNoise,u).r,b=texture(uNoise,u2).a,c=texture(uNoise,vec2((h+wb)*2.9,W.y*.21+t*1.15)).r,g=texture(uNoise,vec2(h*.62,W.y*.42+t*1.6)).g; if(vF.w>.52+.62*(a*.6+c*.5)) discard; foam=smoothstep(.40,.82,a*.42+b*.42+c*.26+g*.18-.06)*(.25+.75*vF.z)*(.72+.28*c)+vF.w*vF.w*.35; vec3 T=abs(GN.x)>abs(GN.z)?vec3(0,0,1):vec3(1,0,0); N=normalize(GN+T*(b-.5)*.9+vec3(0,(a-.5)*.7,0)); }
  else { vec2 s=vec2(0.); float ho=0.; if(fs>.04){ vec2 fd=fl/max(fs,.3); float p0=fract(t*.55),p1=fract(t*.55+.5); vec2 x=W.xz; vec4 a=texture(uWv,(x-fd*p0*1.7)/3.1),b=texture(uWv,(x-fd*p1*1.7)/3.1+.41); s+=mix(b.gb,a.gb,1.-abs(p0*2.-1.))*1.15; float fa=mix(texture(uNoise,(x-fd*p1*1.7)*.42+.2).r,texture(uNoise,(x-fd*p0*1.7)*.42).r,1.-abs(p0*2.-1.)); foam+=smoothstep(.55,.85,fa)*fs*.55; } float wk=.50+.55*length(uWind.xy)+uP1.x*.35; float f1=smoothstep(420.,40.,dist),f2=smoothstep(130.,12.,dist),f3=smoothstep(45.,3.,dist); s+=texture(uWv,W.xz/41.).gb*.38*wk*(.25+.75*f1); s+=(mat2(.8,-.6,.6,.8)*texture(uWv,mat2(.8,.6,-.6,.8)*W.xz/13.7+.13).gb)*.36*wk*f1; s+=texture(uWv,W.zx/4.9+.5).gb*.24*wk*f2; s+=(mat2(.28,-.96,.96,.28)*texture(uWv,mat2(.28,.96,-.96,.28)*W.xz/1.7).gb)*.15*wk*f3;
    vec2 ru=(vP.xz-uRip.xy)/uRip.z+.5; if(all(greaterThan(ru,vec2(.01)))&&all(lessThan(ru,vec2(.99)))){ vec2 e=vec2(1./256.,0.); vec2 g=vec2(texture(uRp,ru+e).r-texture(uRp,ru-e).r,texture(uRp,ru+e.yx).r-texture(uRp,ru-e.yx).r); s+=g*5.5; foam+=smoothstep(.10,.32,abs(texture(uRp,ru).r))*.5; } N=normalize(vec3(-s.x,1.,-s.y)); if(GN.y<0.) N=-N; }
  float dw=pos(suv,gl_FragCoord.z).y*0.+dist; vec2 off=(uVP*vec4(N-GN*dot(N,GN),0.)).xy*vec2(1.,1.)*(glass?.02:.09)/max(1.,dist*.22); off=clamp(off,-.09,.09); vec2 ru=clamp(suv+off,vec2(.002),vec2(.998)); float zr=texture(uD,ru).r; vec3 SP=pos(ru,zr); float dsp=distance(SP,uCam.xyz); if(dsp<dist+.02){ ru=suv; zr=texture(uD,ru).r; SP=pos(ru,zr); dsp=distance(SP,uCam.xyz); } vec3 rf=texture(uScn,ru).rgb; float th=max(0.,dsp-dist); if(zr>=1.) th=glass?0.:60.;
  float rot=dith(gl_FragCoord.xy)*6.283,sh=1.; if(vL.x>.05) sh=shadow(vP,vec3(0.),rot,4)*farSh(vP)*cloudSh(vP); vec3 L=uL.xyz,irr=texture(uIrr,vec2(.5)).rgb; float sk=pow(vL.x,2.);
  vec3 lam=uLC.rgb*max(L.y,0.)*sh+irr*sk*1.1+vec3(1.,.5,.19)*pow(vL.y,2.4)*3.;
  vec3 R=reflect(V,N); if(!side&&!under) R.y=max(R.y,.015); R=normalize(R); vec4 cl=clouds(R); vec3 rl=(skyc(R)*cl.a+cl.rgb+(uSun.w>.3?stars(R)*.6:vec3(0.)))*mix(.12,1.,sk);
  // 화면공간 반사
  { float st=glass?.25:.35+dist*.028,tt=st*(.4+dith(gl_FragCoord.xy+13.)); vec3 o0=vP+N*.03; float hit=0.; vec2 hu=vec2(0.); for(int i=0;i<SSR;i++){ vec3 q=o0+R*tt; vec4 c=uVP*vec4(q,1.); if(c.w<.05) break; vec2 u=c.xy/c.w*.5+.5; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) break; float z=texture(uD,u).r; vec3 s=pos(u,z); float dq=distance(q,uCam.xyz),ds=distance(s,uCam.xyz); if(z<.999&&dq>ds&&dq-ds<st*2.2+.4+tt*.06){ float a0=tt-st,a1=tt; for(int k=0;k<4;k++){ float m=(a0+a1)*.5; vec4 c2=uVP*vec4(o0+R*m,1.); vec2 u2=c2.xy/c2.w*.5+.5; float d2=distance(pos(u2,texture(uD,u2).r),uCam.xyz); if(distance(o0+R*m,uCam.xyz)>d2) a1=m; else a0=m; hu=u2; } hit=1.; break; } st*=1.16; tt+=st; }
    if(hit>.5){ vec2 e=smoothstep(vec2(0.),vec2(.09),hu)*smoothstep(vec2(0.),vec2(.09),1.-hu); rl=mix(rl,texture(uScn,hu).rgb,e.x*e.y); } }
  float nv=max(dot(-V,N),0.),F=.02+.98*pow(1.-nv,5.); vec3 col;
  if(glass){ vec2 g=vec2(vL.z,fract(knd/20.*.0)+(mod(knd,20.)-10.)),e=min(g,1.-g); float fr=smoothstep(.045,.03,min(e.x,e.y)); col=rf*vec3(.90,.965,.94); col=mix(col,rl,.04+.96*pow(1.-nv,5.)); col=mix(col,vec3(.10,.065,.04)*lam*.9,fr); vec3 H=normalize(L-V); col+=uLC.rgb*sh*ggx(max(dot(N,H),0.),.004)*.02*max(dot(N,L),0.); o=vec4(col,1.); return; }
  if(under&&!side){ float ci=nv,k=1.-1.777*(1.-ci*ci); vec3 deep=vec3(.010,.055,.060)*lam*.9; if(k<0.) col=deep*1.25; else { vec3 rd=refract(V,N,1.333); vec4 c2=clouds(rd); col=mix(rf,skyc(rd)*c2.a+c2.rgb+disc(rd)*.15,step(.9999,zr)); float f2=pow(1.-sqrt(k),5.); col=mix(col,deep,f2); } o=vec4(col,1.); return; }
  // 흡수와 산란(맑은 계곡물)
  vec3 sg=vec3(.42,.085,.075)*(1.+uP1.x*.8); vec3 trn=exp(-sg*th),sc=vec3(.012,.062,.058)*lam; col=rf*trn+sc*(1.-exp(-vec3(.20,.19,.18)*th)); float vd=max(0.,vP.y-SP.y);
  if(!side){ vec3 H=normalize(L-V); float sp=ggx(max(dot(N,H),0.),mix(.016,.05,smoothstep(20.,200.,dist)))*vis(max(dot(N,L),.01),max(nv,.05),.05)*max(dot(N,L),0.); vec3 crest=vec3(.02,.13,.11)*uLC.rgb*sh*pow(sat(dot(V,L)*.5+.5),3.)*sat(-N.x*L.x-N.z*L.z+.05)*.8; col+=crest*(1.-trn.r); col=mix(col,rl,F)+uLC.rgb*sh*min(sp*F*3.2,60.);
    float sf=smoothstep(.34,.02,vd+(texture(uNoise,W.xz*.23+vec2(t*.021,0.)).r-.5)*.34)*step(zr,.9999); float band=.5+.5*sin(vd*26.-t*1.7+texture(uNoise,W.xz*.12).r*9.); float bub=texture(uNoise,W.xz*.93+N.xz*.12+vec2(0.,t*.03)).g*.65+texture(uNoise,W.xz*2.3-N.xz*.1).g*.5; foam+=sf*(.30+.45*band)*smoothstep(.45,.85,bub+sf*.18); float ff=vF.w; if(ff>.01){ float q=texture(uNoise,W.xz*.6+vec2(sin(t*1.3),cos(t*1.1))*.05).r*.6+texture(uNoise,W.xz*1.9-vec2(t*.3,t*.22)).g*.55; foam+=smoothstep(1.05-ff,1.35-ff*.6,q+ff*.35)*1.1; } }
  else { col=mix(col,rl,F*.6); vec3 H=normalize(L-V); col+=uLC.rgb*sh*ggx(max(dot(N,H),0.),.06)*.03; }
  foam=sat(foam); vec3 fc=vec3(.86,.92,.94)*(lam*.62+irr*.35*sk); if(side) fc*=.62+.5*sat(dot(N,L)*.5+.5); col=mix(col,fc,foam*.92); o=vec4(col,1.); }`;

// ============================================================= 볼류메트릭 안개·빛줄기
export const volFS = HEAD + COMMON + SHADOW + skyUV + `in vec2 vUV; out vec4 o; uniform sampler2D uD,uSky,uCau; void main(){ float z=textureLod(uD,vUV,0.).r; vec4 c=uIVP*vec4(vUV*2.-1.,z*2.-1.,1.); vec3 P=c.xyz/c.w,D=P-uCam.xyz; float d=length(D); D/=d; bool uw=uP0.w>.5; float mx=min(d,uw?26.:VDIST),dt=mx/float(VSTEP),t=dt*dith(gl_FragCoord.xy); float mu=dot(D,uL.xyz); vec3 S=vec3(0.); float T=1.; float ph=uw?.0795775*(1.-.49)/pow(1.49-1.4*mu,1.5)*1.6+.03:.0795775*(1.-.5776)/pow(1.5776-1.52*mu,1.5)+.02;
  vec3 am=textureLod(uSky,skyUV(normalize(vec3(D.x,.35,D.z))),0.).rgb; for(int i=0;i<VSTEP;i++){ vec3 p=uCam.xyz+D*t; float wy=p.y+uOrg.y,sh=1.; float e;
    if(uw){ e=.055; float dp=max(0.,48.88-wy); vec2 cu=(p.xz+uOrg.xz+uL.xz/max(uL.y,.3)*dp)/12.; float ca=textureLod(uCau,cu*1.3,1.).g*4.; sh=shadow(p,vec3(0.),0.,1)*ca*ca*.6*exp(-dp*.10); vec3 s=(uLC.rgb*vec3(.25,.85,.9)*sh*ph+am*vec3(.05,.22,.24)*exp(-dp*.09))*e; S+=T*s*dt; T*=exp(-e*dt); }
    else { e=uP1.z*(.16+exp(-max(0.,wy-49.)/11.))*(.6+.8*textureLod(uNoise2,(p.xz+uOrg.xz)*.011+uCam.w*.004,0.).r); sh=shadow(p,vec3(0.),0.,1); vec3 s=(uLC.rgb*sh*ph*1.9+am*.30)*e; S+=T*s*dt; T*=exp(-e*dt); } t+=dt; }
  o=vec4(S,T); }`;
export const fogFS = HEAD + COMMON + skyUV + `in vec2 vUV; out vec4 o; uniform sampler2D uX,uD,uVol,uSky; float ld(float d){ return uP0.y*uP0.z/(uP0.z-d*(uP0.z-uP0.y)); }
void main(){ vec3 c=texture(uX,vUV).rgb; float z=texture(uD,vUV).r; vec4 q=uIVP*vec4(vUV*2.-1.,z*2.-1.,1.); vec3 P=q.xyz/q.w,D=P-uCam.xyz; float d=length(D); D/=d; vec4 v=vec4(0.,0.,0.,1.);
#ifdef VOL
  { vec2 vs=vec2(textureSize(uVol,0)),e=1./vs; float l0=ld(z),w=0.; v=vec4(0.); vec2 j=vec2(dith(gl_FragCoord.xy),dith(gl_FragCoord.yx+31.))-.5; for(int x=0;x<2;x++)for(int y=0;y<2;y++){ vec2 u=vUV+(vec2(x,y)-.5+j)*e*1.6; float k=1./(.02+abs(ld(textureLod(uD,u,0.).r)-l0)/l0); v+=textureLod(uVol,u,0.)*k; w+=k; } v/=w; }
#endif
  if(uP0.w>.5){ vec3 T=exp(-vec3(.36,.085,.075)*min(d,80.)); c=c*T+vec3(.006,.040,.044)*(uLC.rgb*max(uL.y,.05)*.55+textureLod(uSky,skyUV(vec3(0,1,0)),0.).rgb*2.)*(1.-T.g)*exp(-max(0.,48.-uCam.y-uOrg.y)*.05); c=c+v.rgb; o=vec4(c,1.); return; }
  if(z<1.){ float y0=max(0.,uCam.y+uOrg.y-48.),dy=D.y*d,H=260.; float k=abs(dy)>.01?exp(-y0/H)*(1.-exp(-dy/H))/(dy/H):exp(-y0/H); float dd=d*clamp(k,0.,4.); vec3 be=(vec3(.10,.175,.34)*.0021+.00050+uP1.z*.028+uP1.x*.0022); vec3 T=exp(-be*dd); float mu=max(dot(D,uL.xyz),0.); vec3 hz=textureLod(uSky,skyUV(normalize(vec3(D.x,max(D.y*.5,.0)+.045,D.z))),0.).rgb; T*=1.-smoothstep(uF1.z*.30,uF1.z*.485,d); c=c*T+hz*(1.-T); }
  c=c*v.a+v.rgb; o=vec4(c,1.); }`;

// ============================================================= 입자 · 비
export const partVS = HEAD + COMMON + `layout(location=0) in vec4 i0; layout(location=1) in vec4 i1; layout(location=2) in vec4 i2; out vec2 vU; out vec4 vC; flat out float vT; void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vU=q; vC=i1; vT=i2.w; vec3 p=i0.xyz; vec4 c=uVP*vec4(p,1.); vec3 F=normalize(p-uCam.xyz),R=normalize(cross(F,vec3(0,1,0))),U=cross(R,F); if(i2.w>1.5&&i2.w<2.5){ vec3 v=i2.xyz; float l=length(v); vec3 a=l>.01?v/l:U; vec3 s=normalize(cross(a,F)); p+=a*q.y*i0.w*(1.+l*.12)+s*q.x*i0.w; } else { float a=i2.x,s=sin(a),k=cos(a); vec2 r=mat2(k,s,-s,k)*q; if(i2.w>2.5&&i2.w<3.5) r.x*=cos(i2.y); p+=(R*r.x+U*r.y)*i0.w; } gl_Position=uVP*vec4(p,1.); }`;
export const partFS = HEAD + COMMON + `in vec2 vU; in vec4 vC; flat in float vT; layout(location=0) out vec4 o; uniform sampler2D uD,uNoise,uIrr; uniform sampler2DArray uFol; float ld(float d){ return uP0.y*uP0.z/(uP0.z-d*(uP0.z-uP0.y)); }
void main(){ vec2 s=gl_FragCoord.xy*uRes.zw; float dz=ld(texture(uD,s).r)-ld(gl_FragCoord.z),r=length(vU),a; vec3 lt=uLC.rgb*max(uL.y,.1)*.55+texture(uIrr,vec2(.5)).rgb; vec3 c=vC.rgb; if(dz<0.) discard; if(vT<1.5){ float n=texture(uNoise,vU*.22+vC.rg*3.+vC.a*.13).r; a=smoothstep(1.,.15,r+(n-.5)*.9)*vC.a*sat(dz*2.5); c*=lt; } else if(vT<2.5){ a=smoothstep(1.,.3,r)*vC.a; c=c*lt*1.2+uLC.rgb*.25*smoothstep(.5,0.,length(vU-vec2(.2,.3))); } else if(vT<3.5){ a=smoothstep(1.,.86,abs(vU.y)*1.05+pow(abs(vU.x)/(.62*(1.-vU.y*vU.y*.8)+.02),2.)*.9); if(a<.4) discard; a=1.; c*=lt*(.75+.35*vU.x); } else { a=exp(-r*r*5.)*vC.a; c*=1.; } o=vec4(c*a,a*(vT>3.5?0.:1.)); }`;
export const rainVS = HEAD + COMMON + `uniform sampler2D uRoof; uniform vec4 uRf; out float vA; out vec2 vU; void main(){ int k=gl_InstanceID; vec2 h=h22(vec2(float(k),float(k)*.37)),h2=h22(h*77.+3.); vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); float R=26.; vec3 w=vec3(h.x*R*2.,h2.x*22.,h.y*R*2.); float sp=17.+4.*h2.y; vec3 o=uCam.xyz+uOrg.xyz; w.y=mod(w.y-uCam.w*sp-o.y,22.)-8.; w.xz=mod(w.xz-o.xz+uWind.xy*w.y*.10,R*2.)-R; vec3 p=uCam.xyz+w; vec2 ru=(p.xz-uRf.xy)/64.; float rh=texture(uRoof,ru).r*255.; vec3 v=normalize(vec3(uWind.x*-.10,1.,uWind.y*-.10)); vec3 F=normalize(w),s=normalize(cross(v,F)); p+=v*q.y*(.45+.3*h2.y)+s*(q.x-.5)*(.006+length(w)*.0020); vA=(p.y+uOrg.y>rh?1.:0.)*(1.-smoothstep(R*.6,R,length(w.xz)))*smoothstep(.6,2.,length(w)); vU=q; gl_Position=uVP*vec4(p,1.); if(vA<=0.) gl_Position=vec4(2,2,2,1); }`;
export const rainFS = HEAD + COMMON + `in float vA; in vec2 vU; layout(location=0) out vec4 o; uniform sampler2D uIrr; void main(){ float a=vA*sin(vU.y*PI)*(1.-abs(vU.x*2.-1.))*.40; o=vec4((texture(uIrr,vec2(.5)).rgb*1.5+uLC.rgb*.1)*a,a*.5); }`;

// ============================================================= 원경 그림자
export const farShFS = HEAD + COMMON + `in vec2 vUV; out vec4 o; uniform sampler2D uH; void main(){ vec2 hd=uL.xz; float l=length(hd); hd/=max(l,.001); float sl=uL.y/max(l,.001),m=-100.,st=uF0.w/uF0.z; float t=2.; for(int i=0;i<56;i++){ vec2 u=vUV+hd*t*st; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) break; m=max(m,textureLod(uH,u,0.).r-sl*t*uF0.w); t*=1.075; t+=.6; } o=vec4(m,0,0,1); }`;

// ============================================================= 후처리
export const taaFS = HEAD + COMMON + `in vec2 vUV; out vec4 o; uniform sampler2D uX,uHs,uD,g1; vec3 tm(vec3 c){ return c/(1.+lum(c)); } vec3 itm(vec3 c){ return c/max(1.-lum(c),1e-3); } vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),c.r*.5-c.b*.5,dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
vec3 hist(vec2 u){ vec2 sz=uRes.xy,p=u*sz-.5,f=fract(p); p=floor(p)+.5; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(p-1.)/sz,t3=(p+2.)/sz,t12=(p+w2/w12)/sz; vec3 c=texture(uHs,vec2(t12.x,t0.y)).rgb*w12.x*w0.y+texture(uHs,vec2(t0.x,t12.y)).rgb*w0.x*w12.y+texture(uHs,t12).rgb*w12.x*w12.y+texture(uHs,vec2(t3.x,t12.y)).rgb*w3.x*w12.y+texture(uHs,vec2(t12.x,t3.y)).rgb*w12.x*w3.y; float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(c/w,0.); }
void main(){ vec2 e=uRes.zw; vec3 c=tm(texture(uX,vUV).rgb); vec3 m1=vec3(0.),m2=vec3(0.); float zm=1.; vec2 zo=vec2(0.); for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){ vec2 u=vUV+vec2(x,y)*e; vec3 s=yc(tm(texture(uX,u).rgb)); m1+=s; m2+=s*s; float z=texture(uD,u).r; if(z<zm){ zm=z; zo=vec2(x,y)*e; } } m1/=9.; vec3 sg=sqrt(max(m2/9.-m1*m1,0.)); 
  float cls=floor(texture(g1,vUV).a*3.+.5); vec2 pu; if(cls>2.5) pu=vUV; else { vec4 q=uIVP*vec4((vUV+zo)*2.-1.,zm*2.-1.,1.); q/=q.w; vec4 a=uPVP*q,b=uUVP*q; pu=vUV+(a.xy/a.w-b.xy/b.w)*.5; } if(any(lessThan(pu,vec2(0.)))||any(greaterThan(pu,vec2(1.)))||uP0.x<2.){ o=vec4(itm(c),1.); return; }
  vec3 h=yc(tm(hist(pu))),lo=m1-sg*1.25,hi=m1+sg*1.25; vec3 ce=(lo+hi)*.5,ex=(hi-lo)*.5+1e-4,v=h-ce,a=abs(v/ex); float mx=max(a.x,max(a.y,a.z)); if(mx>1.) h=ce+v/mx; float mv=length((pu-vUV)*uRes.xy); float k=mix(.075,.22,sat(mv*.03)); if(cls>2.5) k=.35; vec3 r=mix(rg(h),c,k); o=vec4(itm(max(r,0.)),1.); if(any(isnan(o))||any(isinf(o))) o=vec4(0,0,0,1); }`;
export const downFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX; uniform float uFirst; void main(){ vec2 e=1./vec2(textureSize(uX,0)); vec3 a=texture(uX,vUV+e*vec2(-1,-1)).rgb,b=texture(uX,vUV+e*vec2(1,-1)).rgb,c=texture(uX,vUV+e*vec2(-1,1)).rgb,d=texture(uX,vUV+e*vec2(1,1)).rgb,m=texture(uX,vUV).rgb; vec3 f=texture(uX,vUV+e*vec2(-2,0)).rgb+texture(uX,vUV+e*vec2(2,0)).rgb+texture(uX,vUV+e*vec2(0,-2)).rgb+texture(uX,vUV+e*vec2(0,2)).rgb; if(uFirst>.5){ a=min(a,30.);b=min(b,30.);c=min(c,30.);d=min(d,30.);m=min(m,30.);f=min(f,120.); } o=vec4((a+b+c+d)*.155+m*.18+f*.05,1.); }`;
export const upFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX; void main(){ vec2 e=1./vec2(textureSize(uX,0)); vec3 s=vec3(0.); for(int x=-1;x<2;x++)for(int y=-1;y<2;y++) s+=texture(uX,vUV+vec2(x,y)*e).rgb*(x==0?2.:1.)*(y==0?2.:1.); o=vec4(s/16.,1.); }`;
export const expFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX,uPv; uniform vec4 uE; void main(){ float s=0.,w=0.; for(int x=0;x<8;x++)for(int y=0;y<8;y++){ vec2 u=(vec2(x,y)+.5)/8.; float k=1.-.6*length(u-.5); vec3 c=textureLod(uX,u,0.).rgb; s+=log(dot(c,vec3(.2126,.7152,.0722))+.0008)*k; w+=k; } float l=exp(s/w); float t=uE.y*.188/pow(l+.004,.82); t=clamp(t,.12,uE.z); float p=texelFetch(uPv,ivec2(0),0).r; o=vec4(uE.x>=1.||p<=0.||isnan(p)?t:mix(p,t,uE.x),0,0,1); }`;
export const finalFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX,uBl,uEx; uniform vec4 uR; uniform vec4 uF; // F: 시간, 수중, 피로, 샤픈
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 tm(vec3 x){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=I*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(O*x,0.,1.); }
void main(){ vec2 u=vUV; if(uF.y>.5) u+=vec2(sin(u.y*17.+uF.x*1.7),cos(u.x*15.+uF.x*1.4))*.0022; vec2 e=uR.zw; vec3 c=texture(uX,u).rgb,a=texture(uX,u+vec2(e.x,0.)).rgb,b=texture(uX,u-vec2(e.x,0.)).rgb,d=texture(uX,u+vec2(0.,e.y)).rgb,f=texture(uX,u-vec2(0.,e.y)).rgb; vec3 mn=min(c,min(min(a,b),min(d,f))),mx=max(c,max(max(a,b),max(d,f))); vec3 s=c+(c*4.-a-b-d-f)*uF.w*.25; c=clamp(s,mn,mx); vec3 bl=texture(uBl,u).rgb; c=mix(c,bl,.055); vec2 q=u-.5; float ex=texelFetch(uEx,ivec2(0),0).r; c*=ex*(1.-dot(q,q)*.55); c=tm(c*1.15); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.10); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.22); c+=(h12(gl_FragCoord.xy+fract(uF.x)*97.)-.5)*.012; o=vec4(c,1.); }`;
export const copyFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX; void main(){ o=texture(uX,vUV); }`;

export const blurFS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uX; void main(){ vec2 e=1./vec2(textureSize(uX,0)); vec4 c=texture(uX,vUV),s=c*1.2; float w=1.2; for(int x=-2;x<3;x++)for(int y=-2;y<3;y++){ if(x==0&&y==0) continue; vec4 t=texture(uX,vUV+vec2(x,y)*e); float k=exp(-float(x*x+y*y)*.28)*exp(-abs(t.a-c.a)*1.5); s+=t*k; w+=k; } o=s/w; }`;
