export const pipesShader = `
void pipeSegment(inout float nearest, inout vec3 normal, inout vec2 uv,
                 vec3 eye, vec3 ray, vec3 a, vec3 b, float radius, float offset) {
  vec3 axis = normalize(b-a);
  float lengthOfPipe = length(b-a);
  vec3 origin = eye-a;
  vec3 across = ray-axis*dot(ray,axis);
  vec3 radial = origin-axis*dot(origin,axis);
  float ka = dot(across,across);
  float kb = dot(across,radial);
  float kc = dot(radial,radial)-radius*radius;
  float h = kb*kb-ka*kc;
  if (h >= 0.0 && ka > .00001) {
    float t = (-kb-sqrt(h))/ka;
    vec3 point = origin+t*ray;
    float along = dot(point,axis);
    if (t > 0.0 && t < nearest && along >= 0.0 && along <= lengthOfPipe) {
      nearest = t;
      normal = normalize(point-axis*along);
      vec3 tangent = abs(axis.y)<.9 ? normalize(cross(axis,vec3(0,1,0))) : vec3(1,0,0);
      uv = vec2(offset+along*.7, atan(dot(normal,cross(axis,tangent)),dot(normal,tangent))*.15915+.5);
    }
  }
  for (int end = 0; end < 2; end++) {
    vec3 o = eye-mix(a,b,float(end));
    float d = dot(o,ray);
    float shell = d*d-dot(o,o)+radius*radius;
    if (shell >= 0.0) {
      float t = -d-sqrt(shell);
      if (t > 0.0 && t < nearest) {
        nearest = t;
        normal = normalize(o+t*ray);
        uv = vec2(offset+float(end)*lengthOfPipe*.7+normal.x*.12, atan(normal.z,normal.y)*.15915+.5);
      }
    }
  }
}

const vec3 pipePath[10] = vec3[10](
  vec3(-1.82,-.72,-.85),vec3(-.4,-.72,-.85),vec3(-.4,.65,-.85),
  vec3(-.4,.65,.5),vec3(1.28,.65,.5),vec3(1.28,-.42,.5),
  vec3(1.28,-.42,-.67),vec3(.43,-.42,-.67),vec3(.43,.37,-.67),vec3(-.86,.37,-.67)
);

vec4 paintedPipes(vec2 p) {
  vec3 eye = vec3(0,.12,-5.3);
  vec3 ray = normalize(vec3(p * 1.15,1.43));
  eye.xz = turn(eye.xz,uFlow*.11);
  ray.xz = turn(ray.xz,uFlow*.11);
  float best = 80.0;
  vec3 n = vec3(0);
  vec2 uv = vec2(0);
  int material = 0;
  int pitchClass = 0;
  float opacity = 0.0;
  for (int run = 0; run < 24; run++) {
    vec4 note = uPipes[run];
    if (note.x < .5) break;
    float pitch = mod(note.x - 1.0, 128.0);
    float turnIndex = hash(vec2(note.x, 5.3));
    float track = mod(pitch, 3.0);
    float growth = min(9.0, .15 + note.y * (4.0 + note.w * 6.0));
    float candidate = best;
    vec3 candidateNormal = n;
    vec2 candidateUV = uv;
    vec3 shift = vec3((hash(vec2(note.x, 2.3))-.5)*2.8,
                     clamp((pitch-62.0)*.047,-1.22,1.22),
                     (hash(vec2(note.x, 4.2))-.5)*2.1);
    for (int segment = 0; segment < 9; segment++) {
      float progress = clamp(growth-float(segment),0.0,1.0);
      if (progress < .003) break;
      vec3 a = pipePath[segment], b = mix(a,pipePath[segment+1],progress);
      float angle = floor(turnIndex * 4.0) * 1.570796;
      a.xz = turn(a.xz,angle);
      b.xz = turn(b.xz,angle);
      a *= .64;
      b *= .64;
      pipeSegment(candidate,candidateNormal,candidateUV,eye,ray,a+shift,b+shift,
                  .091+note.w*.062,float(segment)*.41);
    }
    float grain = noise(candidateUV*29.0 + pitch);
    float visible = smoothstep(note.z-.10,note.z+.10,grain) * (1.0-smoothstep(.76,1.0,note.z));
    if (candidate < best && (note.z <= 0.0 || visible > .025)) {
      best = candidate;
      uv = candidateUV;
      n = candidateNormal;
      material = int(track);
      pitchClass = int(mod(pitch, 12.0));
      opacity = note.z <= 0.0 ? 1.0 : visible;
    }
  }
  if (best >= 80.0) return vec4(0);
  vec2 tile = repeatMirror(uv);
  vec3 paint = material == 0 ? texture(uAfter[0],tile).rgb :
    (material == 1 ? texture(uAfter[1],tile).rgb : texture(uAfter[2],tile).rgb);
  vec3 lamp = normalize(vec3(cos(uFlow*.48),1.25,-1.2));
  float gloss = pow(max(0.0,dot(n,normalize(lamp-ray))),19.0);
  float pulse = max(0.0,sin(uv.x*9.0-uFlow*4.0)) * min(uEnergy,1.0);
  vec3 noteTint = uNoteColors[pitchClass];
  paint = mix(paint, noteTint * (.35 + .8 * luminance(paint)), .76);
  vec3 lit = paint*(.43+.62*max(0.0,dot(n,lamp))+.28*pulse) + gloss*.42;
  return vec4(lit,opacity);
}
`;
