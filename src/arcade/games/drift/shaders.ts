/** GLSL for the road, the city, the sky and the light. All colours are linear and may go above 1, which the bloom picks up. */
const HEAD = `
uniform float uBeat, uTime, uKick, uFlow, uOpen, uFogD, uDrive; uniform vec3 uFogC, uLeft, uRight, uOrb;
float hash(float n){ return fract(sin(n)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.; a*=.5; } return s; }
vec3 fogged(vec3 c, float d){ return mix(uFogC, c, exp(-d*d*uFogD*uFogD)); }
`;
const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export const roadVert = HEAD + `
attribute float aB, aV, aBend; varying float vB, vV, vBend, vD;
void main(){ vB=aB; vV=aV; vBend=aBend; vec3 p=position; float ahead=aB-uBeat;
  p.y += -14.*pow(smoothstep(19.,27.,ahead),2.);
  vec4 m=modelViewMatrix*vec4(p,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`;
export const roadFrag = HEAD + `
uniform float uWide, uUnit, uWet; varying float vB, vV, vBend, vD;
void main(){
  float x=(vV*2.-1.)*uWide, ahead=vB-uBeat, soft=.02+vD*.0016;
  vec3 c=mix(vec3(.012,.01,.03), uFogC*.22, .35+.4*uWet);
  c += uFogC*.35*uWet*fbm(vec2(x*.5, vB*uUnit*.06));
  float edge=abs(x)/uWide; vec3 side=mix(uLeft,uRight,smoothstep(-.35,.35,x/uWide));
  c += side*pow(edge,5.)*(.5+.8*uKick);
  float lane=min(min(abs(x-3.4),abs(x+3.4)),abs(x)); float dash=smoothstep(.45,.55,abs(fract(vB*4.)-.5)*2.);
  c += side*.7*(1.-smoothstep(.05,.09+soft,lane))*dash;
  float near=abs(vB-floor(vB+.5))*uUnit, bar=1.-step(.5,mod(floor(vB+.5),4.)), next=smoothstep(1.6,.2,abs(ahead-.5));
  float line=1.-smoothstep(.10+.16*bar,.2+.2*bar+soft*2.,near);
  c += mix(side,vec3(1.),.35+.4*bar)*line*(.35+.5*bar+1.1*next)*smoothstep(-.5,.3,ahead+.4);
  float turn=smoothstep(.12,.2,abs(vBend));
  if(turn>0.){ float s=sign(vBend), tip=abs(fract(vB*2.)-.5)*2., q=fract(x*s/4.6+tip*.55-uTime*1.3); c += uOrb*turn*.85*smoothstep(.55,.62,q)*(1.-smoothstep(.86,.93,q))*(1.-smoothstep(.78,.9,edge))*smoothstep(1.,.86,tip); }
  c += side*uDrive*(.1+.9*pow(fract(vB*2.+edge*.8+uTime*1.4),6.))*smoothstep(.25,.9,edge);
  float wave=1.-smoothstep(0.,.8,abs(ahead-19.5)); c += side*wave*1.2;
  gl_FragColor=vec4(fogged(c,vD), 1.-smoothstep(22.,27.,ahead));` + TAIL;
export const railFrag = HEAD + `
uniform vec3 uColor; varying float vB, vV, vBend, vD;
void main(){ float ahead=vB-uBeat, run=pow(fract(vB*.5-uTime*.35),8.);
  vec3 c=uColor*(.75+1.1*uKick*exp(-abs(ahead)*.12)+run*.8+uDrive*.5)*(.5+vV*.9);
  gl_FragColor=vec4(fogged(c,vD*.7), 1.-smoothstep(22.,27.,ahead));` + TAIL;
export const skirtFrag = HEAD + `
varying float vB, vV, vBend, vD; uniform float uUnit;
void main(){ float rib=smoothstep(.8,.9,fract(vB*4.)); vec3 c=vec3(.02,.018,.045)+mix(uLeft,uRight,vV)*(.03+.1*rib); gl_FragColor=vec4(fogged(c,vD),1.-smoothstep(22.,27.,vB-uBeat));` + TAIL;
export const tunnelFrag = HEAD + `
uniform float uFrom, uTo; varying float vB, vV, vBend, vD;
void main(){ float t=clamp((vB-uFrom)/(uTo-uFrom),0.,1.), rate=mix(1.,4.,step(.5,t)), f=abs(fract(vB*rate+.5)-.5), across=abs(vV-.5)*2.;
  vec3 c=vec3(.012,.012,.035); vec3 col=mix(uLeft,uRight,vV);
  float panel=step(.06,fract(vV*9.))*step(.08,fract(vB*4.)); c+=col*.05*panel*(.4+hash2(floor(vec2(vV*9.,vB*4.))));
  float rib=1.-smoothstep(.02,.05+vD*.0006,f/rate); float beat=exp(-abs(vB-uBeat)*.25);
  c+=col*rib*(.35+1.4*t*t+1.5*uKick*beat);
  float strip=smoothstep(.92,.97,fract(vV*3.+.5)); c+=vec3(1.)*strip*.3*(.4+uKick);
  float mouth=smoothstep(.93,1.,t); c+=mix(col,vec3(1.),.6)*mouth*1.6;
  gl_FragColor=vec4(fogged(c,vD*.6),1.);` + TAIL;

