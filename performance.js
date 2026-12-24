'use strict';
const space = document.querySelector('#space');
const textures = document.querySelector('#textures');
const forestCanvas = document.querySelector('#forest');
const forest = createForest(forestCanvas);
const modePicker = document.querySelector('#mode');
const motionButton = document.querySelector('#motion');
const picture = document.querySelector('#picture');
const ambient = document.querySelector('#ambient');
const dust = document.querySelector('#dust');
const select = document.querySelector('#inputs');
const pipesDemo = document.querySelector('#pipes-demo');
const connect = document.querySelector('#connect');
const statusText = document.querySelector('#status');
const packs = [...new Set(materials.map(material => material.pack))];
const cavern = '03 Living Cavern';
const materialById = new Map(materials.map(material => [material.id, material]));
const worldTitle = document.querySelector('#world');
const held = new Set();
const sustained = new Set();
const pedals = new Set();
const velocities = new Map();
const fadeDuration = 2400;
const freestyleFadeDuration = 3400;
const portalHoldTime = 1450;
const portalTravelTime = 2.65;
const portalCrossing = .64;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let pack, deck, packDeck = [], mode = 'continuous', access, input;
let fadeStart = null, fadeLength = fadeDuration, strength = 0, energy = 0, attack = 0, phase = 0, lastTime = performance.now();
let register = 0, currentRegister = 0;
let started = false, notesInScene = 0, scene = 0;
let textureMotion, currentScene, paused = false;
const bloodScenes = new Map();
let bloodScene, bloodSession;
const isBloodMode = () => ['tidal', 'pulse', 'cortex'].includes(mode);
let ambientWorld, ambientLayer;
let portalChord, portalFlight;
const revealTargets = [0, 0, 0];
const layerReveal = [0, 0, 0];
const revealRates = [5.2, 9.6, 6.8];
const motionAllowed = () => !paused && !reducedMotion.matches;
import('./texture-motion.js').then(({ createTextureMotion }) => {
  textureMotion = createTextureMotion(textures, () => !isBloodMode() && motionAllowed());
  textureMotion.suspend(isBloodMode());
  if (currentScene) textureMotion.setScene(currentScene);
}).catch(error => console.warn('Painted Worlds texture motion unavailable.', error));

function stopBloodScene() {
  bloodSession = undefined;
  bloodScene?.dispose();
  bloodScene = undefined;
  space.classList.remove(mode + '-ready');
}

function bloodFailure(error) {
  stopBloodScene();
  console.warn(mode + ' is showing its still image.', error);
}

async function startBloodScene() {
  const pending = [];
  const session = bloodSession = { pending, ready: false };
  // Preserve keys already down at the mode handoff. Replay input received
  // while the module was compiling in the same order as the MIDI port.
  for (const channel of pedals) pending.push([176 + channel, 64, 127]);
  for (const key of [...held, ...sustained]) {
    const channel = Math.floor(key / 128);
    pending.push([144 + channel, key % 128, Math.round(velocities.get(key) * 127)]);
    if (sustained.has(key)) pending.push([128 + channel, key % 128, 0]);
  }
  try {
    if (!bloodScenes.has(mode)) {
      const { loadBloodScene } = await import('./tidal/renderer.js');
      if (bloodSession !== session) return;
      const result = await loadBloodScene(textures, noteColorUniform, mode);
      if (bloodSession !== session) return;
      bloodScenes.set(mode, result);
    }
    bloodScene = bloodScenes.get(mode);
    bloodScene.reset();
    for (const bytes of pending) bloodScene.input(bytes);
    pending.length = 0;
    session.ready = true;
  } catch (error) {
    if (bloodSession === session) bloodFailure(error);
  }
}

textures.addEventListener('webglcontextlost', event => {
  if (!isBloodMode()) return;
  event.preventDefault();
  space.classList.remove(mode + '-ready');
  bloodScene?.dispose();
});

