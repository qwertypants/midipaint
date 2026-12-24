import { Renderer, Program, Mesh, Triangle, Texture } from './vendor/ogl.js';
import { fragment, vertex } from './texture-shaders.js';

const noteCount = 8;
const pipeCount = 24;

export function createTextureMotion(canvas, motionAllowed) {
  const scope = canvas.parentElement;
  const clock = { morph: 1, pitch: 0, bloom: 0, touch: 0 };
  const notes = new Array(noteCount);
  const noteUniform = new Array(noteCount * 4).fill(0);
  const pipes = new Map();
  const pipeUniform = new Array(pipeCount * 4).fill(0);
  let noteIndex = 0;
  let gpu, current, previous, next, requested, unreadable;
  let previousVisibility = 0;
  let renderedVisibility = 0;
  let flow = 0, opening = 0, resonance = 0;
  let lastWidth = 0, lastHeight = 0;
  let hasStruck = false;
  let suspended = false;
  let wormholeChordAt = null;
  let wormholeChordHeld = false;

  function upload(scene) {
    const { layers, profile } = scene;
    const texture = image => new Texture(gpu.gl, {
      image,
      generateMipmaps: true,
      minFilter: gpu.gl.LINEAR_MIPMAP_LINEAR,
    });
    const textures = layers.map(layer => texture(layer.full.complete && layer.full.naturalWidth ? layer.full : layer.preview));
    const mapped = layers.map(layer => Number(Boolean(layer.normal?.complete && layer.normal.naturalWidth && layer.height?.complete && layer.height.naturalWidth)));
    const normals = layers.map((layer, i) => mapped[i] ? texture(layer.normal) : textures[i]);
    const heights = layers.map((layer, i) => mapped[i] ? texture(layer.height) : textures[i]);
    const masked = Boolean(layers[2].mask?.complete && layers[2].mask.naturalWidth);
    const mask = masked ? texture(layers[2].mask) : textures[2];
    const beyond = scene.beyond ? texture(scene.beyond.complete && scene.beyond.naturalWidth ? scene.beyond : layers[0].preview) : textures[0];
    return {
      source: scene, layers, world: profile.slice(0, 4), tilt: profile[4],
      textures, normals, heights, mask, mapped, masked, beyond,
    };
  }

  function release(scene) {
    if (!scene) return;
    const textures = new Set([...scene.textures, ...scene.normals, ...scene.heights, scene.mask, scene.beyond]);
    for (const texture of textures) gpu.gl.deleteTexture(texture.texture);
  }

  function begin(scene, carry) {
    release(previous);
    previous = current;
    previousVisibility = carry;
    current = scene;
    gsap.killTweensOf(clock, 'morph');
    clock.morph = previous && carry > 0 ? 0 : 1;
    if (clock.morph < 1) {
      gsap.to(clock, { morph: 1, duration: 0.98, ease: 'power2.inOut' });
    }
  }

  function mount() {
    if (suspended || !motionAllowed()) return;
    try {
      const renderer = new Renderer({
        canvas, alpha: true, premultipliedAlpha: false,
        depth: false, antialias: false, webgl: 2, dpr: 1,
      });
      const gl = renderer.gl;
      if (!renderer.isWebgl2) return;
      const uniforms = {
        uBefore: { value: [] }, uAfter: { value: [] }, uNotes: { value: noteUniform }, uNoteColors: { value: noteColorUniform }, uPipes: { value: pipeUniform },
        uNormals: { value: [] }, uHeights: { value: [] }, uEffectMask: { value: null }, uBeyond: { value: null },
        uMapped: { value: [] }, uWorld: { value: [] }, uReveal: { value: [0, 0, 0] },
      };
      for (const name of ['Aspect', 'Flow', 'Energy', 'Pitch',
        'Visibility', 'PreviousVisibility', 'Morph', 'Bloom', 'Touch', 'Opening', 'Resonance', 'Tilt', 'Masked', 'Cinematic', 'Travel', 'Charge', 'TravelSpeed', 'ChordAge', 'ChordGlow']) {
        uniforms['u' + name] = { value: 0 };
      }
      const program = new Program(gl, { vertex, fragment, uniforms, depthTest: false, depthWrite: false });
      if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) {
        program.remove();
        return;
      }
      gpu = { renderer, gl, uniforms, mesh: new Mesh(gl, { geometry: new Triangle(gl), program }) };
      lastWidth = lastHeight = 0;
      if (requested) prepare(requested);
    } catch (error) {
      console.warn('Painted Worlds WebGL setup failed.', error);
    }
  }

  function conceal() {
    scope.classList.remove('shader-active');
  }

  // The two renderers share a canvas. Rebuild OGL's state cache after
  // a handoff, even when the viewport dimensions haven't changed.
  function suspend(value) {
    if (suspended === value) return;
    suspended = value;
    if (!value) return mount();
    conceal();
    gsap.killTweensOf(clock);
    if (gpu) {
      release(previous);
      release(current);
      gpu.mesh.geometry.remove();
      gpu.mesh.program.remove();
    }
    gpu = previous = current = next = undefined;
    notes.fill(undefined);
    pipes.clear();
    renderedVisibility = 0;
    clock.morph = 1;
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    conceal();
    gsap.killTweensOf(clock, 'morph');
    gpu = current = previous = next = undefined;
  });
  canvas.addEventListener('webglcontextrestored', mount);

  async function prepare(scene) {
    const target = gpu;
    try {
      await Promise.all(scene.layers.map(layer => layer.preview.decode()));
      const maps = scene.layers.flatMap(layer => layer.normal
        ? [layer.full, layer.normal, layer.height, layer.mask].filter(Boolean)
        : []);
      await Promise.allSettled(maps.map(image => image.decode()));
    } catch {
      unreadable = scene;
      if (requested === scene) conceal();
      return;
    }
    if (requested === scene && gpu === target && gpu) next = scene;
  }

  function setScene(scene) {
    requested = scene;
    if (!hasStruck) clock.bloom = 1;
    if (gpu && scene.prepared) next = scene;
    else if (gpu) prepare(scene);
  }

  function strike(key, velocity, time, enter, emerge, pipeMode) {
    if (!motionAllowed()) return;
    if (pipeMode) {
      pipes.delete(key);
      pipes.set(key, { time, velocity, released: null });
      if (pipes.size > pipeCount) pipes.delete(pipes.keys().next().value);
    }
    if (emerge || (!hasStruck && enter)) {
      gsap.killTweensOf(clock, 'bloom');
      clock.bloom = 0;
      clock.touch = velocity;
    }
    hasStruck = true;
    const pitch = key % 128;
    const register = Math.max(0, Math.min(1, (pitch - 36) / 53));
    notes[noteIndex] = { key, pitch, y: 0.24 + (pitch % 12) / 12 * 0.52, time, velocity };
    noteIndex = (noteIndex + 1) % noteCount;
    gsap.to(clock, { pitch: register * 2 - 1, duration: 0.64, ease: 'power3.out', overwrite: 'auto' });
    gsap.to(clock, { touch: velocity, duration: 0.26, ease: 'power2.out', overwrite: 'auto' });
    if (enter) {
      gsap.to(clock, { bloom: 1, duration: emerge ? 0.91 - velocity * 0.72 : 0.55 - velocity * 0.25, ease: 'power3.out', overwrite: 'auto' });
    }
  }

  function updateMotion() {
    if (!motionAllowed()) {
      conceal();
      notes.fill(undefined);
      pipes.clear();
      noteUniform.fill(0);
      gsap.killTweensOf(clock);
      clock.morph = 1;
      clock.bloom = 1;
    } else if (!gpu) mount();
  }

  function render({ time, dt, visibility, energy, spread, held, sustained, ringing, cinematic, layerReveal, travel, charge, travelSpeed }) {
    if (!gpu || !motionAllowed() || (unreadable && unreadable === requested)) return;
    if (next && next !== requested) next = undefined;
    if (next && (clock.morph >= 1 || !next.carry)) {
      begin(upload(next), next.carry);
      next = undefined;
    }
    if (!current) return;

    if (current.source !== requested && !requested.carry) {
      // Leave the canvas clear while the next world loads after a full dissolve.
      if (renderedVisibility > 0) gpu.gl.clear(gpu.gl.COLOR_BUFFER_BIT);
      renderedVisibility = 0;
      return;
    }

    const { renderer, uniforms, mesh } = gpu;
    if (visibility <= 0 && renderedVisibility <= 0) return;
    const width = scope.clientWidth;
    const height = scope.clientHeight;
    if (!width || !height) return;
    if (width !== lastWidth || height !== lastHeight) {
      const scale = Math.min(devicePixelRatio, 1.25, Math.sqrt(1_250_000 / (width * height)));
      renderer.dpr = scale;
      renderer.setSize(width, height);
      lastWidth = width;
      lastHeight = height;
    }

    for (const scene of [current, previous]) {
      scene?.layers.forEach((layer, i) => {
        if (layer.full.complete && layer.full.naturalWidth) scene.textures[i].image = layer.full;
      });
    }
    notes.forEach((note, i) => {
      if (!note) return;
      const age = Math.max(0, (time - note.time) / 1000);
      const bass = note.pitch < 55;
      const pitchClass = note.pitch % 12;
      const decay = Math.exp(-(bass ? 1.45 : 2.4) * age);
      const tail = sustained.has(note.key) ? 0.24 : 0;
      const strength = note.velocity ** 1.4;
      const amplitude = strength * Math.max(decay, tail);
      const offset = i * 4;
      noteUniform[offset] = 0.17 + pitchClass / 11 * 0.66;
      noteUniform[offset + 1] = bass ? 0.22 : 0.51 + note.y * 0.42;
      noteUniform[offset + 2] = age;
      noteUniform[offset + 3] = amplitude < 0.005 ? 0 : amplitude * (bass ? -1 : 1);
    });
    if (cinematic === 2) {
      pipeUniform.fill(0);
      let i = 0;
      for (const [key, pipe] of pipes) {
        if (pipe.released === null && !held.has(key) && !sustained.has(key)) pipe.released = time;
        const release = pipe.released === null ? 0 : (time - pipe.released) / 1350;
        if (release >= 1) {
          pipes.delete(key);
          continue;
        }
        pipeUniform[i++] = key + 1;
        pipeUniform[i++] = Math.max(0, (time - pipe.time) / 1000);
        pipeUniform[i++] = release;
        pipeUniform[i++] = pipe.velocity;
      }
    } else {
      pipes.clear();
    }
    const pedalTail = ringing && sustained.size > 0;
    const closingRate = pedalTail ? 0.52 : 3.6;
    opening += (spread - opening) * (1 - Math.exp(-dt * (spread > opening ? 10 : closingRate)));
    resonance += ((sustained.size ? 1 : 0) - resonance) * (1 - Math.exp(-dt * 4));
    const glide = pedalTail ? 0.23 : 1;
    flow += dt * (0.22 + energy * 1.7) * glide;
    uniforms.uBefore.value = previous?.textures ?? current.textures;
    uniforms.uAfter.value = current.textures;
    uniforms.uNormals.value = current.normals;
    uniforms.uHeights.value = current.heights;
    uniforms.uEffectMask.value = current.mask;
    const preview = current.source.beyond;
    if (preview?.complete && preview.naturalWidth) current.beyond.image = preview;
    uniforms.uBeyond.value = current.beyond;
    uniforms.uMapped.value = current.mapped;
    uniforms.uMasked.value = Number(current.masked);
    uniforms.uWorld.value = current.world;
    uniforms.uTilt.value = current.tilt;
    uniforms.uOpening.value = opening;
    uniforms.uResonance.value = resonance;
    uniforms.uAspect.value = width / height;
    uniforms.uFlow.value = flow;
    uniforms.uEnergy.value = Math.min(1.4, energy);
    uniforms.uPitch.value = clock.pitch;
    uniforms.uVisibility.value = visibility;
    uniforms.uPreviousVisibility.value = previousVisibility;
    uniforms.uMorph.value = clock.morph;
    uniforms.uBloom.value = clock.bloom;
    uniforms.uReveal.value = layerReveal;
    if (cinematic === 3) {
      const chord = held.size >= 3 && new Set(Array.from(held, key => key % 128)).size >= 3;
      if (chord && !wormholeChordHeld) wormholeChordAt = time;
      wormholeChordHeld = chord;
    } else {
      wormholeChordAt = null;
      wormholeChordHeld = false;
    }
    const chordAge = wormholeChordAt === null ? 10 : Math.max(0, (time - wormholeChordAt) / 1000);
    uniforms.uChordAge.value = chordAge;
    uniforms.uChordGlow.value = wormholeChordHeld ? .65 + opening * .35 : Math.exp(-chordAge * 2.1);
    uniforms.uCinematic.value = Number(cinematic);
    uniforms.uTravel.value = travel;
    uniforms.uTravelSpeed.value = travelSpeed;
    uniforms.uCharge.value = charge;
    uniforms.uTouch.value = clock.touch;
    try {
      renderer.render({ scene: mesh });
    } catch (error) {
      conceal();
      release(current);
      release(previous);
      mesh.geometry.remove();
      mesh.program.remove();
      gpu = current = previous = next = undefined;
      console.warn('Painted Worlds switched to the image fallback.', error);
      return;
    }
    if (clock.morph >= 1 && previous) {
      release(previous);
      previous = undefined;
    }
    renderedVisibility = visibility;
    scope.classList.add('shader-active');
  }

  mount();
  return { setScene, strike, render, suspend, updateMotion, isDrawing: () => Boolean(gpu && current) };
}
