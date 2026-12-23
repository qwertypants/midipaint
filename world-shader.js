export const worldShader = `
float luminance(vec3 rgb) {
  return dot(rgb, vec3(0.22, 0.69, 0.09));
}

vec2 surfaceUv(sampler2D levels, vec2 at, vec2 viewSlope, float mapped) {
  vec3 sampleColor = texture(levels, repeatMirror(at)).rgb;
  float height = (mapped > 0.5 ? sampleColor.r : luminance(sampleColor)) - 0.5;
  return repeatMirror(at + viewSlope * height * 0.105);
}

vec3 illuminate(sampler2D paint, sampler2D normals, sampler2D before, vec2 at,
                vec3 lamp, vec2 viewSlope, float strength, float mapped, float morph) {
  vec3 surface = texture(paint, at).rgb;
  vec3 normal;
  if (mapped > 0.5) {
    normal = texture(normals, at).rgb * 2.0 - 1.0;
    normal.y = -normal.y;
  } else {
    vec2 texel = vec2(0.006, 0.0);
    float center = luminance(surface);
    normal = vec3(3.2 * (center - luminance(texture(paint, repeatMirror(at + texel)).rgb)),
                  3.2 * (center - luminance(texture(paint, repeatMirror(at + texel.yx)).rgb)), 0.74);
  }
  normal = normalize(vec3(normal.xy * 1.22, max(0.15, normal.z)));
  vec3 view = normalize(vec3(-viewSlope, 1.0));
  float diffuse = max(0.0, dot(normal, lamp));
  float gloss = uWorld.x == 1.0 ? 26.0 : 15.0;
  float glint = pow(max(0.0, dot(normal, normalize(lamp + view))), gloss);
  if (morph < 0.999) surface = mix(texture(before, at).rgb, surface, morph);
  return surface * (0.36 + diffuse * 0.72 + glint * strength);
}

vec4 paintedWorld(vec2 p, float aspect) {
  bool corridor = uWorld.x == 1.0;
  bool canopy = uWorld.x == 2.0;
  float motion = uWorld.z;
  vec2 portal = vec2((corridor ? 0.024 : 0.067) * sin(uFlow * 0.43) + uPitch * 0.064,
                     canopy ? -0.065 : 0.065);
  vec2 q = turn(p - portal, uTilt);
  float bass = 0.0;
  float treble = 0.0;
  vec2 lantern = vec2(0.46 * sin(uFlow * (corridor ? 0.63 : 0.36)), 0.47 * cos(uFlow * 0.24));
  for (int i = 0; i < 8; i++) {
    vec4 note = uNotes[i];
    if (abs(note.w) < 0.005) continue;
    vec2 origin = (note.xy - 0.5) * vec2(aspect, 1.0);
    vec2 delta = q - origin;
    if (note.w < 0.0) {
      float distanceFromFront = length(delta * vec2(0.77, 1.22)) - note.z * 0.92;
      if (corridor) distanceFromFront = abs(delta.x) * 0.22 + abs(delta.y) - note.z * 0.76;
      if (canopy) distanceFromFront = abs(delta.x * 0.63 - delta.y * 0.35) - note.z * 0.65;
      bass += -note.w * exp(-5.2 * abs(distanceFromFront)) * cos(distanceFromFront * (corridor ? 17.0 : 9.0));
    } else {
      origin.x += sin(note.z * 1.7) * (0.055 + uResonance * 0.10);
      delta = (q - origin) * (corridor ? vec2(5.0, 2.9) : vec2(3.8, 5.2));
      float light = exp(-dot(delta, delta));
      treble += note.w * light;
      lantern += origin * light * note.w * 1.35;
    }
  }

  float width = clamp(aspect * 0.33, 0.24, 0.47) + uOpening * (0.11 + uTouch * 0.20);
  float arch = length(vec2(q.x / width, q.y / (0.33 + uOpening * 0.09)));
  if (corridor) {
    vec2 space = abs(q) / vec2(width * 0.84, 0.29 + uOpening * 0.12);
    arch = max(space.x, space.y) + 0.17 * min(space.x, space.y);
  }
  if (canopy) arch = abs(q.x - q.y * 0.37) / (width * 1.12) + abs(q.y + 0.04) * 1.35;
  float field = ridges((q + vec2(0.0, bass * 0.07)) * (corridor ? 9.8 : 7.2));
  float breakup = corridor ? 0.17 : (canopy ? 1.16 : 0.62);
  float wall = smoothstep(0.59, 1.18, arch + (field - 0.5) * breakup + bass * 0.21);
  float foreground = smoothstep(1.06, 1.48, arch + (field - 0.5) * breakup * 1.8 + bass * 0.24);
  float lip = 1.0 - smoothstep(0.16, 0.61, abs(arch - 1.14 + (field - 0.5) * breakup));

  float flex = (0.034 + uEnergy * 0.15) * (0.38 + uTouch * 0.83) * motion;
  vec2 turbulence = vec2(ridges(q * 4.6 + uFlow * 0.21),
                        ridges(turn(q, 1.47) * 5.0 - uFlow * 0.18)) - 0.5;
  if (corridor) turbulence *= vec2(0.23, 0.65);
  if (canopy) turbulence += vec2(sin(q.y * 5.9 - uFlow * 0.63) * 0.39, sin(q.x * 5.0 + uFlow * 0.4) * 0.14);
  vec2 floor = q + turbulence * flex + vec2(0.0, bass * 0.22);
  vec2 middle = q + turbulence * (flex * 1.38) + vec2(bass * sign(q.x) * 0.13, bass * 0.085);
  vec2 near = q + turbulence * (flex * 1.92) + vec2(bass * sign(q.x) * 0.22, bass * 0.10);
  vec2 viewSlope = q * (0.8 + uOpening * 0.46) * uWorld.y;
  vec2 approach = lantern - q;
  vec3 lamp = normalize(vec3(approach, corridor ? 0.34 : 0.53));
  float bounce = 0.17 + 0.27 * exp(-1.8 * dot(approach, approach));
  float shimmer = treble * (0.61 + uEnergy * 0.59);

  vec2 floorAt = floor * vec2(0.48, 0.67) / (0.53 + 0.48 * abs(q.y + 0.12)) + vec2(0.49, 0.5);
  vec2 wallAt = turn(middle, -0.26 + uPitch * 0.30) * vec2(0.82, 0.94) + vec2(0.47, 0.44);
  vec2 nearAt = turn(near, 0.37) * 1.09 + vec2(0.53, 0.44);
  if (corridor) {
    // Keep plates square as the depth layers move around the vanishing point.
    floorAt = vec2(floor.x * 0.64, floor.y * 1.17) / (0.47 + abs(q.x) * 0.43) + 0.5;
    wallAt = vec2(middle.x * 0.80, middle.y * 1.08) + 0.5;
    nearAt = vec2(near.x * 1.13, near.y * 1.37) + vec2(0.63, 0.45);
  }
  if (canopy) {
    floorAt = turn(floor, -0.33) * vec2(0.82, 1.13) + 0.51;
    wallAt = turn(middle, 0.38) * vec2(1.21, 0.87) + vec2(0.43, 0.57);
    nearAt = turn(near, -0.31) * vec2(0.93, 1.09) + vec2(0.51, 0.39);
  }
  vec2 floorUV = surfaceUv(uHeights[0], floorAt, viewSlope * 0.56, uMapped.x);
  vec2 wallUV = surfaceUv(uHeights[1], wallAt - q * uOpening * 0.18, viewSlope * 1.09, uMapped.y);
  vec2 nearUV = surfaceUv(uHeights[2], nearAt - q * uOpening * 0.39, viewSlope * 1.51, uMapped.z);

  float frontier = mix(-0.20, 1.17, uMorph);
  float morph = 1.0 - smoothstep(frontier - 0.13, frontier + 0.13, field);
  morph = 1.0 - (1.0 - morph) * uPreviousVisibility;
  vec3 floorPaint = illuminate(uAfter[0], uNormals[0], uBefore[0],
    floorUV, lamp, viewSlope, 0.36 + bass * 0.36, uMapped.x, morph);
  vec3 wallPaint = illuminate(uAfter[1], uNormals[1], uBefore[1],
    wallUV, lamp, viewSlope, 0.47 + shimmer * 0.83, uMapped.y, morph);
  vec3 nearPaint = illuminate(uAfter[2], uNormals[2], uBefore[2],
    nearUV, lamp, viewSlope, 0.62 + shimmer * (corridor ? 2.1 : 1.30), uMapped.z, morph);
  float detail = uMasked > 0.5 ? texture(uEffectMask, nearUV).r : luminance(nearPaint);
  float sustainLight = uResonance * (0.10 + field * 0.26);
  nearPaint *= 0.82 + detail * (0.60 + shimmer * 2.5 + sustainLight);
  wallPaint *= 0.79 + bounce + lip * (0.18 + shimmer);
  floorPaint *= 0.69 + bounce + bass * 0.26;
  if (canopy) {
    float shade = ridges((q + turbulence * 0.18) * 8.2 - lantern * 1.11);
    nearPaint *= 0.67 + shade * 0.71 + shimmer * detail;
    wallPaint *= 0.76 + shade * 0.45;
  }

  float body = smoothstep(-0.09, 0.58, uVisibility);
  float edges = smoothstep(0.10, 0.93, uVisibility);
  float reveal = (1.0 - smoothstep(uVisibility - 0.15, uVisibility + 0.27, field)) * body;
  vec3 painted = mix(floorPaint, wallPaint, wall * (0.39 + edges * 0.61));
  painted = mix(painted, nearPaint, foreground * (0.47 + detail * 0.46) * edges);
  float aperture = exp(-0.69 * dot(q * vec2(0.86, 1.04), q * vec2(0.86, 1.04)));
  float opacity = reveal * uBloom * (0.58 + 0.38 * aperture);
  float exposure = 0.58 + uTouch * 0.44 + uResonance * 0.14;
  vec3 tint = vec3(1.0 + uWorld.w * 0.41, 1.0 + uWorld.w * 0.13, 1.0 - uWorld.w * 0.31);
  return vec4(painted * tint * (0.87 + 0.18 * aperture) * exposure, opacity);
}
`;
