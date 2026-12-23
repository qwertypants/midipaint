export const wormholeShader = `
vec4 paintedWormhole(vec2 p) {
  float flight = uFlow * 0.84;
  vec2 center = vec2(sin(flight*.51)*.085, cos(flight*.39)*.064);
  vec2 q = (p-center) * vec2(1.0,1.08);
  float radius = max(length(q), .008);
  float depth = .39/radius;
  float angle = atan(q.y, q.x);
  float bend = sin(depth*.63-flight*.47)*.29 + sin(flight*.24)*.22;
  vec2 bearing = vec2(cos(angle+bend), sin(angle+bend));
  float grain = ridges(bearing*3.8 + vec2(depth*.54-flight*.69, depth*.25));
  float river = sin(depth*6.3-flight*8.3+grain*3.2+sin(angle*3.0)*.72);
  vec2 uv = repeatMirror(bearing*.69 + vec2(depth*.37-flight*.48, grain*.64));
  vec3 stone = texture(uAfter[0],uv).rgb;
  vec3 veins = texture(uAfter[1],repeatMirror(uv.yx*1.42 + vec2(grain*.18, .2))).rgb;
  vec3 relief = mix(stone, veins, .24+.46*grain);
  float hue = .86*depth-flight*.72 + bearing.x*.75 + grain*.8;
  vec3 spectrum = .61+.39*cos(hue+vec3(0.0,2.094,4.189));
  float seam = pow(.5+.5*river, 9.0);
  float filaments = pow(max(0.0,sin(angle*15.0+depth*.71+grain*2.0)),12.0);
  float fade = smoothstep(.036,.23,radius);
  vec3 color = spectrum * (.20+.86*relief) * (.58+.51*grain);
  color += spectrum * seam * (.45+.14*uEnergy);
  color += mix(spectrum,vec3(.79,.89,1.0),.38) * filaments * seam * .38;
  color *= (.84+.23*smoothstep(.22,.83,radius)) * fade;
  vec3 noteLight = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 note = uNotes[i];
    if (abs(note.w) < .005) continue;
    float pitch = clamp((note.x-.17)/.66,0.0,1.0);
    float lane = pitch*5.76 - 2.88 + bend*.28;
    float offset = abs(atan(sin(angle-lane),cos(angle-lane)));
    float head = .16 + note.z * (note.w < 0.0 ? .56 : .84);
    float tail = smoothstep(head-.35,head-.095,radius) * (1.0-smoothstep(head,head+.047,radius));
    float trail = exp(-offset*offset*56.0) * tail;
    float spark = exp(-offset*offset*150.0 - abs(radius-head)*31.0);
    vec3 noteColor = .58+.42*cos(pitch*6.283+vec3(.0,2.094,4.189));
    noteLight += (noteColor*trail*1.45 + mix(noteColor,vec3(1.0),.57)*spark*1.45) * sqrt(abs(note.w));
  }
  float crest = .12 + uChordAge * .92;
  float shock = exp(-abs(radius-crest)*24.0) * exp(-uChordAge*1.45);
  float rings = pow(.5+.5*cos(depth*8.9-flight*10.0),18.0)*uChordGlow;
  color += noteLight + (shock*.99+rings*.58) * mix(vec3(.78,.88,1.0), spectrum,.56) * fade;
  vec3 core = vec3(.065,.105,.28) * exp(-radius*10.0);
  return vec4(color+core,1.0);
}
`;
