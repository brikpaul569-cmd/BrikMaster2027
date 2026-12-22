/**
 * GLSL for the interactive Brik.
 *
 * Brik is a parametric surface `S(angle, height)`. The clay body, the dot cloud
 * and the lighting all read that one function, so they always agree. `uM` is
 * the master/original split, `uN` the audio level (0 to 1) and `uT` the time.
 */

export const SURFACE = /* glsl */ `
uniform float uT,uM,uN,uAmp,uScan,uVuelo,uPliegue,uBorde,uFilo;
uniform vec2 uRaton;
uniform vec4 uCaja;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float n(vec2 p){vec2 i=floor(p),f=fract(p);
f=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
}
float borde(float y){return mix(-.14,1.14,uM)+(n(vec2(y*9.,uT*.35))-.5)*.07;
}
float punta(float a){float c=.5+.5*cos(a*11.);
float z=1.-abs(fract(a*11./6.2831853)-.5)*2.;
z=1.-z;
return mix(pow(c,.72),abs(1.-2.*fract(a*11./6.2831853)),uFilo);
}
// a = angle (0 faces the viewer), v = 0 crown, 1 hem, 1.3 inside the hem
vec3 S(float a,float v){
float q=min(v/.36,1.)*1.5707963,u=clamp((v-1.)/.3,0.,1.),t=clamp((v-.36)/.64,0.,1.)-max(0.,u-.25)*.62;
float r=.312*sin(q)*(1.+.05*t),y=.5-.345*(1.-cos(q))-t*.50;
float p=punta(a),f=smoothstep(.30,1.,t);
r*=1.+uVuelo*pow(t,2.4)+uPliegue*f*(p*2.-1.);
r*=1.+.022*f*sin(a*3.+uT*2.1)+uN*uAmp*(.05*f+.018);
y-=(uBorde*(p-.5)+.016*sin(a*2.+1.))*smoothstep(.45,1.,t)*(1.+uN*uAmp*.5);
float g=min(u*4.,1.)*3.1415927;
r-=.036*(1.-cos(g))*.5+.05*u*u;
y-=.020*sin(g);
vec3 o=vec3(sin(a)*r,y,cos(a)*r*.86);
o.x+=t*t*.035*sin(uT*1.25)-uRaton.x*.05*t*t;
o.z-=t*t*.03*(1.+sin(uT*.9));
return o;
}
vec3 N(float a,float v,vec3 p){float e=.012;
vec3 A=S(a+e,v)-S(a-e,v),B=S(a,v+e)-S(a,max(v-e,.0005));
return normalize(cross(B,A));
}
float lado(vec4 w){return (w.x-uCaja.x)/uCaja.z+.5;
}
`;

export const CLAY = /* glsl */ `
uniform vec3 uCol;
uniform float uNegro,uContorno,uGrano,uOp,uDim;
vec3 arcilla(vec3 N,vec3 V,float so){
vec3 L=normalize(vec3(-.45+uRaton.x*.5,.62+uRaton.y*.35,.72));
float d=clamp(dot(N,L)*.62+.38,0.,1.),f=pow(1.-clamp(dot(N,V),0.,1.),2.6);
vec3 base=mix(vec3(.815,.695,.565),vec3(.150,.135,.125),max(uNegro,uContorno));
vec3 c=base*mix(vec3(.30,.235,.21),vec3(1.09,1.07,1.04),d*d*(3.-2.*d))*so;
c+=pow(max(dot(reflect(-L,N),V),0.),14.)*mix(.05,.085,uNegro);
float lad=smoothstep(-.2,.9,dot(N,normalize(vec3(.9,.15,.1)))),liz=smoothstep(-.1,.9,dot(N,normalize(vec3(-.8,.5,.2))));
c+=f*(uCol*(.35+.65*lad)+vec3(1.,.84,.62)*.45*liz)*mix(.42,.95,max(uNegro,uContorno))*(1.+uN*1.1);
return mix(c,vec3(.045,.038,.034)+uCol*pow(f,.62)*1.25,uContorno);
}
`;

export const BODY_VERTEX = /* glsl */ `
${SURFACE}varying vec3 vN,vP;
varying vec2 vO;
varying float vX,vV,vS;
void main(){float a=position.x,v=position.y;
vec3 p=S(a,v);
vN=normalize(mat3(modelMatrix)*N(a,v,p));
vec4 w=modelMatrix*vec4(p,1.);
vP=w.xyz;
vO=p.xy;
vX=lado(w);
vV=v;
vS=p.z;
gl_Position=projectionMatrix*viewMatrix*w;
}
`;

