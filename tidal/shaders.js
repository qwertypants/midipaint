// Light, surface detail and optics. No independent shader clock or MIDI animation.
export const common = `#version 300 es
precision highp float;
uniform vec4 ocean[4];
#define time ocean[0].x
#define attack ocean[0].y
#define bass ocean[0].z
#define treble ocean[0].w
#define energy ocean[1].x
#define bend ocean[1].y
#define turbulence ocean[1].z
#define hue ocean[1].w
#define pan ocean[2].x
#define beat ocean[2].y
#define ripple ocean[2].z
#define swarm ocean[2].w
#define current ocean[3].x
#define cycle ocean[3].y
#define wave ocean[3].z
#define pressure ocean[3].w
const float TAU=6.28318530718;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 spectrum(float angle){
  return .53+.47*cos(angle+vec3(0.,-2.0944,2.0944));
}
`;

export const screen = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

export const sea = common + `
in vec2 uv;
out vec4 frag;
uniform vec4 camera;
uniform float aspect;
void main(){
  vec2 p=(uv-.5)*vec2(aspect,1.);
  vec2 d=p-vec2(-.24*min(aspect,1.6)+.06*current, .81);
  float slope=d.x/(-d.y+.001);
  float z=uv.y;
  float f=time*.063;
  float shaft=noise(vec2(slope*13.+f,f*.53));
  float strands=noise(vec2(slope*56.-f, f*.74));
  float sun=exp(-1.8*abs(slope))*(.22+1.2*shaft*shaft+.36*strands);
  float depth=exp(4.35*(z-1.));
  vec3 water=mix(vec3(.0005,.002,.010),vec3(.002,.042,.085),z*z);
  vec3 light=mix(vec3(.033,.63,.86),spectrum(3.6+hue*TAU)*.73,hue*.69);
  water+=light*sun*(.086+.36*depth)*z*z;
  float haze=noise(p*vec2(3.,4.)+vec2(f,0.));
  water+=vec3(.032,.006,.075)*sq(haze)*smoothstep(-.2,.61,p.x);
  vec2 local=p-camera.xy;
  float r=length(local);
  float shock=exp(-abs(r-wave*.91)*42.)*sat(1.-wave);
  water+=vec3(.04,.45,.56)*shock*.54;
  water+=vec3(.075,.16,.35)*exp(-r*4.)*(.35+.42*energy+.26*attack+.18*beat);
  water+=light*.042*ripple*sq(1.-z)*(.48+.52*strands);
  // Refracted sky seen through folds at the waterline.
  vec2 surf=vec2(slope*5.,1.8/(1.13-z));
  float ridges=noise(surf*vec2(4.,2.)+f)+.48*noise(surf*vec2(10.,7.)-f)-.75;
  water+=light*pow(1.-sat(abs(ridges)*2.25),4.)*depth*depth*sun*.28;
  frag=vec4(water,1.);
}`;

const projection = `
layout(location=5) in vec4 camera;
layout(location=6) in vec4 rotation;
layout(location=7) in vec4 optics;
vec3 project(vec3 position){
  vec3 q=position;
  q.xy*=vec2(optics.x,1./optics.x);
  q.yz=mat2(rotation.w,rotation.z,-rotation.z,rotation.w)*q.yz;
  q.xy=mat2(rotation.y,-rotation.x,rotation.x,rotation.y)*q.xy;
  float w=1.-.13*q.z;
  vec2 xy=camera.xy*w+q.xy*camera.z;
  gl_Position=vec4(2.*xy/vec2(optics.w,1.),-q.z*.2,w);
  return q;
}`;

export const body = common + projection + `
layout(location=0) in vec3 position;
layout(location=1) in vec2 coord;
layout(location=2) in float material;
layout(location=3) in vec3 emission;
layout(location=4) in float detail;
out vec2 uv;
out vec3 point;
out vec3 lamp;
out float seed;
flat out vec4 appearance;
flat out float kind;
void main(){
  vec3 q=project(position);
  uv=coord;
  seed=detail;
  point=q;
  lamp=emission;
  appearance=vec4(camera.w,optics.yz,camera.z);
  kind=material;
}`;

