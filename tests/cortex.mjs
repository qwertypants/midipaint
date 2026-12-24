import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEngine } from '../tidal/engine.js';

const bytes = await readFile(new URL('../tidal/tidal.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes);
const scene = createEngine(instance.exports, null, 'cortex');
const net = scene.activity;
const idle = [[248], [254], [176, 1, 90], [224, 0, 64], [128, 60, 0], [144, 60, 0]];
for (let i = 0; i < 180; i++) {
  scene.input(idle[i % idle.length]);
  scene.frame(1 / 60);
}
assert.ok(net.every(n => n === 0));
scene.input([144, 60, 20]);
scene.input([159, 64, 120]);
scene.input([144, 60, 100]);
scene.frame(.05);
assert.notEqual(net[36], net[39]);
assert.equal(net[36], net[42]);
assert.ok(net[40] > net[37] && net[41] > net[38]);
assert.ok(net[net[36]] > 0);
scene.input([128, 60, 0]);
scene.input([176, 1, 90]);
scene.input([248]);
assert.equal(net.at(-1), 3);
for (let i = 0; i < 96; i++) scene.input([144, 60, 80]);
assert.equal(net.at(-1), 3);
for (let i = 0; i < 100; i++) scene.frame(.02);
assert.ok(net.every(Number.isFinite));
for (let i = 38; i < net.length-1; i += 3) assert.equal(net[i], 0);
scene.reset();
assert.ok(net.every(n => n === 0));
console.log('Electric Cortex WebAssembly passed.');
