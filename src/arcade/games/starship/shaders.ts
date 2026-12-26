/** GLSL for space, planets, the warp and the glass of the cockpit. Colours are linear and may go above 1, which the bloom picks up. */
const NOISE = `
float hash3(vec3 p){ p=fract(p*.3183099+vec3(.1,.17,.13)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*vnoise(p); p=p*2.07+11.3; a*=.5; } return s; }
`;
const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const skyVert = `varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
/** uAir 1 is dawn on the ground, 0 is open space. */
export const skyFrag = NOISE + `
uniform vec3 uA, uB, uSunDir, uSunC; uniform float uAir, uTime, uPitch, uCloud, uAlert; varying vec3 vP;
void main(){ vec3 d=normalize(vP);
  float n=fbm3(d*2.1+uCloud), m=fbm3(d*4.3-uCloud*1.7+n*1.6), dust=fbm3(d*7.+m*2.);
  vec3 c=vec3(.0025,.003,.009); c+=uA*pow(smoothstep(.36,.88,n),1.9)*.58*(.55+.9*dust); c+=uB*pow(smoothstep(.46,.88,m),2.2)*.66; c*=.55+.75*smoothstep(.2,.65,dust); c+=(uA+uB)*.35*pow(smoothstep(.62,.95,m*n*2.1),3.);
  for(int k=0;k<2;k++){ float s=k==0?170.:70.; vec3 g=d*s, i=floor(g); float h=hash3(i+float(k)*7.); vec3 o=vec3(hash3(i+1.3),hash3(i+2.7),hash3(i+4.1))*.6+.2; float r=length(fract(g)-o); float on=step(k==0?.965:.985,h);
    float tw=.75+.25*sin(uTime*(1.+h*3.)+h*100.); c+=mix(vec3(.6,.75,1.),vec3(1.,.82,.6),hash3(i+9.))*on*smoothstep(k==0?.16:.12,0.,r)*tw*(k==0?.9:2.6); }
  float a=acos(clamp(dot(d,uSunDir),-1.,1.)); c+=uSunC*(1.8*smoothstep(.034,.026,a)+.5*exp(-a*11.)+.12*exp(-a*3.));
  if(uAir>.001){ float y=d.y+uPitch; vec3 day=mix(vec3(1.05,.44,.18),vec3(.09,.24,.62),smoothstep(-.05,.38,y)); day=mix(day,vec3(.015,.045,.2),smoothstep(.3,1.05,y)); day+=vec3(1.,.55,.25)*exp(-a*3.)*.5; float cl=smoothstep(.5,.78,fbm3(vec3(d.x*3./(abs(y)+.25),y*9.,uTime*.02))); day=mix(day,vec3(1.,.66,.5),cl*.4*smoothstep(-.02,.2,y)); c=mix(c,day,uAir); }
  c+=vec3(.5,.02,.03)*uAlert*.12;
  gl_FragColor=vec4(c,1.);` + TAIL;

export const planetVert = `varying vec3 vN, vL, vW; void main(){ vL=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** kind 0 is home, 1 a banded giant, 2 ice, 3 lava. */
export const planetFrag = NOISE + `
uniform float uKind, uTime; uniform vec3 uSunDir, uC1, uC2, uRim; varying vec3 vN, vL, vW;
void main(){ vec3 n=normalize(vN), p=normalize(vL), v=normalize(cameraPosition-vW); float sun=dot(n,uSunDir), lit=smoothstep(-.12,.3,sun); vec3 c;
  if(uKind<.5){ float h=fbm3(p*2.4+3.), f=fbm3(p*8.+h*2.); float land=smoothstep(.5,.54,h+f*.12-.04); vec3 sea=mix(vec3(.01,.05,.16),vec3(.02,.16,.3),smoothstep(.4,.5,h)); vec3 soil=mix(vec3(.05,.17,.05),vec3(.33,.24,.12),smoothstep(.45,.7,f)); soil=mix(soil,vec3(.8),smoothstep(.75,.9,abs(p.y)+f*.15)); c=mix(sea,soil,land);
    c+=vec3(1.,.8,.55)*pow(max(0.,dot(reflect(-uSunDir,n),v)),30.)*(1.-land)*.7;
    float cl=smoothstep(.48,.72,fbm3(p*3.6+vec3(uTime*.008,0,0)+fbm3(p*7.)*.8)); c=mix(c,vec3(.95),cl*.85); c*=lit*1.25; float city=step(.62,vnoise(p*26.))*step(.5,vnoise(p*150.))*land*(1.-cl); c+=vec3(1.,.62,.25)*city*(1.-smoothstep(-.25,.05,sun))*1.1; }
  else if(uKind<1.5){ float w=fbm3(vec3(p.x*2.,p.y*3.,p.z*2.)+uTime*.01), b=sin((p.y+w*.16)*24.)*.5+.5; c=mix(uC1,uC2,b*.7+w*.4); c*=.8+.4*fbm3(vec3(p.xz*4.,p.y*22.)); c*=lit; }
  else if(uKind<2.5){ float h=fbm3(p*3.), k=abs(fbm3(p*6.+h)-.5); c=mix(uC1,uC2,h); c=mix(vec3(.85,.95,1.),c,smoothstep(0.,.07,k)); c*=lit; }
  else { float h=fbm3(p*3.+uTime*.01), k=abs(fbm3(p*5.+h*1.4)-.48); c=mix(vec3(.02,.012,.015),uC1*.25,h)*lit; c+=uC2*(1.-smoothstep(0.,.05,k))*1.6; }
  float rim=pow(1.-max(0.,dot(n,v)),3.2); c+=uRim*rim*(.25+1.1*smoothstep(-.3,.5,sun)); gl_FragColor=vec4(c,1.);` + TAIL;
export const haloFrag = `uniform vec3 uRim, uSunDir; varying vec3 vN, vL, vW; void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW); float f=pow(clamp(dot(n,-v),0.,1.),4.); gl_FragColor=vec4(uRim*f*2.6*smoothstep(-.45,.5,dot(n,uSunDir)),1.);` + TAIL;
export const ringFrag = NOISE + `uniform vec3 uC1, uC2; varying vec3 vN, vL, vW; void main(){ float r=length(vL.xy), t=(r-1.45)/1.05; float b=.35+.65*vnoise(vec3(r*26.,0,0)); b*=smoothstep(0.,.05,t)*smoothstep(1.,.92,t)*(1.-.85*smoothstep(.02,.0,abs(t-.62))); gl_FragColor=vec4(mix(uC1,uC2,t)*b*.9,b*.8);` + TAIL;

/** Hangars and towers round the launch pad, with lit windows and evening haze. */
export const cityFrag = NOISE + `uniform vec3 uSize; varying vec3 vN, vL, vW; void main(){ vec3 n=normalize(vN), p=vL+.5*uSize; float u=abs(n.x)>.5?p.z:p.x; vec2 g=vec2(u,p.y)/vec2(1.6,2.1), i=floor(g), f=fract(g); float h=hash3(vec3(i,uSize.x+floor(n.x*2.+n.z*3.)));
  vec3 c=vec3(.075,.05,.095)*(1.+.7*n.y+.9*max(0.,n.x)); c+=vec3(1.,.42,.2)*.16*max(0.,n.x)+vec3(.09,.07,.14)*max(0.,n.z); float w=step(.62,h)*step(.2,f.x)*step(f.x,.8)*step(.3,f.y)*step(f.y,.78)*(1.-abs(n.y)); c+=mix(vec3(1.,.66,.28),vec3(.6,.85,1.),step(.93,h))*w*.95; c+=vec3(.3,.12,.05)*smoothstep(4.,0.,p.y);
  float d=length(vW); gl_FragColor=vec4(mix(vec3(.75,.32,.2),c,exp(-d*.0014)),1.);` + TAIL;

/** Dust that streams past. uTail stretches it with speed. */
export const dustVert = `attribute vec3 aSeed; attribute float aEnd; uniform float uRun, uTail, uPower; uniform vec2 uSide; uniform vec3 uBox; varying float vA; void main(){ vec3 q=aSeed*uBox+vec3(-uSide,uRun); vec3 p=mod(q,uBox)-uBox*vec3(.5,.5,1.); float near=smoothstep(uBox.z,uBox.z*.55,-p.z); vA=(1.-aEnd*.9)*uPower*near*smoothstep(1.,9.,length(p.xy)+(-p.z)*.1); p.z-=aEnd*uTail; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const flatFrag = `uniform vec3 uColor; varying float vA; void main(){ gl_FragColor=vec4(uColor*vA,1.);` + TAIL;

export const rockVert = `attribute vec3 aGlow; varying vec3 vN, vW, vL; varying vec3 vG; void main(){ vG=aGlow; vL=position; vN=normalize(mat3(modelMatrix*instanceMatrix)*normal); vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** aGlow: x cracks, y iron, z target light. */
export const rockFrag = NOISE + `uniform vec3 uSunDir, uA, uB; uniform float uTime; varying vec3 vN, vW, vL, vG;
void main(){ vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); vec3 v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n; float g=fbm3(vL*4.), f=fbm3(vL*11.);
  vec3 stone=mix(vec3(.16,.13,.15),vec3(.38,.31,.3),g); stone=mix(stone*1.25,vec3(.09,.075,.1),vG.y); stone*=.65+.6*f;
  float sun=max(0.,dot(n,uSunDir)); vec3 c=stone*(vec3(1.35,1.15,.95)*sun+uA*.55*max(0.,dot(n,vec3(-.6,.4,.5)))+uB*.4*max(0.,-n.y)+.16);
  float crack=1.-smoothstep(0.,.045,abs(vnoise(vL*3.2+1.7)-.5)); c+=mix(vec3(1.5,.5,.12),vec3(1.7,.1,.06),vG.y)*crack*(vG.x+vG.y*(.9+.4*sin(uTime*5.)));
  c+=mix(uA,vec3(1.,.75,.4),vG.z)*pow(1.-max(0.,dot(n,v)),2.6)*(.35+vG.z*.9); gl_FragColor=vec4(c,1.);` + TAIL;
export const gemFrag = `uniform vec3 uColor; uniform float uTime; varying vec3 vN, vW, vL, vG; void main(){ vec3 n=normalize(cross(dFdx(vW),dFdy(vW))), v=normalize(cameraPosition-vW); float f=abs(dot(n,v)); float s=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.4,.7,.6)))),12.); gl_FragColor=vec4(uColor*(.22+.5*max(0.,n.y)+pow(1.-f,1.4)*1.1)+vec3(.8,1.,1.)*s*2.2,1.);` + TAIL;

export const beamFrag = `uniform vec3 uColor; uniform float uPower; varying vec2 vQ; void main(){ float d=abs(vQ.x-.5)*2.; gl_FragColor=vec4((uColor*pow(1.-d,1.6)*1.8+vec3(1.3)*pow(1.-d,7.))*uPower*(.4+.6*vQ.y),1.);` + TAIL;
export const quadVert = `varying vec2 vQ; void main(){ vQ=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const waveFrag = `uniform vec3 uColor; uniform float uPower; varying vec2 vQ; void main(){ float d=length(vQ-.5)*2.; float r=smoothstep(.84,.96,d)*(1.-smoothstep(.96,1.,d)); gl_FragColor=vec4(uColor*uPower*(r*1.4+.12*(1.-d)*step(d,1.)),1.);` + TAIL;
export const glowFrag = `uniform vec3 uColor; uniform float uPower; varying vec2 vQ; void main(){ float d=length(vQ-.5)*2.; gl_FragColor=vec4(uColor*uPower*pow(max(0.,1.-d),2.4),1.);` + TAIL;
export const sparkVert = `attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uScale; void main(){ vC=aColor; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(aSize*uScale/max(1.,-m.z),1.,uScale*.07); gl_Position=projectionMatrix*m; }`;
export const sparkFrag = `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(vC*pow(1.-d,1.4),1.);` + TAIL;

export const tunnelVert = `attribute float aZ; varying vec2 vQ; varying float vZ; void main(){ vQ=uv; vZ=aZ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const tunnelFrag = NOISE + `uniform vec3 uA, uB; uniform float uTime, uRun, uPower, uKick, uHurt; varying vec2 vQ; varying float vZ;
void main(){ float a=vQ.x, z=vZ*7.-uRun; float s=vnoise(vec3(cos(a*6.2832)*4.,sin(a*6.2832)*4.,z*.55)), l=pow(vnoise(vec3(cos(a*6.2832)*13.,sin(a*6.2832)*13.,z*.14+4.)),3.);
  vec3 c=mix(uA,uB,.5+.5*sin(a*12.566+z*.5+s*3.)); c*=.09+.75*pow(s,2.2)+2.3*l; float ring=pow(max(0.,1.-abs(fract(z*.5)-.5)*7.),2.); c+=vec3(.9,.95,1.)*ring*(.12+.5*uKick); c=mix(c,vec3(1.3,.12,.1)*(s+l),uHurt*.7);
  float far=smoothstep(.45,1.,vZ); c+=mix(vec3(1.),uA,.35)*pow(far,3.)*2.2; gl_FragColor=vec4(c*(.4+.6*uPower),uPower);` + TAIL;
/** The shield: hexagons that light in the column that is hit. */
export const shieldFrag = `uniform vec4 uHit; uniform vec3 uCol; uniform vec2 uGrid; uniform float uTime, uPower; uniform vec3 uColor; varying vec2 vQ;
float hex(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.866)),p.x); }
void main(){ vec2 p=(vQ-.5)*uGrid; vec2 r=vec2(1.,1.732), h=r*.5, a=mod(p,r)-h, b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; float e=smoothstep(.40,.49,hex(g)); vec2 id=p-g;
  float x=(id.x/uGrid.x+.5-uCol.x)/uCol.y, y=id.y/uGrid.y+.5-uCol.z, k=0.; for(int i=0;i<4;i++){ float w=i==0?uHit.x:i==1?uHit.y:i==2?uHit.z:uHit.w; float d=length(vec2((x-float(i))*1.25,y*5.)); k+=max(0.,w)*exp(-d*d*2.2)*(.6+.4*sin(d*9.-uTime*14.)); if(w<0.) k-=0.; }
  float edge=pow(length((vQ-.5)*vec2(1.9,2.)),4.)*.35; gl_FragColor=vec4(uColor*(e*(.05*uPower+k*1.6)+k*.35+edge*.35*uPower),1.);` + TAIL;
export const boltFrag = `uniform float uTime; uniform vec3 uColor; varying vec2 vQ; float h(float n){ return fract(sin(n)*43758.5); } void main(){ vec2 p=vQ*2.-1.; float d=length(p), a=atan(p.y,p.x); float arc=0.; for(int i=0;i<4;i++){ float s=h(float(i)+floor(uTime*14.))*6.283; float w=abs(sin((a-s)*.5)); arc+=smoothstep(.10,.0,w+.03*sin(d*22.+s*9.))*(1.-d); } gl_FragColor=vec4(uColor*(pow(max(0.,1.-d),4.)*3.+arc*1.4)+vec3(1.)*pow(max(0.,1.-d*1.6),6.)*2.,1.);` + TAIL;
/** Cloud decks the ship rises through. */
export const cloudFrag = NOISE + `uniform float uTime, uPower, uSeed; varying vec2 vQ; void main(){ vec2 p=vQ-.5; float n=fbm3(vec3(p*7.,uSeed+uTime*.03)); float a=smoothstep(.42,.72,n)*(1.-smoothstep(.3,.5,length(p)))*uPower; gl_FragColor=vec4(mix(vec3(.95,.5,.4),vec3(1.05,.9,.85),n),a);` + TAIL;
export const groundFrag = NOISE + `varying vec2 vQ; uniform float uTime, uFire; void main(){ vec2 p=(vQ-.5)*60.; float d=length(p), n=fbm3(vec3(p*.7,1.)); vec3 c=mix(vec3(.05,.035,.06),vec3(.14,.08,.09),n); c+=vec3(1.,.5,.2)*exp(-d*.55)*uFire*1.3; vec2 q=abs(fract(p*.5)-.5); float road=1.-smoothstep(.02,.05,min(q.x,q.y)); c+=vec3(1.,.7,.35)*road*.13*step(.3,n); c+=vec3(1.,.75,.4)*step(.985,hash3(vec3(floor(p*3.),2.)))*.8; gl_FragColor=vec4(mix(vec3(.75,.32,.2),c,exp(-d*.06)),1.);` + TAIL;
export const noiseDefine = (software: boolean): Record<string, number> => ({ OCT: software ? 2 : 4 });