function updateMotionPreference() {
  const allowed = motionAllowed();
  space.classList.toggle('motion-paused', !allowed);
  if (!allowed && ambientLayer) {
    for (const group of ambient.children) window.gsap?.killTweensOf(group);
    ambient.replaceChildren(ambientLayer);
    ambientLayer.style.opacity = 1;
  }
  textureMotion?.updateMotion();
}

motionButton.onclick = () => {
  paused = !paused;
  motionButton.textContent = paused ? '▶' : 'Ⅱ';
  motionButton.title = paused ? 'Resume motion' : 'Pause motion';
  motionButton.setAttribute('aria-label', motionButton.title);
  updateMotionPreference();
};
reducedMotion.addEventListener('change', updateMotionPreference);

function visibilityAt(time) {
  if (!started) return 0;
  if (fadeStart === null) return 1;
  return Math.max(0, 1 - (time - fadeStart) / fadeLength);
}
function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function setAmbient(world) {
  if (ambientWorld === world) return;
  ambientWorld = world;
  const palette = openingMaterials[world] ?? materials.filter(material => material.pack === world).slice(0, 2).map(material => material.id);
  const group = document.createElement('div');
  group.className = 'space-palette';
  for (const id of palette.slice(0, 2)) {
    const cloud = document.createElement('div');
    cloud.style.backgroundImage = 'url("assets/' + id + '.jpg")';
    group.append(cloud);
  }
  const old = ambientLayer;
  ambientLayer = group;
  ambient.append(group);
  if (motionAllowed() && window.gsap) {
    gsap.fromTo(group, { opacity: 0 }, { opacity: 1, duration: old ? 1.65 : 0.8, ease: 'sine.inOut' });
    if (old) gsap.to(old, { opacity: 0, duration: 1.65, ease: 'sine.inOut', overwrite: true, onComplete: () => old.remove() });
  } else {
    old?.remove();
  }
}

function makeDeck(world) {
  const palette = materials.filter(material => material.pack === world);
  const featured = openingMaterials[world] ?? [palette[0].id];
  const remaining = shuffled(palette.filter(material => !featured.includes(material.id)));
  return remaining.concat(featured.map(id => materialById.get(id)).reverse());
}

function choosePack(remaining) {
  if (!packDeck.length) packDeck = shuffled(packs);
  pack = packDeck.pop();
  if (!packDeck.length) {
    packDeck = shuffled(packs);
    if (packDeck.at(-1) === pack) packDeck.unshift(packDeck.pop());
  }
  deck = remaining ?? makeDeck(pack);
  worldTitle.textContent = pack.replace(/^\d+\s*/, '');
  setAmbient(pack);
}

function previewBeyond(world) {
  const id = openingMaterials[world]?.[0] ?? materials.find(material => material.pack === world)?.id;
  if (!id) return;
  const image = new Image();
  image.src = 'assets/' + id + '.jpg';
  return image;
}

function buildScene(world, palette, carry) {
  const layers = [];
  for (const [i, [x, y]] of [[20, 58], [54, 27], [82, 70]].entries()) {
    const material = palette[i];
    const layer = document.createElement('div');
    layer.className = 'layer';
    layer.style.setProperty('--x', x + '%');
    layer.style.setProperty('--y', y + '%');
    const preview = new Image();
    preview.src = 'assets/' + material.id + '.jpg';
    layer.style.backgroundImage = 'url("' + preview.src + '")';
    const full = new Image();
    full.crossOrigin = 'anonymous';
    full.onload = () => {
      layer.style.backgroundImage = 'url("' + full.src + '")';
    };
    const featured = openingMaterials[world];
    const hasMaps = featured?.includes(material.id);
    const base = 'assets/' + (world === cavern ? 'cavern/' : 'worlds/') + material.id;
    full.src = hasMaps ? base + '-BaseColor.png' : 'https://kennethfal-painted-worlds.static.hf.space/' + material.file;
    const surface = { element: layer, preview, full };
    if (hasMaps) {
      surface.normal = new Image();
      surface.normal.src = base + '-NormalDX.png';
      surface.height = new Image();
      surface.height.src = base + '-Height.png';
      if (i === 2 && material.id === featured[2]) {
        surface.mask = new Image();
        surface.mask.src = base + '-WeatherMask.png';
      }
    }
    layers.push(surface);
  }
  return { layers, carry, profile: worldProfiles[world] };
}