export const BODY_FRAGMENT = /* glsl */ `
${SURFACE}${CLAY}uniform sampler2D tCara;
uniform float uOjo;
varying vec3 vN,vP;
varying vec2 vO;
varying float vX,vV,vS;
float tr(vec2 o){vec2 q=o-uRaton*vec2(.016,.012);
vec2 e=q;
e.y=.135+(q.y-.135)/max(uOjo,.07);
if(abs(q.y-.135)>.1)e=q;
return max(texture2D(tCara,vec2(e.x/.8+.5,(e.y-(-.3))/.8)).r,texture2D(tCara,vec2(q.x/.8+.5,(q.y+.3)/.8)).g);
}
void main(){
vec3 n1=normalize(vN),V=normalize(cameraPosition-vP);
bool dentro=vV>1.12||dot(n1,V)<-.05;
float g=n(vO*vec2(420.,380.))-.5;
n1=normalize(n1+g*.05);
float so=1.-.42*smoothstep(.72,1.,vV)*(1.-smoothstep(.0,.35,abs(dot(n1,V))));
vec3 col=arcilla(n1,V,so);
if(dentro)col=mix(vec3(.16,.10,.07),vec3(.03),max(uNegro,uContorno))*(.7+uN*.6);
col*=1.+g*.05;
if(vS>.02&&!dentro){float k=tr(vO),b=tr(vO+vec2(-.007,.008));
vec3 tinta=mix(vec3(.085,.075,.07),vec3(1.,.90,.76),max(uNegro,uContorno));
col+=clamp(b-k,0.,1.)*vec3(.34,.27,.20)*(1.-uNegro*.75)*(1.-uContorno);
col=mix(col,tinta+(1.-max(uNegro,uContorno))*pow(max(dot(reflect(-normalize(vec3(-.45,.8,.7)),n1),V),0.),22.)*.35,smoothstep(.35,.65,k));
}
col+=(h(floor(gl_FragCoord.xy*.7)+floor(uT*14.))-.5)*uGrano;
float s=1.-smoothstep(0.,.03,abs(vO.y+.5-uScan));
col+=vec3(.43,.95,.9)*s*.7;
float b=borde(vO.y),al=smoothstep(b+.006,b-.006,vX);
col+=vec3(.43,.95,.9)*smoothstep(.020,0.,b-vX)*.65;
if(al<.01)discard;
gl_FragColor=vec4(col*uDim,al*uOp);
}
`;

export const DOTS_VERTEX = /* glsl */ `
${SURFACE}attribute vec3 aAz;
uniform sampler2D tCara;
uniform float uEnt,uPx,uNegro,uContorno;
varying vec4 c;
void main(){float a=position.x,v=position.y;
vec3 p=S(a,v),nn=normalize(mat3(modelMatrix)*N(a,v,p));
vec4 w0=modelMatrix*vec4(p,1.);
vec3 V=normalize(cameraPosition-w0.xyz);
float fr=dot(nn,V),x=lado(w0),b=borde(p.y),lejos=smoothstep(b,b+.8,x);
vec2 o=p.xy;
float l=clamp(dot(nn,normalize(vec3(-.45,.62,.72)))*.62+.38,0.,1.);
vec2 k=texture2D(tCara,vec2(p.x/.8+.5,(p.y+.3)/.8)).rg;
float ojo=p.z>.02?max(k.r,k.g):0.;
vec3 f=vec3(n(o*5.+uT*.22)-.5,n(o*5.+9.+uT*.2)-.5,n(o*4.+3.-uT*.2)-.5);
float sal=pow(aAz.x,6.);
p+=(f*.055+(aAz-.5)*.02+(aAz.yzx-.5)*sal*vec3(.6,.5,.6))*lejos*(1.+uN*2.2);
p=mix(p+(aAz-.5)*vec3(2.6,1.9,1.6),p,smoothstep(0.,1.,clamp(uEnt*1.7-aAz.y*.7,0.,1.)));
float s=1.-smoothstep(0.,.05,abs(o.y+.5-uScan)),cerca=smoothstep(.15,0.,x-b);
gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.);
vec3 col=mix(vec3(.52,.42,.32),vec3(1.,.87,.70),l);
col=mix(col,vec3(.43,.95,.9),max(cerca,s));
c=vec4(col,smoothstep(b-.012,b+.004,x)*mix(.22,1.,l)*smoothstep(-.05,.3,fr)*(1.-ojo*.96)*smoothstep(0.,.25,uEnt));
gl_PointSize=uPx*mix(.32,.92,l)*(1.+s*.8+cerca*.3+uN*.35);
}
`;

export const DOTS_FRAGMENT = /* glsl */ `
uniform float uOp;
varying vec4 c;
void main(){float d=length(gl_PointCoord-.5);
float a=smoothstep(.5,.34,d)*c.a*uOp;
if(a<.01)discard;
gl_FragColor=vec4(c.rgb,a);
}
`;

