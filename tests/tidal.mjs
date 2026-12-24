import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEngine } from '../tidal/engine.js';

const bytes = await readFile(new URL('../tidal/tidal.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes);
const scene = createEngine(instance.exports, new Float32Array(36).fill(1));
const memory = instance.exports.memory.buffer;
const step = (n = 1) => {
  let sparks;
  for (let i = 0; i < n; i++) sparks = scene.frame(1 / 60, 16 / 9, 80000);
  return sparks;
};
assert.equal(step(), 0);
assert.ok(scene.indices.subarray(0, scene.ends.at(-1)).every(index => index < scene.mesh.length / 10));
const resting = scene.mesh.slice();
scene.input([0x90, 72, 127]);
assert.equal(step(), 32);
assert.notDeepEqual(scene.mesh, resting);
assert.ok(scene.state[3] > 0);
scene.input([0x91, 72, 90]);
scene.input([0x90, 60, 100]);
step(40);
assert.equal(scene.state[11], 0);
scene.input([0x91, 64, 100]);
scene.input([0xb1, 64, 127]);
scene.input([0x91, 64, 0]);
step(35);
assert.equal(scene.state[11], 0);
step(180);
for (let i = 1; i <= 24; i++) assert.ok(scene.instances[i * 12 + 3] > 0);
scene.input([0xb1, 64, 0]);
step(180);
assert.equal(scene.state[11], 0);

for (const status of [0xf1, 0xf2, 0xf3, 0xf6, 0xf8, 0xfa, 0xfb, 0xfc, 0xfe, 0xff]) {
  scene.reset();
  scene.input([status, 40, 1]);
  assert.ok(scene.state[10] > 0);
}
for (let channel = 0; channel < 16; channel++) {
  for (let cc = 0; cc <= 127; cc++) scene.input([0xb0 + channel, cc, 65]);
  scene.input([0xc0 + channel, 12]);
  scene.input([0xd0 + channel, 126]);
  scene.input([0xe0 + channel, 127, 127]);
  for (let pitch = 0; pitch < 128; pitch++) {
    scene.input([0x90 + channel, pitch, 127]);
    scene.input([0xa0 + channel, pitch, 110]);
  }
}
assert.equal(step(), 72 * 12 + 56 * 32);
assert.ok(scene.state[5] > 0 && scene.state[15] > 0);
for (let i = 0; i < 300; i++) {
  scene.input([0xf8]);
  scene.input([0x9f, 119, 95]);
  scene.frame(.05, i % 2 ? .42 : 2.4, 80000);
}
for (const buffer of [scene.mesh, scene.dust, scene.instances, scene.sparks]) assert.ok(buffer.every(Number.isFinite));
assert.equal(memory, instance.exports.memory.buffer);
const time = scene.state[0];
scene.input([0xff]);
assert.equal(scene.state[0], time);
assert.equal(step(), 0);
assert.equal(scene.state[11], 0);
console.log('Tidal Bloom WebAssembly passed. Fixed memory', memory.byteLength, 'bytes.');