function presentScene(nextScene) {
  scene++;
  picture.replaceChildren(...nextScene.layers.map(layer => layer.element));
  currentScene = nextScene;
  textureMotion?.setScene(currentScene);
  notesInScene = 0;
}

function drawPalette(world, remaining) {
  return Array.from({ length: 3 }, () => {
    if (!remaining.length) remaining.push(...shuffled(materials.filter(material => material.pack === world)));
    return remaining.pop();
  });
}

function paintScene(carry) {
  const world = mode === 'cavern' ? cavern : pack;
  const palette = mode === 'cavern'
    ? openingMaterials[cavern].map(id => materialById.get(id))
    : drawPalette(world, deck);
  const newScene = buildScene(world, palette, carry);
  if (mode === 'freestyle') newScene.beyond = previewBeyond(packDeck.at(-1));
  presentScene(newScene);
}

function prepareDestination() {
  const world = packDeck.at(-1);
  const remaining = makeDeck(world);
  const nextScene = buildScene(world, drawPalette(world, remaining), 0);
  const destination = { world, remaining, scene: nextScene, ready: false };
  Promise.allSettled(nextScene.layers.map(layer => layer.preview.decode())).then(results => {
    nextScene.prepared = results.every(result => result.status === 'fulfilled');
    destination.ready = true;
  });
  return destination;
}

function observeChord(time) {
  if (mode !== 'freestyle') return;
  if (portalChord && portalChord.keys.filter(key => held.has(key) || sustained.has(key)).length < 3) portalChord = undefined;
  if (portalChord || portalFlight || held.size < 3) return;
  const keys = [...new Map(Array.from(held, key => [key % 128, key])).values()];
  if (keys.length < 3) return;
  portalChord = { keys, start: time, pack, used: false };
}