/** Towers, crystals and spindles. aInfo: beat, seed, band, tint. aSize: scale in metres. */
export const cityVert = HEAD + `
attribute vec4 aInfo; attribute vec3 aSize; varying vec3 vP, vN, vW; varying vec4 vI; varying vec3 vS; varying float vD;
void main(){ vI=aInfo; vS=aSize; vN=normal; vP=position; vec3 p=position;
  float r=clamp((uBeat+21.-aInfo.x-aInfo.y*2.)/3.5,0.,1.), g=1.-pow(1.-r,3.); g*=1.+.16*sin(r*3.14159);
  p.y=(p.y+.5)*max(g,.001)-.5;
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.); vW=w.xyz; vec4 m=viewMatrix*w; vD=-m.z; vN=normalize(mat3(instanceMatrix)*(normal/ (aSize*aSize))); gl_Position=projectionMatrix*m; }`;
export const cityFrag = HEAD + `
uniform vec3 uWall, uL0, uL1, uL2; uniform float uMode; uniform vec4 uBands; varying vec3 vP, vN, vW; varying vec4 vI; varying vec3 vS; varying float vD;
void main(){
  vec3 tint=vI.w<.4?uL0:vI.w<.75?uL1:uL2; float h=vP.y+.5, band=vI.z<.25?uBands.x:vI.z<.5?uBands.y:vI.z<.75?uBands.z:uBands.w; vec3 n=normalize(vN), v=normalize(cameraPosition-vW);
  vec3 c;
  if(uMode<.5 || uMode>1.5){
    vec2 m = abs(n.x)>abs(n.z)? vec2(vP.z*vS.z,h*vS.y) : vec2(vP.x*vS.x,h*vS.y);
    float cw=mix(1.5,2.6,hash(vI.y*7.)), ch=mix(2.,3.3,hash(vI.y*3.)); if(hash(vI.y*17.)>.72) cw=vS.x*.49; vec2 cell=floor(m/vec2(cw,ch)), q=fract(m/vec2(cw,ch));
    float on=step(.62-.12*uFlow, hash2(cell+vI.y*91.)), win=step(.18,q.x)*step(q.x,.82)*step(.25,q.y)*step(q.y,.78)*step(abs(n.y),.5);
    float meter=1.-smoothstep(band-.02,band+.02,h); 
    c=uWall*(.25+.5*h+.3*max(0.,n.y)+.3*max(0.,n.z)+.12*step(.92,fract(m.y/ch*.25)));
    c+=tint*win*on*(.35+.35*hash2(cell+3.)+1.3*meter*band);
    c+=tint*win*(1.-on)*meter*.28;
    float rim=smoothstep(.985,1.,h)+ (1.-step(.35,min(abs(abs(vP.x)-.5)*vS.x, abs(abs(vP.z)-.5)*vS.z)))*.0; c+=tint*rim*(.5+1.2*uKick);
    float line=step(.93,hash(vI.y*13.)); c+=tint*line*step(abs(abs(m.x)-.3),.3)*step(abs(n.y),.5)*(.8+uKick);
  } else {
    float f=pow(1.-abs(dot(n,v)),2.2), facet=.5+.5*dot(n,normalize(vec3(.4,.8,.3)));
    c=mix(uWall*.35,tint*.55,facet*.6*h+.1)+tint*f*.9; c+=tint*pow(1.-h,3.)*(.5+1.1*band); c+=vec3(1.)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(.3,.7,-.6)))),24.)*.9;
    float vein=smoothstep(.93,1.,sin(vP.y*vS.y*.35+vI.y*40.+vP.x*9.)); c+=tint*vein*.5*(.3+uKick);
  }
  gl_FragColor=vec4(fogged(c,vD),1.);` + TAIL;