export const tissue = common + `
in vec2 uv;
in vec3 point;
in vec3 lamp;
in float seed;
flat in vec4 appearance;
flat in float kind;
out vec4 frag;
const vec3 ice=vec3(.064,1.04,1.56);
const vec3 rose=vec3(1.37,.077,.21);
const vec3 opal=vec3(1.45,.49,.23);
const vec3 lilac=vec3(.36,.103,1.22);
float line(float x, float width){
  return 1.-smoothstep(width,width+max(.002,fwidth(x)*.85),abs(x));
}
float bead(vec2 p,float density){
  vec2 tile=floor(p);
  vec2 off=fract(p)-.5;
  float seed1=hash(tile);
  off+=.52*(vec2(seed1,hash(tile+51.))-.5);
  float radius=.05+.13*seed1;
  float aa=clamp(length(fwidth(p))*.47,.015,.72);
  return (1.-smoothstep(radius*.5,radius+aa,length(off)))*step(1.-density,seed1)*min(1.,.24/aa);
}
void main(){
  float u=uv.x, v=uv.y;
  float t=time*.63;
  float swarmLight=appearance.z;
  float depth=clamp(.58+.42*point.z,.14,1.);
  float spin=hue*TAU+appearance.y;
  vec3 accent=mix(ice,spectrum(spin+3.4)*1.2,min(1.,hue+step(.01,appearance.y)*.76));
  vec3 flame=mix(rose,spectrum(spin+.17)*1.45,min(1.,hue+.39*swarmLight));
  vec3 color;
  float alpha;
  float electricity=1.+pressure*.21+attack*.14+swarmLight*.42;
  if(kind<.5){
    // Front and rear membranes scatter separately. Material space follows
    // the actual pleats, including when the animal contracts.
    vec3 n=normalize(cross(dFdx(point),dFdy(point)));
    vec3 eye=normalize(vec3(0.,0.,7.69)-point);
    float rim=1.-abs(dot(n,eye));
    float fresnel=rim*rim;
    vec3 halfV=normalize(normalize(vec3(-.59,.81,.42))+eye);
    float spec=pow(abs(dot(n,halfV)),38.);
    float a=u*TAU;
    float r1=noise(vec2(u*54.,v*9.+t*.2));
    float r2=noise(vec2(u*123.,v*26.-t*.1));
    float r3=noise(vec2(u*253.,v*120.));
    float fold=u*16.+.037*sin(v*13.+t+a*4.)+.032*(r1-.5);
    float rib=abs(fract(fold+.5)-.5);
    float mid=abs(fract(fold)-.5);
    float hem=v+.015*sin(a*32.+t)+.012*sin(a*16.+.8)+.009*r2;
    float lower=smoothstep(.58,1.,v);
    float tissue1=.5+.5*cos(fold*TAU);
    float soft=exp(-rib*13.);
    // Fine branching veins divide from the radial canals.
    float fork=abs(rib-.029*sin(v*29.+a*2.)-.014*(r2-.5));
    float vein=line(fork,.009)+.64*line(mid,.004);
    float branch=fract(v*7.+r1*.12+.17*cos(a*4.))-.5;
    float split=rib-.66*branch*branch-.1*branch-.024*r2;
    vein+=.68*line(split,.004)*smoothstep(.13,.58,v);
    float branches=line(abs(split)-.039-.029*r2,.002)*.48;
    float dots=bead(vec2(u*108.,v*46.),.41)*(.24+.86*lower);
    dots+=bead(vec2(u*43.,v*24.),.37)*(.37+.4*soft);
    float silk=smoothstep(.86,.99,hem);
    float lace=line(hem-.979,.005)+.62*line(hem-.938,.002)+.42*line(hem-.90,.002);
    float pearl=bead(vec2(u*176.,hem*57.),.62)*silk;
    float run=exp(-sq((v-.5-.47*sin(cycle-a*3.))/.118));
    vec3 sheen=mix(accent,lilac,.43+.4*sin(a*3.+t+v*4.));
    vec3 warms=mix(flame,opal,.5+.45*sin(a*5.+t*.56));
    vec3 glass=mix(vec3(.009,.066,.144),vec3(.18,.025,.135),tissue1*.76+r1*.21);
    color=glass*(.46+1.23*r1+.41*r2+.24*r3);
    color+=sheen*(.018+.083*soft+.045*tissue1+.13*run*soft);
    color+=warms*(.024+.048*r2+.19*soft)*lower;
    color+=mix(sheen,warms,lower)*(.46*vein+.22*branches)*(.46+.65*r1+.44*run);
    color+=mix(opal,ice,r2)*(dots*1.28+pearl*2.4);
    color+=mix(warms,sheen,.34+.31*sin(a*5.))*(.64*lace+.45*silk);
    color+=sheen*(1.73*fresnel+.36*pow(rim,6.))*(.53+r3*.63);
    color+=vec3(.44,.86,.98)*spec*(.47+r2+.27*r3);
    color*=.39;
    color+=accent*(fresnel*.32+pearl*.83)+mix(opal,ice,r1)*.64*dots;
    color+=lamp*(.61+1.04*soft+1.32*vein+1.55*silk);
    color*=1.-.22*sat(dot(lamp,vec3(.67)));
    alpha=.42+.32*fresnel+.11*silk+.10*soft+.09*lower;
    if(gl_FrontFacing){ color*=.32; alpha*=.62; }
  }else if(kind<1.5){
    float rib=abs(sin(u*TAU*8.));
    float buds=bead(vec2(u*54.,v*29.),.63);
    float flameFront=.5+.5*cos(v*17.-cycle*1.7+sin(u*TAU*4.));
    float seedLight=pow(1.-rib,4.)+buds+flameFront*.23;
    color=mix(flame,opal,flameFront)*(.036+seedLight*.34)*(1.+.53*energy);
    color+=accent*.068*sq(1.-v)+lamp*.24;
    alpha=.31;
  }else if(kind<2.5){
    vec3 n=normalize(cross(dFdx(point),dFdy(point)));
    float fiber=.5+.5*cos(27.*u+2.*sin(v*43.+u*6.)+seed);
    float pores=noise(vec2(u*9.+seed,v*88.));
    float edge=smoothstep(.72,.99,abs(u)+.1*pores);
    float sheen=pow(1.-abs(n.z),2.);
    float dots=bead(vec2(u*14.,v*96.+seed),.47);
    float ridges=sq(.5+.5*cos(v*239.+u*9.+pores*1.8));
    vec3 tint=mix(lilac,accent,.47+.42*sin(seed+v*5.+t));
    color=mix(tint,mix(flame,opal,pores),edge)*(.042+.039*fiber+.116*sheen+.15*edge+.052*ridges+.18*dots);
    color+=mix(flame,opal,pores)*line(abs(u)-.96,.019)*(.31+.56*dots);
    color+=lamp*(.14+.45*edge);
    color*=.78+.36*pores;
    alpha=.38+.15*edge;
  }else{
    float broad=1.-step(.5,mod(seed,9.));
    float strands=.5+.5*cos(u*9.+sin(v*44.+seed)*.75);
    float thread=pow(1.-abs(u),.75);
    float k=fract(seed*.618);
    vec3 tint=mix(accent,lilac,.24+.34*sin(seed+v*4.));
    tint=mix(tint,opal,step(.7,k)*.71);
    float signal=pow(.5+.5*cos(v*23.-cycle*2.3+seed),12.);
    float pearls=pow(.5+.5*cos(v*186.+seed),6.)*signal;
    color=tint*(.16+.28*strands*broad+.40*signal+.77*pearls)*(1.-.54*v);
    color+=lamp*(1.+signal);
    color*=thread*(1.-smoothstep(.83,1.,v));
    alpha=thread*.32;
  }
  color*=electricity*(.37+.77*depth);
  if(appearance.y>0.){
    color=mix(color,vec3(.005,.18,.32)*length(color),.52-.42*appearance.x);
    color*=.32+.63*appearance.x;
    color+=accent*swarmLight*.15*step(kind,.9)*(.25+v);
  }
  frag=vec4(color*appearance.x,alpha*appearance.x);
}`;

