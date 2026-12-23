export const dimensionShader = `
const float distant = 80.0;

struct Surface {
  float distance;
  vec3 normal;
  vec3 tangent;
  vec2 uv;
  float edge;
};

Surface emptySurface() {
  return Surface(distant, vec3(0), vec3(0), vec2(0), 0.0);
}

vec3 toLocal(vec3 p, vec2 angle) {
  p.xz = turn(p.xz, -angle.x);
  p.xy = turn(p.xy, -angle.y);
  return p;
}

vec3 toWorld(vec3 p, vec2 angle) {
  p.xy = turn(p.xy, angle.y);
  p.xz = turn(p.xz, angle.x);
  return p;
}

void prism(inout Surface hit, vec3 eye, vec3 ray, vec3 center, vec3 halfSize, vec2 angle, float seed) {
  vec3 localEye = toLocal(eye - center, angle) / halfSize;
  vec3 localRay = toLocal(ray, angle) / halfSize;
  float entry = 0.001;
  float exit = hit.distance;
  vec3 normal = vec3(0.0);
  // A box with four diagonal side planes gives each edge its own face and lighting.
  const vec3 planes[9] = vec3[9](vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1),
                                 vec3(1, 0, 1), vec3(1, 0, -1), vec3(1, 1, 0),
                                 vec3(1, -1, 0), vec3(0, 1, 1), vec3(0, 1, -1));
  for (int i = 0; i < 9; i++) {
    vec3 n = planes[i];
    float width = i < 3 ? 1.0 : 1.62;
    float origin = dot(n, localEye);
    float direction = dot(n, localRay);
    if (abs(direction) < 0.00001) {
      if (abs(origin) > width) return;
      continue;
    }
    vec2 range = (vec2(-width, width) - origin) / direction;
    float near = min(range.x, range.y);
    if (near > entry) {
      entry = near;
      normal = n * -sign(direction);
    }
    exit = min(exit, max(range.x, range.y));
    if (entry > exit) return;
  }
  if (entry >= hit.distance || dot(normal, normal) < 0.5) return;
  vec3 localNormal = normalize(normal / halfSize);
  vec3 tangent = abs(localNormal.x) < 0.8 ? normalize(cross(vec3(0, 1, 0), localNormal) + vec3(0.001, 0, 0))
                                        : normalize(cross(localNormal, vec3(0, 1, 0)));
  vec3 bitangent = cross(localNormal, tangent);
  vec3 at = (localEye + localRay * entry) * halfSize;
  vec2 uv = vec2(dot(at, tangent), dot(at, bitangent)) * 0.65 + vec2(seed, seed * 0.73);
  hit = Surface(entry, toWorld(localNormal, angle), toWorld(tangent, angle), uv,
                float(abs(normal.x) + abs(normal.z) > 1.2));
}

void pod(inout Surface hit, vec3 eye, vec3 ray, vec3 center, vec3 scale, vec2 angle, float seed) {
  vec3 o = toLocal(eye - center, angle) / scale;
  vec3 d = toLocal(ray, angle) / scale;
  float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0;
  float delta = b * b - a * c;
  if (delta < 0.0) return;
  float t = (-b - sqrt(delta)) / a;
  if (t < 0.001 || t >= hit.distance) return;
  vec3 at = o + d * t;
  vec3 normal = normalize(at / scale);
  vec3 tangent = normalize(vec3(-normal.z, 0.0, normal.x) + vec3(0.0001, 0, 0.0001));
  vec2 uv = vec2(atan(at.z, at.x) * 0.40 + seed, at.y * 0.60 + seed * 0.61);
  hit = Surface(t, toWorld(normal, angle), toWorld(tangent, angle), uv, 0.0);
}

void gate(inout Surface hit, vec3 eye, vec3 ray, vec3 center, float scale, bool squared, float seed) {
  float shoulder = squared ? 0.0 : 0.72;
  for (int i = -1; i <= 1; i += 2) {
    float side = float(i);
    prism(hit, eye, ray, center + vec3(side * 1.10, -0.30, 0) * scale,
          vec3(0.27, 0.86, 0.30) * scale, vec2(0, side * shoulder * 0.12), seed + side * 0.37);
    if (!squared) {
      prism(hit, eye, ray, center + vec3(side * 0.82, 0.65, 0.0) * scale,
            vec3(0.25, 0.58, 0.30) * scale, vec2(0, side * shoulder), seed + side * 0.55);
    }
  }
  float lintelWidth = squared ? 1.35 : 0.67;
  prism(hit, eye, ray, center + vec3(0, squared ? 0.71 : 1.03, 0) * scale,
        vec3(lintelWidth, 0.23, 0.31) * scale, vec2(0), seed + 0.19);
}

float spreadMask(float amount, float pattern) {
  float margin = mix(-0.13, 1.13, clamp(amount, 0.0, 1.0));
  return 1.0 - smoothstep(margin - 0.12, margin + 0.12, pattern);
}

vec4 paintVolume(Surface hit, vec3 eye, vec3 ray, sampler2D base, sampler2D normals,
                 sampler2D heights, sampler2D before, float mapped, vec3 lamp,
                 float melody, float progress, float retention, bool foreground) {
  if (hit.distance >= distant) return vec4(0.0);

  vec3 at = eye + ray * hit.distance;
  vec2 wave = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 note = uNotes[i];
    vec2 delta = at.xy - (note.xy - .5) * vec2(10.0, 5.0);
    float radius = length(vec3(delta, at.z * .26));
    float crest = radius - note.z * 2.7;
    wave += normalize(delta + vec2(.001)) * sin(crest * 12.0)
      * exp(-abs(crest) * 1.9) * abs(note.w) * .048;
  }
  wave += vec2(sin(at.y * 3.6 + at.z * .9 - uFlow), cos(at.x * 3.1 + at.z - uFlow * .7)) * .013;
  vec2 uv = surfaceUv(heights, hit.uv + wave, vec2(dot(ray, hit.tangent), ray.y), mapped);
  vec3 pigment = texture(base, uv).rgb;
  float dissolve = clamp(ridges(hit.uv * 4.2 + at.z * 0.13) * 0.72 + noise(hit.uv * 23.0) * 0.28, 0.0, 1.0);
  if (uMorph < 0.999 && uPreviousVisibility > 0.001) {
    float shift = 1.0 - (1.0 - spreadMask(uMorph, dissolve)) * uPreviousVisibility;
    pigment = mix(texture(before, uv).rgb, pigment, shift);
  }

  vec3 normal = hit.normal;
  vec3 textureNormal;
  if (mapped > 0.5) {
    textureNormal = texture(normals, uv).rgb * 2.0 - 1.0;
    textureNormal.y = -textureNormal.y;
  } else {
    float center = luminance(pigment);
    textureNormal = vec3(3.1 * (center - luminance(texture(base, repeatMirror(uv + vec2(0.006, 0))).rgb)),
                         3.1 * (center - luminance(texture(base, repeatMirror(uv + vec2(0, 0.006))).rgb)), 0.81);
  }
  normal = normalize(normal * (0.82 + 0.40 * max(0.0, textureNormal.z))
                     + (hit.tangent * textureNormal.x + cross(normal, hit.tangent) * textureNormal.y) * 0.43);
  vec3 l = normalize(lamp - at);
  float diffuse = max(0.0, dot(normal, l));
  float rim = pow(1.0 - max(0.0, dot(normal, -ray)), 2.0);
  float specular = pow(max(0.0, dot(normal, normalize(l - ray))), uWorld.x == 1.0 ? 27.0 : 12.0);
  float crystal = foreground && uMasked > 0.5 ? texture(uEffectMask, uv).r : 0.0;
  float light = 0.21 + diffuse * (0.75 + uTouch * 0.29) + (rim * 0.10 + specular * 0.32) * (1.0 + melody * 2.8);
  light += melody * (0.18 + crystal * 0.63) + crystal * uResonance * 0.20 + hit.edge * 0.10;
  float depth = exp(-0.065 * max(0.0, hit.distance - 2.0));
  vec3 tint = vec3(1.03 + uWorld.w * 0.43, 1.0 + uWorld.w * 0.12, 1.04 - uWorld.w * 0.32);
  vec3 lit = pigment * light * tint;
  lit = mix(lit * vec3(0.68, 0.81, 1.03), lit, depth);
  lit += pigment * melody * rim * 0.20;
  lit /= 1.0 + max(0.0, luminance(lit) - 0.63) * 0.8;

  float edgeGlow = 4.0 * retention * (1.0 - retention) * (1.0 - uVisibility);
  float alpha = spreadMask(progress, dissolve) * spreadMask(retention, dissolve) * depth;
  return vec4(lit * (1.0 + edgeGlow * 0.44), alpha);
}

vec4 compositeLayers(vec4 under, vec4 over) {
  return vec4(mix(under.rgb, over.rgb, over.a), over.a + under.a * (1.0 - over.a));
}

vec4 otherSide(vec3 eye, vec3 ray, vec3 gate, bool squared, float bass, float melody) {
  float distanceToGate = (gate.z + 0.32 - eye.z) / ray.z;
  if (distanceToGate <= 0.0) return vec4(0);
  vec2 at = (eye + ray * distanceToGate - gate).xy;
  vec2 aperture = at / vec2(1.16, squared ? 1.08 : 1.38);
  aperture.y += 0.09 + (squared ? 0.22 : 0.0);
  float radius = squared ? length(pow(abs(aperture), vec2(3.4))) : length(aperture);
  float rim = exp(-11.0 * abs(radius - 0.94));
  float halo = exp(-2.6 * dot(aperture, aperture));
  float inside = 1.0 - smoothstep(0.70, 0.975, radius);
  vec2 pull = aperture / (1.4 + dot(aperture, aperture));
  vec2 flow = vec2(ridges(pull * 9.0 + uFlow * 0.13), ridges(turn(pull, 1.6) * 8.0 - uFlow * 0.12)) - 0.5;
  vec2 behind = turn(pull + flow * 0.17, uFlow * 0.13) + vec2(0.50, 0.48) + eye.xy * 0.045;
  vec3 paint = texture(uAfter[0], repeatMirror(behind)).rgb;
  vec3 filaments = texture(uAfter[1], repeatMirror(behind * 1.41 - flow * 0.12)).rgb;
  float glimpse = max(smoothstep(0.08, 0.77, uOpening) * uReveal.z, smoothstep(0.02, 0.29, uTravel));
  vec3 otherPalette = texture(uBeyond, repeatMirror(behind * 1.51 + vec2(0.24, -0.09))).rgb;
  paint = mix(paint, otherPalette * 1.25, glimpse * 0.87);
  filaments = mix(filaments, otherPalette, glimpse * 0.48);
  float detail = pow(clamp(luminance(paint), 0.0, 1.0), 2.4);
  vec3 light = mix(paint * 0.70, filaments, 0.34) * (0.47 + 0.53 * detail);
  light += (paint * 0.45 + filaments * 0.18) * rim * (0.85 + bass * 0.8 + melody + uCharge * 1.15);
  float reveal = spreadMask(uReveal.x, 0.29 + 0.46 * clamp(radius,0.0,1.0));
  float remain = spreadMask(uVisibility, 0.19 + detail * 0.32);
  float alpha = (inside * 0.79 + halo * 0.12 + rim * 0.16) * reveal * remain;
  return vec4(light, alpha);
}

vec4 passage(vec2 p, float arriving) {
  float crossing = smoothstep(0.35, 0.62, uTravel) * (1.0 - smoothstep(0.65, 0.96, uTravel));
  float bend = uTravel - 0.64;
  vec2 opening = p * (0.85 + abs(bend) * 1.85);
  float radius = length(opening);
  float angle = atan(opening.y, opening.x + 0.0001);
  vec2 ribs = vec2(angle / 6.283185 + 0.52, 0.36 / (0.17 + radius) + bend * 2.2);
  vec2 inside = turn(opening, bend * 1.47) + vec2(0.49, 0.50);
  vec3 hue;
  vec3 streak;
  if (arriving > 0.5) {
    hue = texture(uAfter[0], repeatMirror(inside)).rgb;
    streak = texture(uAfter[0], repeatMirror(ribs)).rgb;
  } else {
    hue = texture(uBeyond, repeatMirror(inside)).rgb;
    streak = texture(uBeyond, repeatMirror(ribs)).rgb;
  }
  float rays = noise(vec2(angle * 12.0, radius * 2.8 - bend * 9.0));
  float edge = smoothstep(0.05, 0.82, radius);
  vec3 light = mix(hue, streak, 0.66 * edge) * (0.94 + 0.34 * rays);
  float mask = mix(1.0 - smoothstep(0.34, 1.12, radius), 1.0, crossing);
  float lane = angle / 6.283185 * 155.0;
  float spark = hash(vec2(floor(lane), 2.7));
  float stride = radius * (11.0 - 3.4 * min(uTravelSpeed, 2.0)) - uTravel * 23.0 + spark * 9.0;
  float stars = (1.0 - smoothstep(.024, .14, abs(fract(lane) - .5))) * pow(1.0 - fract(stride), 6.0)
    * smoothstep(.71, .99, spark) * smoothstep(.04, .57, radius);
  light = light * .72 + vec3(.63,.83,1) * stars * (1.3 + uTravelSpeed);
  return vec4(light + streak * (0.09 + edge * rays * 0.27), crossing * mask);
}

Surface interior(vec3 eye, vec3 ray) {
  vec3 room = vec3(3.1, 1.96, 12.0);
  vec3 face = sign(ray);
  vec3 distanceToFace = (face * room - eye) / (ray + vec3(.00001));
  float t = min(distanceToFace.x, min(distanceToFace.y, distanceToFace.z));
  vec3 at = eye + ray * t;
  bool side = t == distanceToFace.x;
  bool floorOrCeiling = t == distanceToFace.y;
  vec3 n = side ? vec3(-face.x,0,0) : (floorOrCeiling ? vec3(0,-face.y,0) : vec3(0,0,-face.z));
  vec3 tangent = side ? vec3(0,0,1) : vec3(1,0,0);
  vec2 tile = side ? at.zy : (floorOrCeiling ? at.xz : at.xy);
  return Surface(t, n, tangent, tile * vec2(.42,.53), 0.0);
}

vec4 dimensionalWorld(vec2 p) {
  bool squared = uWorld.x == 1.0;
  bool grown = uWorld.x == 2.0;
  float retreat = 1.0 - uVisibility;
  if (uVisibility <= 0.0 || max(uReveal.x, max(uReveal.y, uReveal.z)) < 0.001) return vec4(0);
  float sway = uFlow * 0.28;
  float opening = uOpening * uReveal.z;
  float aspect = clamp(uAspect, 0.53, 2.6);
  float departing = float(uTravel > 0.0 && uTravel < 0.64);
  float arriving = float(uTravel >= 0.64);
  float approach = departing * smoothstep(0.0, 0.65, uTravel);
  float depth = 0.86 + uWorld.y * 0.14;
  vec3 eye = vec3(sin(sway) * (0.34 + opening * 0.19) + uPitch * 0.32,
                  0.23 + cos(sway * 0.72) * 0.17, -4.3 + opening * 1.15 - retreat * 0.93);
  if (arriving > 0.5) eye.z -= 2.95 * (1.0 - smoothstep(0.64, 1.0, uTravel));
  vec2 viewport = turn(p, uTilt * 0.36 + sin(sway * 0.62) * 0.037);
  vec3 ray = normalize(vec3(viewport * vec2(max(1.0, 1.23 / aspect), 1.0) * 1.27, 0.87));
  ray.xz = turn(ray.xz, eye.x * 0.066);
  ray.yz = turn(ray.yz, eye.y * 0.072);

  vec3 lamp = vec3(sin(sway * 1.6) * 2.6, 2.9, -2.8 + opening * 1.5);
  float melody = 0.0;
  float bass = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 note = uNotes[i];
    if (note.w >= 0.0) {
      vec2 point = (note.xy - 0.5) * vec2(aspect, 1.0);
      vec2 delta = (p - point) * vec2(2.7, 3.3);
      float light = note.w * exp(-dot(delta, delta));
      melody += light;
      lamp.xy += point * light * 5.0;
    } else {
      bass += -note.w * exp(-note.z * 1.26);
    }
  }
  bass = min(1.0, bass);

  float lift = bass * 0.22 - (1.0 - uReveal.x) * 0.73 - retreat * 0.52;
  vec3 firstGate = vec3(-0.26, lift - 0.26, 3.55 * depth);
  vec3 portalCenter = firstGate + vec3(grown ? 0.37 : 0.0, -0.12, 0.32);
  if (departing > 0.5) {
    eye = mix(eye, portalCenter + vec3(0.0, 0.0, 0.33), approach);
    vec3 forward = normalize(vec3(portalCenter.xy - eye.xy, max(0.48, portalCenter.z + 1.2 - eye.z)));
    vec3 right = normalize(cross(vec3(0, 1, 0), forward));
    vec3 up = cross(forward, right);
    vec3 portalRay = normalize(forward * 0.87 + (right * viewport.x + up * viewport.y) * 1.27);
    ray = normalize(mix(ray, portalRay, approach));
  }

  Surface back = emptySurface();
  Surface inner = emptySurface();
  Surface front = emptySurface();
  vec4 portal = vec4(0);
  if (uReveal.x > 0.001 && uVisibility > 0.015) {
    vec3 rearGate = vec3(0.25 + sin(sway) * 0.19, lift + 0.20, 7.5 * depth);
    portal = otherSide(eye, ray, firstGate + vec3(grown ? 0.37 : 0.0, 0.0, 0.0), squared, bass, melody);
    if (grown) {
      pod(back, eye, ray, rearGate + vec3(-1.05, 0.39, 0), vec3(0.89, 1.52, 0.75), vec2(0.21, -0.56), 0.38);
      pod(back, eye, ray, firstGate + vec3(1.33, -0.89, 0), vec3(0.84, 0.70, 1.09), vec2(0.44, 0.31), 0.79);
      pod(back, eye, ray, firstGate + vec3(-0.51, -1.31, 0.60), vec3(2.03, 0.38, 1.53), vec2(0.23, -0.09), 0.61);
    } else {
      gate(back, eye, ray, rearGate, 1.24, squared, 0.74);
      gate(back, eye, ray, firstGate, 1.34, squared, 0.29);
      prism(back, eye, ray, firstGate + vec3(0.22, -1.32, 1.66), vec3(0.76, 0.15, 1.50), vec2(0.05, 0), 0.40);
    }
  }

  if (uReveal.y > 0.001 && uVisibility > 0.19) {
    for (int i = -1; i <= 1; i += 2) {
      float side = float(i);
      vec2 angle = vec2(side * -0.49 + sin(sway + side) * 0.24, grown ? side * 0.64 : side * 0.26);
      vec3 at = vec3(side * (1.83 + opening * 0.26), side * 0.25 + cos(sway + side) * 0.26 - retreat * side * 0.24,
                     1.03 + side * 0.68 + opening * 0.16);
      if (grown) pod(inner, eye, ray, at, vec3(0.45, 1.09, 0.48), angle, 0.32 + side * 0.23);
      else prism(inner, eye, ray, at, vec3(0.40, 0.84, 0.47), angle, 0.32 + side * 0.23);
      prism(inner, eye, ray, at + vec3(side * 0.64, -0.82 * side, 0.45),
            vec3(0.16, 0.34, 0.27), angle + vec2(0.18, 0.24), 0.43 + side * 0.32);
    }
  }

  if (uReveal.z > 0.001 && uVisibility > 0.36) {
    for (int i = -1; i <= 1; i += 2) {
      float side = float(i);
      float outward = 0.84 * opening + retreat * 0.83;
      vec3 at = vec3(side * (1.61 + outward), -0.23 + side * 0.24 + sin(sway + side) * 0.19, -1.65 + side * 0.16);
      vec2 angle = vec2(side * (0.52 + opening * 0.22), side * (squared ? 0.13 : 0.38));
      if (grown) pod(front, eye, ray, at, vec3(0.79, 1.23, 0.66), angle, 0.62 + side * 0.20);
      else prism(front, eye, ray, at, vec3(0.64, 1.05, 0.65), angle, 0.62 + side * 0.20);
    }
  }

  float leave = 1.0 - departing * smoothstep(0.37, 0.64, uTravel);
  float arrive = mix(1.0, smoothstep(0.65, 0.98, uTravel), arriving);
  vec4 farPaint = paintVolume(back, eye, ray, uAfter[0], uNormals[0], uHeights[0], uBefore[0],
       uMapped.x, lamp, melody * 0.34, uReveal.x * arrive, (uVisibility * leave - 0.015) / 0.74, false);
  vec4 midPaint = paintVolume(inner, eye, ray, uAfter[1], uNormals[1], uHeights[1], uBefore[1],
       uMapped.y, lamp, melody, uReveal.y * arrive, (uVisibility * leave - 0.19) / 0.77, false);
  vec4 nearPaint = paintVolume(front, eye, ray, uAfter[2], uNormals[2], uHeights[2], uBefore[2],
       uMapped.z, lamp, melody * 0.76, uReveal.z * arrive, (uVisibility * leave - 0.36) / 0.64, true);

  // Let the far architecture interrupt the surface beyond the opening.
  Surface shell = interior(eye, ray);
  vec4 roomPaint = paintVolume(shell, eye, ray, uAfter[0], uNormals[0], uHeights[0], uBefore[0],
    uMapped.x, lamp, melody, uReveal.x * arrive, leave * uVisibility, false);
  roomPaint.rgb *= .47 + .16 * melody;
  roomPaint.a *= .76 * smoothstep(.12, .94, max(uReveal.y, uReveal.z));
  vec4 world = vec4(roomPaint.rgb * roomPaint.a, roomPaint.a);
  world = compositeLayers(world, portal);
  world = compositeLayers(world, farPaint);
  world = compositeLayers(world, midPaint);
  world = compositeLayers(world, nearPaint);
  if (uTravel > 0.0) world = compositeLayers(world, passage(p, arriving));
  return vec4(world.rgb / max(0.0001, world.a), world.a);
}
`;