function advancePortal(time, dt) {
  if (mode !== 'freestyle') return 0;
  if (!portalFlight && portalChord && !portalChord.used && portalChord.pack === pack) {
    const heldFor = time - portalChord.start;
    if (heldFor >= 480 && !portalChord.destination) portalChord.destination = prepareDestination();
    if (heldFor >= portalHoldTime) {
      portalChord.used = true;
      portalFlight = { progress: 0, destination: portalChord.destination, crossed: false, keys: portalChord.keys, speed: .72 };
      revealTargets[0] = 1;
      fadeStart = null;
    }
  }
  if (!portalFlight) return 0;
  const flight = portalFlight;
  const keys = flight.keys.filter(key => held.has(key) || sustained.has(key));
  const touch = keys.reduce((sum, key) => sum + (velocities.get(key) ?? 0), 0) / Math.max(1, keys.length);
  const targetSpeed = keys.length >= 3 ? .52 + touch ** 1.6 * 1.58 : .48;
  flight.speed += (targetSpeed - flight.speed) * (1 - Math.exp(-dt * 5));
  const animate = motionAllowed() && textureMotion?.isDrawing();
  flight.progress = Math.min(flight.destination.ready || flight.crossed ? 1 : portalCrossing - .01,
    flight.progress + (animate ? dt * flight.speed / portalTravelTime : 1));
  if (flight.progress >= portalCrossing && !flight.crossed) {
    const destination = flight.destination;
    choosePack(destination.remaining);
    const incoming = destination.scene;
    incoming.beyond = previewBeyond(packDeck.at(-1));
    presentScene(incoming);
    revealTargets.fill(1);
    layerReveal.fill(1);
    flight.crossed = true;
  }
  if (flight.progress >= 1) {
    portalFlight = undefined;
    updateSilence(time);
    return 0;
  }
  return flight.progress;
}
function noteOn(channel, pitch, velocity) {
  const time = performance.now();
  const quiet = !held.size && !sustained.size;
  const emerge = quiet && visibilityAt(time) <= 0;
  const layered = mode === 'freestyle' && emerge && !portalFlight;
  if (layered) {
    if (started) choosePack();
    revealTargets.fill(0);
    layerReveal.fill(0);
  }
  if (mode !== 'forest' && !isBloodMode() && !portalFlight && (!currentScene || (mode !== 'cavern' && ((started && quiet && mode === 'freestyle') || notesInScene >= 12)))) {
    paintScene(visibilityAt(time));
  }
  started = true;
  fadeStart = null;
  const key = channel * 128 + pitch;
  held.add(key);
  velocities.set(key, velocity / 127);
  sustained.delete(key);
  chordLabel.update(held, sustained);
  if (isBloodMode()) return;
  register = Math.max(-1, Math.min(1, (pitch - 60) / 36));
  strength = velocity / 127;
  if (mode === 'freestyle') revealFromNote(pitch, strength);
  observeChord(time);
  if (mode === 'forest') forest.plant(pitch, strength);
  else textureMotion?.strike(key, strength, time, quiet, emerge, mode === 'pipes');
  attack = Math.min(1, attack + strength * .5);
  if (mode !== 'forest') notesInScene++;
}
function revealFromNote(pitch, velocity) {
  const layer = pitch < 55 ? 0 : 1;
  revealTargets[layer] = Math.max(revealTargets[layer], Math.min(1, 0.65 + 0.36 * velocity + 0.15 * revealTargets[layer]));

  if (held.size < 3 || new Set(Array.from(held, key => key % 128)).size < 3) return;
  const foreground = Math.min(1, 0.78 + 0.17 * chordSpread() + 0.12 * velocity);
  revealTargets[2] = Math.max(revealTargets[2], foreground);
}
function updateSilence(time = performance.now()) {
  if (!portalFlight && started && !held.size && !sustained.size && fadeStart === null) {
    fadeStart = time;
    fadeLength = mode === 'freestyle' ? freestyleFadeDuration : fadeDuration;
  }
}
function releaseChannel(set, channel) {
  for (const key of set) if (Math.floor(key / 128) === channel) set.delete(key);
}
function midi(event) {
  if (bloodSession) {
    if (bloodSession.ready) bloodScene.input(event.data);
    else bloodSession.pending.push(event.data);
  }
  const [status, pitch, value] = event.data;
  const type = status >> 4, channel = status & 15, key = channel * 128 + pitch;
  if (type === 9 && value > 0) return noteOn(channel, pitch, value);
  const before = held.size + sustained.size;
  if (type === 8 || type === 9) {
    if (held.delete(key) && pedals.has(channel)) sustained.add(key);
  } else if (type === 11 && pitch === 64 && value >= 64) {
    pedals.add(channel);
  } else if (type === 11 && (pitch === 64 || pitch === 121)) {
    pedals.delete(channel);
    releaseChannel(sustained, channel);
  } else if (type === 11 && (pitch === 120 || pitch >= 123)) {
    for (const note of held) if (Math.floor(note / 128) === channel && pitch !== 120 && pedals.has(channel)) sustained.add(note);
    releaseChannel(held, channel);
    if (pitch === 120) releaseChannel(sustained, channel);
  } else if (status === 255) {
    held.clear(); sustained.clear(); pedals.clear(); velocities.clear();
  } else return;
  // Continuous messages (including half-pedaling) must not postpone chord labels.
  if (before !== held.size + sustained.size) chordLabel.update(held, sustained);
  observeChord(performance.now());
  updateSilence();
}
function bind(port) {
  if (input === port) return;
  if (bloodSession) {
    bloodSession.pending.length = 0;
    bloodScene?.reset();
  }
  if (input) input.onmidimessage = null;
  held.clear(); sustained.clear(); pedals.clear(); velocities.clear(); portalChord = undefined; updateSilence();
  chordLabel.update(held, sustained);
  input = port;
  if (input) input.onmidimessage = midi;
}
function refreshInputs() {
  const ports = [...access.inputs.values()].filter(port => port.state !== 'disconnected');
  const active = ports.find(port => port.id === input?.id) || ports[0];
  select.replaceChildren(...ports.map(port => new Option(port.name || 'MIDI keyboard', port.id)));
  bind(active);
  if (active) select.value = active.id;
  select.hidden = ports.length < 2;
  connect.hidden = true;
  statusText.textContent = active ? 'Listening · ' + (active.name || 'MIDI keyboard') : 'Waiting for a USB-C MIDI keyboard…';
}
select.onchange = () => { bind(access.inputs.get(select.value)); refreshInputs(); };
connect.onclick = async () => {
  connect.disabled = true;
  try {
    if (!navigator.requestMIDIAccess) throw new Error('Open in Chrome using localhost or HTTPS.');
    access = await navigator.requestMIDIAccess();
    access.onstatechange = refreshInputs;
    refreshInputs();
    if (!currentScene && !isBloodMode()) paintScene(0);
  } catch (error) {
    statusText.textContent = error.name === 'NotAllowedError' ? 'Allow MIDI access in Chrome, then reconnect.' : error.message;
  } finally { connect.disabled = false; }
};
let pipeDemoTimers = [];
const pipeDemoKeys = new Set();