export const PROP_VERTEX = /* glsl */ `
varying vec3 vN,vP;
void main(){vN=normalize(mat3(modelMatrix)*normal);
vec4 w=modelMatrix*vec4(position,1.);
vP=w.xyz;
gl_Position=projectionMatrix*viewMatrix*w;
}
`;

export const PROP_FRAGMENT = /* glsl */ `
uniform float uN;
uniform vec2 uRaton;
${CLAY}varying vec3 vN,vP;
void main(){gl_FragColor=vec4(arcilla(normalize(vN),normalize(cameraPosition-vP),1.)*uDim,uOp);
}
`;

export const PLANE_VERTEX = /* glsl */ `
varying vec2 v;
void main(){v=uv;
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;

export const WAVE_FRAGMENT = /* glsl */ `
${SURFACE}uniform float uOp,uHero;
uniform vec3 uCol;
uniform sampler2D tOnda;
varying vec2 v;
void main(){float x=v.x,f=smoothstep(.05,.27,x)*smoothstep(.97,.75,x);
float lado2=(x-.5)*1.5/.92+.5;
float crudo=smoothstep(uM-.05,uM+.05,lado2);
float real=(texture2D(tOnda,vec2(x*.8+.1,.5)).r-.502)*2.4;
float idle=sin(x*22.-uT*1.6)*.16*(.6+.4*sin(x*7.+uT*.7));
float y=mix(idle,real,smoothstep(0.,.06,uN))*f;
y+=crudo*(n(vec2(x*150.,uT*6.))-.5)*.34*f*(.35+abs(y)*2.);
float d=abs((v.y-.5)*2.-y),w=fwidth(v.y)*2.;
float a=smoothstep(w*2.2,w*.6,d)+exp(-d*26.)*.35*(1.-crudo);
vec3 k=mix(vec3(.55,.96,.92),vec3(.86,.70,.52),crudo);
gl_FragColor=vec4(k,a*f*uOp*uHero*mix(.85,.6,crudo));
}
`;

export const FLOOR_FRAGMENT = /* glsl */ `
${SURFACE}uniform float uOp,uHero;
uniform vec3 uCol;
uniform sampler2D tOnda;
varying vec2 v;
void main(){vec2 p=(v-.5)*2.;
float a=length(p*vec2(1.5,2.3));
float f=smoothstep(1.,.5,abs(p.x))*smoothstep(1.,.5,abs(p.y));
vec3 k=mix(vec3(.95,.55,.24),uCol,.45)*exp(-a*a*3.6)*(.30+uN*.55)*f;
k+=(h(gl_FragCoord.xy)-.5)*.012*f;
float o=max(k.r,max(k.g,k.b));
gl_FragColor=vec4(k/max(o,.001),o*uOp);
}
`;

export const HALO_FRAGMENT = /* glsl */ `
${SURFACE}uniform float uOp,uHero;
uniform vec3 uCol;
uniform sampler2D tOnda;
varying vec2 v;
void main(){vec2 p=(v-.5)*2.;
float a=length(p);
float f=smoothstep(1.,.0,a);
vec3 k=mix(vec3(.80,.46,.22),uCol,.35)*f*f*(.16+uN*.12);
k+=(h(gl_FragCoord.xy)-.5)*.010*f;
float o=max(k.r,max(k.g,k.b));
gl_FragColor=vec4(k/max(o,.001),max(o,0.)*uOp);
}
`;

export const BOKEH_VERTEX = /* glsl */ `
uniform float uPx,uT;
varying float k;
void main(){k=.45+.55*fract(position.x*13.7);
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
gl_PointSize=uPx*(5.+k*8.);
k*=.8+.2*sin(uT*.8+position.x*9.);
}
`;

export const BOKEH_FRAGMENT = /* glsl */ `
uniform float uOp,uN;
varying float k;
void main(){float d=length(gl_PointCoord-.5);
float a=smoothstep(.5,.40,d)*(.7+.6*smoothstep(.25,.45,d));
gl_FragColor=vec4(mix(vec3(1.,.52,.22),vec3(1.,.80,.55),k),a*k*.11*(1.+uN*1.5)*uOp);
}
`;

export const RIBBON_FRAGMENT = /* glsl */ `
uniform float uT,uN,uNegro,uDim,uOp;
varying vec2 v;
void main(){float f=sin(v.x*3.14159);
float y=sin(v.x*21.-uT*2.2)*f*f*(.42+uN*.4)*(.65+.35*sin(v.x*6.+uT*.6));
float d=abs((v.y-.5)*2.-y)/fwidth(v.y)*.5;
float a=smoothstep(1.9,.5,d)*smoothstep(0.,.18,v.x)*smoothstep(1.,.82,v.x);
gl_FragColor=vec4(mix(vec3(.85,.70,.53)*uDim*1.1,vec3(.09,.07,.055),uNegro),a*uOp);
}
`;
