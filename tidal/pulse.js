// Crimson Current. Blood supplies the surfaces, model transforms, perspective,
// pressure fronts and capillary excitation. These passes only shade and focus.
import { common, screen } from './shaders.js';

const optics = common + `
uniform vec4 lens;
vec4 project(vec3 p) {
  return vec4(p.xy*lens.xy, p.z*1.002-.14, p.z);
}
vec3 amber() {
  return mix(vec3(1.,.25,.045), vec3(1.,.09,.21), hue);
}
vec3 scatter(vec2 ray, float z) {
  vec2 d=ray-lens.zw;
  float shaft=1./(1.+dot(d,d)*27.);
  float fog=smoothstep(2.,28.,z);
  vec3 haze=vec3(.21,.007,.024)+amber()*(.20+shaft*1.37);
  return fog*fog*(haze+vec3(1.,.63,.29)*sq(shaft)*1.4)*(1.+.45*energy+.32*attack);
}
float defocus(float z){
  return min(1.,.22*smoothstep(7.,21.,z)+smoothstep(.28,1.6,3.0/max(z,.1)-1.));
}
`;

const distanceLight = optics + `
in vec2 uv;
out vec4 frag;
void main(){
  frag=vec4(scatter((uv*2.-1.)/lens.xy,32.),.22);
}`;

const vessel = optics + `
layout(location=0) in vec4 pos;
layout(location=1) in vec4 flux;
layout(location=2) in vec3 normal;
out vec3 point, wallNormal;
out vec2 skin;
out vec3 light;
void main(){
  wallNormal=normalize(normal);
  point=pos.xyz;
  skin=vec2(pos.w, flux.x);
  light=flux.yzw;
  gl_Position=project(point);
}`;

const tissue = optics + `
in vec3 point, wallNormal;
in vec2 skin;
in vec3 light;
out vec4 frag;
// Wrap the tissue coordinates around the lumen, including the noise lattice.
float field(vec2 p, float width) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 a=vec2(mod(i.x,width),i.y), b=vec2(mod(i.x+1.,width),i.y);
  return mix(mix(hash(a),hash(b),f.x),mix(hash(a+vec2(0,1)),hash(b+vec2(0,1)),f.x),f.y);
}
vec2 network(vec2 p,float width){
  vec2 base=floor(p), local=fract(p);
  float first=9., second=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 offset=vec2(x,y), id=base+offset;
    id.x=mod(id.x,width);
    vec2 delta=offset+.12+.76*vec2(hash(id),hash(id+31.7))-local;
    float d=dot(delta,delta);
    second=min(second,max(first,d));
    first=min(first,d);
  }
  return vec2(sqrt(second)-sqrt(first),sqrt(first));
}
void main(){
  vec2 p=skin*vec2(12.,.31);
  float base=field(p,12.);
  float soft=field(p*2.+13.,24.);
  float fine=field(p*7.,84.);
  float grain=field(p*34.,408.);
  vec2 warp=vec2(base,soft)*.93+vec2(fine,field(p*6.+48.,72.))*.17;
  vec2 branch=network(p+warp+grain*.022,12.);
  float vein=branch.x;
  float width=max(.004,.62*fwidth(vein));
  float core=1.-smoothstep(.003,.012+width,vein);
  float glow=exp(-15.*vein);
  float web=network(p*2.+warp*2.8,24.).x;
  float thread=exp(-44.*web);
  float stria=field(p*vec2(16.,3.3)+warp*2.,192.);
  float bumps=base*.3+.28*soft+.2*fine+.18*stria+.04*grain;
  vec3 N=normalize(wallNormal);
  vec3 V=normalize(-point);
  if(dot(N,V)<0.) N=-N;
  vec3 tangent=normalize(dFdx(point)), bitangent=normalize(dFdy(point));
  float relief=bumps+.17*exp(-6.*vein);
  vec2 slope=vec2(dFdx(relief),dFdy(relief))/max(vec2(.001),vec2(length(dFdx(point)),length(dFdy(point))));
  N=normalize(N-.14*(tangent*slope.x+bitangent*slope.y));
  vec3 L=normalize(vec3(-point.xy,5.));
  float grazing=pow(sat(1.-abs(dot(N,V))),3.);
  float glint=pow(sat(dot(reflect(-L,N),V)),13.);
  float pulse=light.x, lane=light.y, chorus=light.z;
  float warm=.89+.21*attack+.16*energy+.13*pressure;
  float lit=.24+1.3*sq(soft)+.54*sat(dot(L,N));
  vec3 c=mix(vec3(.007,.0015,.006),vec3(.23,.006,.019),sq(bumps)*lit);
  c*=.54+grain*.34+fine*.37;
  c+=vec3(.14,.016,.025)*glint*(.09+stria*.44)+vec3(.052,.006,.021)*grazing;
  float power=(.08+.96*sq(base))*(.64+soft)+.38*pulse+lane*.51+chorus*(.2+.59*soft);
  vec3 fire=mix(vec3(.66,.009,.028),amber()*1.74,sat(power*.68));
  c+=fire*power*(core*.92+glow*.42+thread*(.22+.34*chorus));
  c+=vec3(.32,.009,.02)*power*(.01+.21*exp(-5.5*vein));
  c+=vec3(.55,.026,.025)*(pulse*.4+chorus*.056+lane*.11)*(.12+bumps*bumps);
  float pocket=.36+.78*smoothstep(.24,.86,base*.45+.55*soft);
  c*=warm*pocket;
  c+=vec3(.026,.006,.026)*pow(stria,3.)*(1.-base);
  c+=vec3(.78,.14,.061)*pow(sat(1.1*grain*stria),6.)*(.33+power);
  float z=point.z;
  c=mix(c,vec3(0.),smoothstep(16.,31.,z))+scatter(point.xy/z,z);
  frag=vec4(c,defocus(z)+.035);
}`;