export const cells = common + projection + `
layout(location=0) in vec4 cell;
layout(location=1) in vec4 tint;
uniform float height;
out vec4 light;
void main(){
  vec3 q=project(cell.xyz);
  gl_PointSize=clamp(height*camera.z*cell.w/gl_Position.w,1.,64.);
  light=tint;
}`;
export const sparkle = `#version 300 es
precision highp float;
in vec4 light;
out vec4 frag;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r2=dot(p,p);
  float core=exp(-26.*r2);
  float halo=exp(-4.5*r2);
  float glint=exp(-34.*min(abs(p.x),abs(p.y))-4.*r2);
  frag=vec4(light.a*(light.rgb*(3.*core+.66*halo+1.2*glint)+.46*core),0.);
}`;

export const mote = common + `
layout(location=0) in vec4 grain;
uniform float height;
out vec4 light;
void main(){
  float d=grain.z, s=grain.w;
  gl_Position=vec4(grain.xy*2.,0.,1.);
  float near=smoothstep(.94,1.,d);
  float rare=pow(s,14.);
  gl_PointSize=clamp(height*(.00058+d*d*.0014+rare*.002+near*near*rare*.025),1.,46.);
  float pulse=sq(.52+.48*sin(time*(.81+d)+s*129.));
  vec3 c=mix(vec3(.25,.75,1.),vec3(1.,.53,.42),step(.89,fract(s*13.3)));
  float strength=(.014+.085*d*d+.71*rare)*(.22+.8*pulse);
  light=vec4(c*strength*(1.+treble*5.+.61*energy+beat*.48)*(1.-.87*near),near);
}`;
export const plankton = `#version 300 es
precision highp float;
in vec4 light;
out vec4 frag;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  float a=max(0.,1.-d);
  frag=vec4(light.rgb*(a*a+.48*light.a*smoothstep(.84,.95,d)*step(d,1.)),0.);
}`;

export const blur = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image;
uniform vec2 offset;
uniform float gate;
out vec4 frag;
void main(){
  vec3 c=texture(image,uv).rgb*4.;
  c+=texture(image,uv+offset).rgb+texture(image,uv-offset).rgb;
  c+=texture(image,uv+vec2(offset.x,-offset.y)).rgb+texture(image,uv+vec2(-offset.x,offset.y)).rgb;
  c*=.125;
  frag=vec4(max(vec3(0.),c-gate),1.);
}`;
export const composite = common + `
in vec2 uv;
uniform sampler2D image, fine, mediumGlow, wide;
out vec4 frag;
void main(){
  vec3 c=texture(image,uv).rgb;
  vec3 glow=texture(fine,uv).rgb*.24+texture(mediumGlow,uv).rgb*.28+texture(wide,uv).rgb*.39;
  c+=glow*(.82+attack*.27);
  c*=1.-.29*dot(uv-.5,uv-.5);
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=pow(max(vec3(0.),c),vec3(.4545));
  c+=(hash(gl_FragCoord.xy)-.5)*.011;
  frag=vec4(c,1.);
}`;
