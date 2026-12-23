import { wormholeShader } from './wormhole-shader.js';
import { pipesShader } from './pipes-shader.js';
import { dimensionShader } from './dimension-shader.js';
import { worldShader } from './world-shader.js';

export const vertex = `#version 300 es
in vec2 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const fragment = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 color;

uniform sampler2D uBefore[3];
uniform sampler2D uAfter[3];
uniform vec4 uNotes[8], uPipes[24];
uniform vec3 uNoteColors[12];
uniform sampler2D uNormals[3];
uniform sampler2D uHeights[3];
uniform sampler2D uEffectMask, uBeyond;
uniform vec3 uMapped, uReveal;
uniform float uChordAge, uChordGlow;
uniform vec4 uWorld;
uniform float uMasked, uOpening, uResonance, uTouch, uTilt;
uniform float uAspect, uFlow, uEnergy, uPitch;
uniform float uVisibility, uPreviousVisibility, uMorph, uBloom, uCinematic, uTravel, uCharge, uTravelSpeed;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
             mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}

float ridges(vec2 p) {
  return noise(p) * 0.63 + noise(mat2(1.6, 1.2, -1.2, 1.6) * p) * 0.25
         + noise(p * 4.07) * 0.12;
}

vec2 turn(vec2 p, float angle) {
  float s = sin(angle), c = cos(angle);
  return mat2(c, s, -s, c) * p;
}

vec2 repeatMirror(vec2 p) {
  return 1.0 - abs(mod(p, 2.0) - 1.0);
}

${worldShader}
${dimensionShader}
${pipesShader}
${wormholeShader}

void main() {
  float aspect = clamp(uAspect, 0.53, 2.6);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  color = uCinematic > 2.5 ? paintedWormhole(p) : uCinematic > 1.5 ? paintedPipes(p) : uCinematic > 0.5 ? dimensionalWorld(p) : paintedWorld(p, aspect);
}
`;
