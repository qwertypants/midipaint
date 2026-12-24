import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEngine } from '../tidal/engine.js';

const bytes = await readFile(new URL('../tidal/tidal.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes);
const scene = createEngine(instance.exports, null, 'pulse');
const memory = instance.exports.memory.buffer;
const step = (n = 1, aspect = 16 / 9) => {
  for (let i = 0; i < n; i++) assert.equal(scene.frame(1 / 60, aspect, 9600), 9600);
};
assert.equal(scene.frame(0, 16 / 9, 2000), 2000);
assert.ok(scene.wallIds.every(i => i * 11 < scene.wall.length));
assert.ok(scene.cellIds.every(i => i * 6 < scene.cell.length));
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-4, `${x} != ${y}`);

// The rim is thicker than the middle, the poles are closed, the normals are unit length.
let thickness = 0;
for (let i = 0; i < scene.cell.length; i += 6) {
  const [x, y, z, a, b, c] = scene.cell.subarray(i, i + 6);
  close(Math.hypot(a, b, c), 1);
  if (Math.hypot(x, y) < .01) assert.ok(Math.abs(z) > .1);
  thickness = Math.max(thickness, z);
}
assert.ok(thickness > scene.cell[2] * 2);

const stride = 11, ring = 129 * stride;
function checkSeam() {
  for (let i = 0; i < scene.wall.length; i += ring) {
    for (const k of [0, 1, 2, 5, 6, 7, 8, 9, 10]) {
      close(scene.wall[i + k], scene.wall[i + ring - stride + k]);
    }
  }
}
checkSeam();
const resting = scene.instances.slice();
step(30);
assert.notDeepEqual(scene.instances, resting);
const position = scene.instances.slice();
scene.frame(0, 16 / 9, 9600);
assert.deepEqual(scene.instances, position);
assert.ok(scene.wall.every((v, i) => i % stride !== 7 || v === 0));

// Sustain across channels, a moving pressure front, and the chord response.
scene.input([0x9f, 48, 127]);
scene.input([0x90, 64, 96]);
scene.input([0x91, 79, 120]);
scene.input([0xb1, 64, 127]);
scene.input([0x81, 79, 80]);
const peak = () => {
  let row = 0;
  for (let i = 0; i < scene.wall.length; i += ring) {
    if (scene.wall[i + 5] > scene.wall[row + 5]) row = i;
  }
  return scene.wall[row + 2];
};
step(6);
assert.ok(scene.state[2] > 0 && scene.state[3] > 0);
const front = peak();
step(12);
assert.ok(peak() > front + 2);
assert.equal(scene.state[11], 0);
assert.ok(scene.wall.some((v, i) => i % stride === 6 && v > 0));
step(66, .46);
assert.ok(scene.wall.some((v, i) => i % stride === 7 && v > 0));
checkSeam();
scene.input([0xb1, 64, 0]);
step(100);
assert.equal(scene.state[11], 0);
scene.reset();
for (let pitch = 0; pitch < 128; pitch++) {
  const channel = pitch % 16;
  scene.input([0x90 + channel, pitch, 127]);
  scene.input([0xa0 + channel, pitch, 127]);
  scene.input([0xe0 + channel, 127, 127]);
  scene.input([0xb0 + channel, 1, 127]);
}
scene.input([0xf8]);
step(300, 2.4);
assert.ok(scene.state[5] > 0 && scene.state[15] > 0);
for (const view of [scene.wall, scene.instances, scene.camera, scene.motes]) assert.ok(view.every(Number.isFinite));
assert.equal(memory, instance.exports.memory.buffer);
scene.input([0xff]);
step();
assert.ok(scene.wall.every((v, i) => ![6, 7].includes(i % stride) || v === 0));
console.log('Crimson Current WebAssembly passed. Fixed memory', memory.byteLength, 'bytes.');