const disc = optics + `
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 center;
layout(location=3) in vec4 axisX;
layout(location=4) in vec4 axisY;
layout(location=5) in vec4 axisZ;
out vec3 point, N, local;
flat out vec3 signal;
void main(){
  mat3 model=mat3(axisX.xyz,axisY.xyz,axisZ.xyz);
  point=center.xyz+center.w*model*vertex;
  local=vertex;
  N=model*(normal/vec3(dot(axisX.xyz,axisX.xyz),dot(axisY.xyz,axisY.xyz),1.));
  signal=vec3(axisX.w,axisY.w,axisZ.w);
  gl_Position=project(point);
}`;

const membrane = optics + `
in vec3 point, N, local;
flat in vec3 signal;
out vec4 frag;
void main(){
  vec3 V=normalize(-point);
  vec3 n=normalize(N);
  vec3 key=normalize(vec3(-.82,.93,-.14));
  vec3 sun=normalize(vec3(lens.zw-point.xy*.14,1.));
  vec3 fill=normalize(vec3(.7,-.44,-.23));
  float edge=pow(1.-sat(dot(n,V)),2.8);
  float r=length(local.xy);
  float basin=1.-smoothstep(.12,.72,r);
  vec2 st=local.xy+local.z*vec2(.43,.61)+signal.x;
  float fine=noise(st*110.);
  float tissue=.52*noise(st*7.)+.28*noise(st*27.)+.20*fine;
  float diffuse=sq(sat(.35+.65*dot(n,key)));
  float bounce=sq(sat(.5+.5*dot(n,fill)));
  float transmission=sq(sat(.48+.52*dot(n,sun)));
  float pulse=signal.y+signal.z+.71*attack+.24*energy;
  float keyLight=pow(sat(dot(n,normalize(V+key))),26.);
  float wet=pow(sat(dot(n,normalize(V+key))),110.);
  float highlight=pow(sat(dot(n,normalize(V+fill))),36.);
  float sheen=pow(sat(dot(reflect(-V,n),sun)),6.);
  vec3 skin=mix(vec3(.21,.0018,.009),vec3(.54,.009,.026),tissue);
  vec3 c=skin*(.084+2.31*diffuse+.3*bounce+.12*pulse);
  c+=vec3(.84,.028,.008)*transmission;
  c*=1.-basin*(.78-.23*diffuse);
  c+=vec3(.15,.005,.009)*sq(r)*(.22+signal.y);
  c+=vec3(.96,.56,.57)*(keyLight*.32+wet*.43)*(.49+fine*.8);
  c+=vec3(.41,.19,.55)*highlight*(.19+fine*.21);
  float rim=pow(sat(.5+.5*dot(n,normalize(vec3(.59,.62,.4)))),4.);
  c+=vec3(.63,.12,.13)*rim*(.41+.9*edge);
  c+=vec3(.034,.003,.014)*(1.-diffuse)*(1.-basin);
  c+=vec3(1.,.094,.041)*(sheen*.81+edge*.38)*(.4+tissue);
  c+=amber()*(.46+1.35*signal.z+.42*pressure+.65*pulse)*edge*(.32+rim+1.23*transmission);
  c*=.66+.46*tissue+.1*energy;
  c*=.74+.37*smoothstep(-.62,.55,local.y*signal.x+local.x);
  c+=vec3(.009,.0035,.01);
  float z=point.z;
  c*=1.-smoothstep(6.,28.,z);
  c+=scatter(point.xy/z,z)*smoothstep(4.,27.,z);
  frag=vec4(c,defocus(z));
}`;

