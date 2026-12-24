import * as pulse from './pulse.js';
import * as shader from './shaders.js';
import { createEngine } from './engine.js';

export async function loadBloodScene(canvas, palette, mode) {
  const response = await fetch(new URL('./tidal.wasm', import.meta.url));
  if (!response.ok) throw Error('Blood engine unavailable');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  const engine = createEngine(instance.exports, palette, mode);
  if (mode === 'cortex') {
    const { createCortex } = await import('./cortex.js');
    return createCortex(canvas.parentElement, engine);
  }
  const isPulse = mode === 'pulse';
  const gl = canvas.getContext('webgl2', { alpha: true, depth: false, premultipliedAlpha: false });
  if (!gl) throw Error('Blood scene requires WebGL2');

  let stage, dirty = true, level = 1, frames = 0, elapsed = 0, fast = 0;
  const tiers = [
    // Pixel ceiling, bloom downsampling, plasma motes, plankton, swarm size
    [960_000, 4, 2000, 18000, 8], [2_073_600, 4, 4000, 40000, 14],
    [3_686_400, 2, 6500, 60000, 20], [8_294_400, 2, 9600, 80000, 24],
  ];
  function quality(dt) {
    if (!dt) return;
    elapsed += dt;
    frames++;
    if (elapsed < 1) return;
    if (frames / elapsed < 50 && level > 0) {
      level--;
      fast = 0;
    } else if (frames / elapsed >= 57 && level < tiers.length - 1) {
      if (++fast >= 2) { level++; fast = 0; }
    } else fast = 0;
    frames = elapsed = 0;
  }
  function dispose() {
    stage?.destroy();
    stage = null;
    dirty = true;
    frames = elapsed = fast = 0;
  }

  return {
    input(data) { engine.input(data); },
    reset() { engine.reset(); dirty = true; },
    dispose,
    draw(dt, animate) {
      if (gl.isContextLost()) return false;
      if (!stage) stage = createStage(gl, engine, isPulse);
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight;
      if (!width || !height) return false;
      if (animate) quality(dt);
      const [budget, divider, motes, plankton, swarm] = tiers[level];
      const count = isPulse ? motes : plankton;
      const scale = Math.min(devicePixelRatio, Math.sqrt(budget / (width * height)));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      const resized = stage.resize(w, h, divider);
      if (animate || dirty || resized) {
        const result = engine.frame(animate ? dt : 0, width / height, count);
        stage.render(result, count, swarm);
        dirty = false;
      }
      return true;
    },
  };
}