function stopPipeDemo() {
  pipeDemoTimers.forEach(clearTimeout);
  pipeDemoTimers = [];
  for (const pitch of pipeDemoKeys) midi({ data: [143, pitch, 0] });
  pipeDemoKeys.clear();
  pipesDemo.disabled = false;
}

pipesDemo.onclick = () => {
  if (!motionAllowed()) {
    statusText.textContent = 'Enable motion to see the pipes.';
    return;
  }
  pipesDemo.disabled = true;
  const notes = [43, 55, 62, 67, 60, 48];
  const schedule = (delay, callback) => pipeDemoTimers.push(setTimeout(callback, delay));
  notes.forEach((pitch, i) => {
    schedule(i * 240, () => {
      pipeDemoKeys.add(pitch);
      midi({ data: [159, pitch, 82 + i * 5] });
    });
    schedule(i * 240 + 950, () => {
      midi({ data: [143, pitch, 0] });
      pipeDemoKeys.delete(pitch);
    });
  });
  schedule(3500, stopPipeDemo);
};

function setMode(value) {
  if (mode === value) return;
  if (mode === 'pipes') stopPipeDemo();
  if (isBloodMode()) stopBloodScene();
  const changeScene = [value, mode].some(item => ['cavern', 'pipes', 'wormhole'].includes(item));
  mode = value;
  space.classList.toggle('tidal-space', mode === 'tidal');
  space.classList.toggle('cortex-space', mode === 'cortex');
  space.classList.toggle('pulse-space', mode === 'pulse');
  textureMotion?.suspend(isBloodMode());
  if (isBloodMode()) startBloodScene();
  portalFlight = portalChord = undefined;
  updateSilence();
  space.classList.toggle('dimensional-space', mode === 'freestyle');
  if (mode === 'freestyle' && visibilityAt(performance.now()) > 0) {
    layerReveal.fill(1);
    revealTargets.fill(1);
  }
  modePicker.value = mode;
  forestCanvas.hidden = mode !== 'forest';
  pipesDemo.hidden = mode !== 'pipes';
  if (!isBloodMode() && (changeScene || (!currentScene && started && mode !== 'forest'))) {
    worldTitle.textContent = mode === 'cavern' ? 'Living Cavern' : pack.replace(/^\d+\s*/, '');
    setAmbient(mode === 'cavern' ? cavern : pack);
    paintScene(0);
  }
}