export const skyVert = `varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
export const skyFrag = HEAD + `
uniform vec3 uTop, uMiddle, uHorizon, uSun; uniform float uStars, uAurora, uSunOn, uDawn, uSpace; uniform vec3 uSunDir; varying vec3 vP;
void main(){ vec3 d=normalize(vP); float y=d.y;
  vec3 c=mix(uMiddle,uTop,smoothstep(.08,.6,y)); c=mix(uHorizon,c,smoothstep(-.03,.3,y+.05*fbm(d.xz*3.+uTime*.01))); c*= .6+.55*uOpen;
  if(uDawn>0.) c=mix(c, mix(vec3(1.,.42,.18),vec3(.25,.32,.75),smoothstep(0.,.45,y)), uDawn*.85);
  if(uSpace>0.){ vec3 deep=mix(vec3(.004,.005,.02),vec3(.05,.02,.12),fbm(d.xy*2.4+d.z)*.9); float limb=exp(-abs(y+.015)*26.); c=mix(c, deep+vec3(.12,.42,1.)*limb*1.1+vec3(.5,.18,.42)*pow(fbm(d.xz*2.+d.y*3.),3.)*.9, uSpace); }
  vec2 s=vec2(atan(d.x,-d.z)*60., y*85.); vec2 i=floor(s); float st=hash2(i), tw=.6+.4*sin(uTime*2.+st*90.); vec2 o=fract(s)-.5-(vec2(hash2(i+7.),hash2(i+3.))-.5)*.7;
  c+=vec3(.8,.9,1.)*step(.9,st)*smoothstep(.13,.0,length(o))*tw*uStars*smoothstep(.06,.3,y)*(1.-uDawn);
  if(uAurora>0.){ float a=0.; for(int k=0;k<3;k++){ float fk=float(k); float w=fbm(vec2(d.x*2.2+fk*1.7+uTime*.03, d.z*1.6-uTime*.02)); float band=.2+fk*.12+.22*w; a+=exp(-pow((y-band)*11.,2.))*(.6+.6*noise(vec2(d.x*22.+fk*9.,uTime*.4))); }
    c+=mix(vec3(.2,1.,.72),uRight,smoothstep(.2,.6,y))*a*uAurora*(.22+.5*uOpen+.25*uKick*uOpen); }
  if(uSunOn>0.){ float g=dot(d,uSunDir); float a=acos(clamp(g,-1.,1.)); float disc=1.-smoothstep(.198,.202,a); float rel=(d.y-uSunDir.y)/.2; float cut=mix(1.,step(.5+.45*rel, fract(rel*5.5-uTime*.15)*1.+.42*step(.25,rel)+step(.6,rel)), uSunOn>1.5?1.:0.);
    vec3 sc=mix(vec3(1.,.13,.38),vec3(1.,.78,.25),smoothstep(-.9,.9,rel)); if(uSunOn<1.5) sc=uSun*1.5; c=mix(c,sc*(1.05+.35*uKick),disc*cut); c+=uSun*exp(-a*3.6)*.55*(.7+.5*uOpen)*(1.-disc); }
  gl_FragColor=vec4(c,1.);` + TAIL;

export const groundVert = `varying vec3 vW; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 m=viewMatrix*w; vD=-m.z; gl_Position=projectionMatrix*m; }`;
export const groundFrag = HEAD + `
uniform vec3 uGround, uHorizon, uSun, uSunDir; uniform float uKind, uSpace; varying vec3 vW; varying float vD;
void main(){ vec3 v=normalize(vW-cameraPosition); vec3 c=uGround; float far=length(vW.xz-cameraPosition.xz);
  if(uKind<.5){ vec2 g=abs(fract(vW.xz/18.)-.5)*18.; float w=.12+far*.0022, l=1.-smoothstep(w*.4,w,9.-max(g.x,g.y)); c+=mix(uLeft,uRight,.5+.5*sin(vW.x*.01))*l*(.35+.55*uKick)*exp(-far*.006);
    float rip=noise(vW.xz*vec2(.08,.5)+uTime*.8); float glint=pow(max(0.,dot(normalize(vec3(v.x,0.,v.z)),normalize(vec3(uSunDir.x,0.,uSunDir.z)))),90.); c+=uSun*glint*step(.45,rip)*1.1; }
  else if(uKind<1.5){ float p=fbm(vW.xz*.06), q=noise(vW.xz*.3+uTime*.4); c+=mix(uLeft,uRight,noise(vW.xz*.02))*smoothstep(.5,.75,p)*(.22+.2*uKick)*(.6+.4*q); }
  else if(uKind<2.5){ float crack=1.-smoothstep(.0,.05,abs(fbm(vW.xz*.03)-.5)); c+=mix(uLeft,uRight,.5)*crack*(.35+.6*uKick)*exp(-far*.004)+vec3(.05,.1,.14)*fbm(vW.xz*.1); }
  else { float n=fbm(vW.xz*.012+uTime*.015), m=fbm(vW.xz*.03-uTime*.02); c=mix(uGround,uHorizon*.75,smoothstep(.3,.8,n*.7+m*.4)); vec3 night=vec3(.004,.012,.035)+vec3(1.,.62,.25)*smoothstep(.62,.8,noise(vW.xz*.045))*step(.6,hash2(floor(vW.xz*.5)))*.7; c=mix(c,night,uSpace); }
  gl_FragColor=vec4(mix(uFogC,c,exp(-far*far*uFogD*uFogD*.55)),1.);` + TAIL;

/** Barriers (0), launch strips (1), low walls (2). */
export const signVert = HEAD + `varying vec2 vQ; varying float vD, vA; void main(){ vQ=uv; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vec4 m=viewMatrix*w; vD=-m.z; vA=1.; gl_Position=projectionMatrix*m; }`;
export const signFrag = HEAD + `uniform float uMode; varying vec2 vQ; varying float vD, vA;
void main(){ vec2 q=vQ; float fw=.02+vD*.0006; vec3 c; float a=1.;
  if(uMode<.5){ float b=min(min(q.x,1.-q.x),min(q.y,1.-q.y)); float x=min(abs(q.x-q.y),abs(q.x-1.+q.y)); float k=(1.-smoothstep(.04,.06+fw,b))+(1.-smoothstep(.055,.075+fw,x)); c=mix(vec3(.5,.02,.03),vec3(1.7,.28,.1),clamp(k,0.,1.))*(.85+.4*uKick); a=.5+.5*clamp(k,0.,1.); a*=.85+.15*sin(q.y*60.+uTime*9.); }
  else if(uMode<1.5){ float s=fract(q.y*3.-abs(q.x*8.-floor(q.x*8.)-.5)*1.1+uTime*0.-uBeat*1.); float k=smoothstep(.45,.5,s)*(1.-smoothstep(.9,.95,s)); c=mix(vec3(.05,.35,.4),vec3(.5,1.6,1.5),k)*(.8+.7*uKick); a=.35+.65*k; }
  else { float s=step(.5,fract(q.x*9.+q.y*.7)); c=mix(vec3(1.6,.22,.08),vec3(1.5,1.3,1.1),s)*(.7+.4*uKick); a=.95; }
  gl_FragColor=vec4(fogged(c,vD*.6),a);` + TAIL;

export const glowVert = `varying vec2 vQ; void main(){ vQ=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const underFrag = `uniform vec3 uColor; uniform float uPower; varying vec2 vQ; void main(){ float d=length(vQ); gl_FragColor=vec4(uColor*uPower*pow(max(0.,1.-d),2.2),1.);` + TAIL;
export const ringFrag = `uniform vec3 uColor; uniform float uPower; varying vec2 vQ; void main(){ float d=length(vQ); float r=smoothstep(.9,.94,d)*(1.-smoothstep(.96,1.,d)); gl_FragColor=vec4(uColor*uPower*r,1.);` + TAIL;
export const flameVert = `uniform float uLong, uTime; varying float vT; void main(){ vT=uv.y; vec3 p=position; p.xz*=mix(.12,1.,1.-vT); p.y=vT*uLong*(1.+.12*sin(uTime*47.)); p.xz*=1.+.15*sin(uTime*61.+vT*9.); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
export const flameFrag = `uniform vec3 uColor; uniform float uPower; varying float vT; void main(){ vec3 c=mix(vec3(1.4,1.3,1.2),uColor*1.3,smoothstep(0.,.45,vT)); gl_FragColor=vec4(c*uPower*pow(1.-vT,1.5),1.);` + TAIL;
export const ghostVert = `varying vec3 vN, vV; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }`;
export const ghostFrag = `uniform vec3 uColor; varying vec3 vN, vV; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor=vec4(uColor*(.12+f),1.);` + TAIL;
export const sparkVert = `attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uScale; void main(){ vC=aColor; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(26.*uScale/600.,aSize*uScale/max(.5,-m.z)); gl_Position=projectionMatrix*m; }`;
export const sparkFrag = `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(vC*pow(1.-d,1.5),1.);` + TAIL;
/** Rain, snow and speed streaks: points in a box that wraps round the camera. */
export const fallVert = `attribute vec3 aSeed; attribute float aEnd; uniform float uTime, uPower; uniform vec3 uCam, uFall, uTail, uBox; varying float vA; void main(){ vec3 p=mod(aSeed*uBox+uFall*uTime-uCam,uBox)-uBox*.5; vA=(1.-aEnd)*uPower*smoothstep(2.,7.,length(p)); p+=uCam+uTail*aEnd; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(9.,70./max(1.,-m.z)); }`;
export const fallFrag = `uniform vec3 uColor; varying float vA; void main(){ gl_FragColor=vec4(uColor*vA,1.);` + TAIL;