function createStage(gl, engine, isPulse) {
  const cleanup = [];
  const targets = [];
  const ocean = engine.state;
  const useHDR = gl.getExtension('EXT_color_buffer_float');
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let width, height, downsample;
  function destroy() {
    if (gl.isContextLost()) return;
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.useProgram(null);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.activeTexture(gl.TEXTURE0);
    clearTargets();
    for (const release of cleanup) release();
  }
  function program(vertex, fragment) {
    const p = gl.createProgram();
    cleanup.push(() => gl.deleteProgram(p));
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(p));
    }
    const loc = name => gl.getUniformLocation(p, name);
    const state = loc('ocean');
    return { loc, use() { gl.useProgram(p); if (state) gl.uniform4fv(state, ocean); } };
  }
  function buffer(data, index = false) {
    const b = gl.createBuffer();
    const type = index ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    gl.bindBuffer(type, b);
    gl.bufferData(type, index ? data : data.byteLength, index ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
    cleanup.push(() => gl.deleteBuffer(b));
    return n => {
      gl.bindBuffer(type, b);
      gl.bufferSubData(type, 0, data, 0, n ?? data.length);
    };
  }
  function array() {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    cleanup.push(() => gl.deleteVertexArray(vao));
    return vao;
  }
  function attribute(loc, size, stride, offset, divisor = 0) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(loc, divisor);
  }
  function clearTargets() {
    for (const target of targets) {
      if (target.depth) gl.deleteRenderbuffer(target.depth);
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.fbo);
    }
    targets.length = 0;
  }
  function target(w, h, format) {
    const texture = gl.createTexture(), fbo = gl.createFramebuffer();
    targets.push({ texture, fbo, w, h });
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (isPulse && targets.length === 1) {
      const depth = targets[0].depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    }
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  function resize(w, h, div) {
    if (width === w && height === h && downsample === div) return false;
    if (Math.max(w, h) > maxSize) throw Error('Viewport too large for Blood scene');
    width = gl.canvas.width = w;
    height = gl.canvas.height = h;
    downsample = div;
    gl.canvas.style.width = gl.canvas.style.height = '100%';
    for (const format of useHDR ? [gl.RGBA16F, gl.RGBA8] : [gl.RGBA8]) {
      clearTargets();
      if ([1, div, div * 3, div * 9].every(f =>
        target(Math.max(1, Math.floor(w / f)), Math.max(1, Math.floor(h / f)), format))) return true;
    }
    throw Error('Blood scene framebuffer unavailable');
  }
  function bind(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, target?.w ?? width, target?.h ?? height);
  }
  function texture(unit, target) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
  }

  try {
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.CULL_FACE);
    const makeScene = isPulse ? pulse.setup : setupTidal;
    const draw = makeScene({ gl, engine, program, array, buffer, attribute });
    const blur = program(shader.screen, shader.blur);
    const finish = program(shader.screen, isPulse ? pulse.composite : shader.composite);
    const offset = blur.loc('offset'), gate = blur.loc('gate');
    finish.use();
    ['image', 'fine', 'mediumGlow', 'wide'].forEach((name, i) => gl.uniform1i(finish.loc(name), i));
    function render(result, count, swarm) {
      bind(targets[0]);
      draw(width, height, result, count, swarm);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      blur.use();
      for (let i = 1; i <= 3; i++) {
        const src = targets[i - 1];
        bind(targets[i]);
        texture(0, src);
        gl.uniform2f(offset, 1.15 / src.w, 1.15 / src.h);
        gl.uniform1f(gate, i === 1 ? .27 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      bind(null);
      finish.use();
      for (let i = 0; i < 4; i++) texture(i, targets[i]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { resize, render, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}

function setupTidal({ gl, engine, program, array, buffer, attribute }) {
  const camera = engine.instances.subarray(0, 4);
  const sea = program(shader.screen, shader.sea);
  const animal = program(shader.body, shader.tissue);
  const dust = program(shader.mote, shader.plankton);
  const sparks = program(shader.cells, shader.sparkle);
  const cellHeight = sparks.loc('height');
  const seaCamera = sea.loc('camera'), aspect = sea.loc('aspect'), heightLoc = dust.loc('height');
  const snow = array();
  const updateDust = buffer(engine.dust);
  attribute(0, 4, 4, 0);
  const cells = array();
  const updateCells = buffer(engine.sparks);
  attribute(0, 4, 8, 0);
  attribute(1, 4, 8, 4);
  const jelly = array();
  const updateMesh = buffer(engine.mesh);
  attribute(0, 3, 10, 0);
  attribute(1, 2, 10, 3);
  attribute(2, 1, 10, 5);
  attribute(3, 3, 10, 6);
  attribute(4, 1, 10, 9);
  buffer(engine.indices, true);
  const updateCamera = buffer(engine.instances);
  function drawAnimals(first, count) {
    for (let i = 0; i < 3; i++) attribute(5 + i, 4, 12, first * 12 + i * 4, 1);
    const group = first * 4;
    const start = group === 0 ? 0 : engine.ends[group - 1];
    const dome = engine.ends[group];
    const end = engine.ends[group + 3];
    // Blood's strip winding makes the far side counterclockwise.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.drawElementsInstanced(gl.TRIANGLE_STRIP, dome - start, gl.UNSIGNED_INT, start * 4, count);
    gl.disable(gl.CULL_FACE);
    gl.drawElementsInstanced(gl.TRIANGLE_STRIP, end - dome, gl.UNSIGNED_INT, dome * 4, count);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.drawElementsInstanced(gl.TRIANGLE_STRIP, dome - start, gl.UNSIGNED_INT, start * 4, count);
    gl.disable(gl.CULL_FACE);
  }
  return function draw(width, height, sparkCount, count, swarm) {
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    sea.use();
    gl.uniform4fv(seaCamera, camera);
    gl.uniform1f(aspect, width / height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    dust.use();
    gl.uniform1f(heightLoc, height);
    gl.bindVertexArray(snow);
    updateDust(count * 4);
    gl.drawArrays(gl.POINTS, 0, count);
    animal.use();
    gl.bindVertexArray(jelly);
    updateMesh();
    updateCamera();
    if (engine.state[11] > 0) drawAnimals(1, swarm);
    drawAnimals(0, 1);
    if (sparkCount > 0) {
      sparks.use();
      gl.uniform1f(cellHeight, height);
      gl.bindVertexArray(cells);
      for (let i = 0; i < 3; i++) attribute(5 + i, 4, 12, i * 4, 1);
      updateCells(sparkCount * 8);
      gl.drawArraysInstanced(gl.POINTS, 0, sparkCount, 1);
    }
  };
}