modePicker.onchange = () => setMode(modePicker.value);

function chordSpread() {
  if (held.size < 2) return 0;
  let low = 127;
  let high = 0;
  for (const key of held) {
    const pitch = key % 128;
    low = Math.min(low, pitch);
    high = Math.max(high, pitch);
  }
  return Math.min(1, (high - low) / 38) * Math.min(1, (held.size - 1) / 3);
}
function frame(time) {
  const dt = Math.max(0, Math.min(.1, (time - lastTime) / 1000));
  lastTime = time;
  if (isBloodMode()) {
    if (bloodSession?.ready && !document.hidden) {
      try {
        space.classList.toggle(mode + '-ready', bloodScene.draw(dt, motionAllowed()));
      } catch (error) { bloodFailure(error); }
    }
    requestAnimationFrame(frame);
    return;
  }
  if (mode === 'forest') {
    attack *= Math.exp(-dt * 2);
    const target = held.size || sustained.size ? strength + attack : 0;
    energy += (target - energy) * (1 - Math.exp(-dt * 10));
    forest.render(dt, energy, motionAllowed());
    requestAnimationFrame(frame);
    return;
  }
  const travel = advancePortal(time, dt);
  const pipes = mode === 'pipes';
  const wormhole = mode === 'wormhole';
  const visibility = pipes || wormhole ? 1 : visibilityAt(time);
  attack *= Math.exp(-dt * 2);
  energy += ((strength + attack) * ((pipes || wormhole) && !held.size && !sustained.size ? 0 : visibility) - energy) * (1 - Math.exp(-dt * 10));
  currentRegister += (register - currentRegister) * (1 - Math.exp(-dt * 4));
  phase += dt * (.14 + energy);
  picture.style.opacity = visibility * (.45 + Math.min(.55, energy));
  const spread = chordSpread();
  const animate = motionAllowed();
  const cinematic = mode === 'freestyle';
  if (cinematic) {
    for (let i = 0; i < layerReveal.length; i++) {
      const step = animate ? 1 - Math.exp(-dt * revealRates[i]) : 1;
      layerReveal[i] += (revealTargets[i] - layerReveal[i]) * step;
    }
  }
  const coverage = cinematic ? layerReveal[0] * .37 + layerReveal[1] * .28 + layerReveal[2] * .35 : 1;
  ambient.style.opacity = .74 - visibility * coverage * (cinematic ? .61 : .43) + Math.min(cinematic ? .04 : .16, energy * .12);
  dust.style.opacity = .65 - visibility * coverage * .34 + Math.min(.14, energy * .10);
  const charge = cinematic && portalChord && !portalChord.used
    ? Math.min(1, (time - portalChord.start) / portalHoldTime)
    : 0;
  textureMotion?.render({
    time, dt, visibility, energy, spread, held, sustained, ringing: !held.size, cinematic: wormhole ? 3 : pipes ? 2 : Number(cinematic), layerReveal, travel, charge, travelSpeed: portalFlight?.speed ?? 0,
  });
  if (visibility && !space.classList.contains('shader-active')) Array.from(picture.children).forEach((layer, i) => {
    layer.style.opacity = cinematic ? layerReveal[i] * Math.min(1, visibility * (3.8 - i * 1.23)) : 1;
    if (!animate) return;
    const sway = Math.sin(phase + i * 2);
    layer.style.transform = 'translate(' + sway * (2 + energy * 3) + '%, ' + (Math.cos(phase + i) * 2 - currentRegister * (i + 1)) + '%) scale(' + (1 + energy * .12) + ')';
  });
  requestAnimationFrame(frame);
}
choosePack();
const params = new URLSearchParams(location.search);
if (params.get('scene') === 'living-cavern') setMode('cavern');
else if (['freestyle', 'pipes', 'wormhole', 'forest', 'tidal', 'pulse', 'cortex'].includes(params.get('mode'))) setMode(params.get('mode'));
requestAnimationFrame(frame);