const plasma = optics + `
layout(location=0) in vec4 mote;
uniform float height;
out vec3 color;
out float blur;
void main(){
  gl_Position=project(mote.xyz);
  float z=max(.12,mote.z);
  float rare=pow(mote.w,13.);
  blur=defocus(z);
  float radius=.01+.037*rare+.016*treble;
  gl_PointSize=clamp(height*(lens.y*radius/z+.034*blur),1.,90.);
  color=mix(vec3(1.,.13,.025),vec3(1.,.68,.32),rare)*(.11+2.6*rare);
  color*=(1.+treble*3.+.53*beat+.7*ripple+pressure)*smoothstep(.05,.66,z)*(1.-smoothstep(10.,24.,z));
}`;

const bokeh = `#version 300 es
precision highp float;
in vec3 color;
in float blur;
out vec4 frag;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  float center=exp(-10.*d)+.09*exp(-3.*d);
  float disk=(1.-smoothstep(.66,.93,d))*(.022+.046*d);
  frag=vec4(color*mix(center,disk,smoothstep(.0,.72,blur)),0.);
}`;

export const composite = common + `
in vec2 uv;
uniform sampler2D image, fine, mediumGlow, wide;
out vec4 frag;
void main(){
  vec4 c=texture(image,uv);
  vec2 pixel=1./vec2(textureSize(image,0));
  if(c.a>.04){
    // Nine-tap lens disk. The scene's alpha stores the circle of confusion.
    vec2 radius=pixel*clamp(c.a*.009/pixel.y,.32,12.);
    vec2 dir=vec2(.89,.46);
    vec3 sum=c.rgb;
    for(int i=0;i<8;i++){
      sum+=texture(image,uv+dir*radius*sqrt((float(i)+.6)*.125)).rgb;
      dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
    }
    c.rgb=sum/9.;
  }
  else {
    // Smooth single-pixel silhouettes while keeping in-focus textures sharp.
    vec3 h=texture(image,uv+vec2(pixel.x,0.)).rgb+texture(image,uv-vec2(pixel.x,0.)).rgb;
    vec3 v=texture(image,uv+vec2(0.,pixel.y)).rgb+texture(image,uv-vec2(0.,pixel.y)).rgb;
    vec3 delta=(h+v)*.25-c.rgb;
    c.rgb+=delta*(.44*smoothstep(.06,.32,length(delta)));
  }
  vec3 halo=.15*texture(fine,uv).rgb+.14*texture(mediumGlow,uv).rgb+.21*texture(wide,uv).rgb;
  vec3 col=c.rgb+halo*(.68+.18*attack);
  col*=1.-1.32*dot(uv-.5,uv-.5);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  col=pow(max(vec3(0.),col),vec3(.4545));
  col+=(hash(gl_FragCoord.xy)-.5)*.016;
  frag=vec4(col,1.);
}`;

export function setup({ gl, engine, program, array, buffer, attribute }) {
  function material(vertex, fragment) {
    const p = program(vertex, fragment);
    const lens = p.loc('lens');
    return () => { p.use(); gl.uniform4fv(lens, engine.camera); };
  }
  const background = material(screen, distanceLight);
  const wall = material(vessel, tissue);
  const cell = material(disc, membrane);
  const dust = program(plasma, bokeh);
  const lens = dust.loc('lens'), size = dust.loc('height');
  const tube = array();
  const updateWall = buffer(engine.wall);
  attribute(0, 4, 11, 0);
  attribute(1, 4, 11, 4);
  attribute(2, 3, 11, 8);
  buffer(engine.wallIds, true);
  const discs = array();
  buffer(engine.cell)();
  attribute(0, 3, 6, 0);
  attribute(1, 3, 6, 3);
  buffer(engine.cellIds, true);
  const updateCells = buffer(engine.instances);
  for (let i = 0; i < 4; i++) attribute(i + 2, 4, 16, i * 4, 1);
  const particles = array();
  const updateMotes = buffer(engine.motes);
  attribute(0, 4, 4, 0);
  return function draw(width, height, motes) {
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    background();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    wall();
    gl.bindVertexArray(tube);
    updateWall();
    gl.drawElements(gl.TRIANGLE_STRIP, engine.wallIds.length, gl.UNSIGNED_INT, 0);
    cell();
    gl.bindVertexArray(discs);
    updateCells();
    gl.drawElementsInstanced(gl.TRIANGLE_STRIP, engine.cellIds.length, gl.UNSIGNED_INT, 0, engine.instances.length / 16);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    dust.use();
    gl.uniform4fv(lens, engine.camera);
    gl.uniform1f(size, height);
    gl.bindVertexArray(particles);
    updateMotes(motes * 4);
    gl.drawArrays(gl.POINTS, 0, motes);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
  };
}
