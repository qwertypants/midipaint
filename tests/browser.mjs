// Run against a local static server. All MIDI events stay inside this page.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = new URL(process.argv[2]);
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
url.search = '?mode=tidal';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/INVALID_|GL_INVALID|still image|texture motion unavailable/i.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    const ports = new Map(['one', 'two'].map(id => [id, { id, name: id, state: 'connected' }]));
    window.devices = { inputs: ports };
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => window.devices });
    window.send = (...data) => {
      const port = ports.get(document.querySelector('#inputs').value);
      port.onmidimessage({ data: new Uint8Array(data) });
    };
    const gl = WebGL2RenderingContext.prototype;
    const uniforms = gl.uniform4fv;
    gl.uniform4fv = function (location, values, ...rest) {
      if (values.length === 16 && document.querySelector('.pulse-space')) {
        window.pulse = Array.from(values);
      }
      return uniforms.call(this, location, values, ...rest);
    };
    const draw = gl.drawArraysInstanced;
    gl.drawArraysInstanced = function (...args) {
      if (args[0] === this.POINTS) window.lastBurst = performance.now();
      return draw.apply(this, args);
    };
    const surface = gl.drawElementsInstanced;
    gl.drawElementsInstanced = function (...args) {
      if (args[4] > 1) window.swarmAt = performance.now();
      return surface.apply(this, args);
    };
  });
  const ready = (mode = 'tidal') => page.waitForSelector(`#space.${mode}-ready #textures`, { timeout: 8000 });
  await page.goto(url.href);
  await ready();
  assert.equal(await page.locator('#mode').inputValue(), 'tidal');
  await page.click('#connect');
  await page.click('#chord-toggle');
  await page.evaluate(() => {
    window.start = performance.now();
    for (const pitch of [60, 64, 67]) window.send(144, pitch, 100);
    window.clock = setInterval(() => window.send(248), 20);
  });
  await page.waitForFunction(() => window.lastBurst && document.querySelector('#chord-status').textContent === 'C');
  await page.evaluate(() => {
    clearInterval(window.clock);
    window.send(176, 64, 127);
    window.send(144, 67, 0);
  });
  await page.waitForFunction(() => window.swarmAt > window.start, null, { timeout: 4000 });
  await page.evaluate(() => window.send(176, 64, 0));
  await page.waitForFunction(() => document.querySelector('#chord-status').textContent !== 'C');
  await page.selectOption('#inputs', 'two');
  await page.waitForFunction(() => !document.querySelector('#chord-status').textContent);
  await page.evaluate(() => {
    window.send(159, 127, 96);
    window.send(175, 127, 120);
    window.send(239, 127, 127);
    window.send(207, 7);
    window.send(223, 102);
  });
  await page.waitForFunction(() => document.querySelector('#chord-status').textContent);
  await page.evaluate(() => {
    window.devices.inputs.get('two').state = 'disconnected';
    window.devices.onstatechange();
  });
  await page.waitForFunction(() => !document.querySelector('#chord-status').textContent);
  assert.equal(await page.locator('#inputs').inputValue(), 'one');

  for (const mode of ['tidal', 'pulse']) {
    if (mode === 'pulse') {
      // Enter with one sustained key and send more events while loading.
      await page.evaluate(() => {
        window.send(159, 48, 109);
        window.send(191, 64, 127);
        window.send(143, 48, 0);
        const picker = document.querySelector('#mode');
        picker.value = 'pulse';
        picker.dispatchEvent(new Event('change'));
        window.send(144, 64, 95);
        window.send(145, 79, 80);
        window.send(225, 127, 127);
      });
      await ready(mode);
      await page.waitForFunction(() => window.pulse?.[11] > 0 && window.pulse[5] > 0, null, { timeout: 5000 });
      await page.evaluate(() => window.send(191, 64, 0));
      await page.waitForFunction(() => window.pulse[11] === 0);
      await page.evaluate(() => window.send(255));
      await page.waitForFunction(() => window.pulse[4] === 0);
    }
    await page.click('#motion');
    const image = () => page.screenshot({ clip: { x: 440, y: 240, width: 400, height: 300 } });
    await page.waitForTimeout(410);
    const still = await image();
    await page.waitForTimeout(150);
    assert.ok(still.equals(await image()), 'paused scene must remain still');
    await page.click('#motion');
    await page.waitForTimeout(150);
    assert.ok(!still.equals(await image()), 'resume the scene');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const quiet = await image();
    await page.waitForTimeout(200);
    assert.ok(quiet.equals(await image()), 'reduced motion must remain still');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      window.ext = document.querySelector('#textures').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.ext.loseContext();
    });
    await page.waitForSelector('.' + mode + '-ready', { state: 'detached' });
    await page.evaluate(() => window.ext.restoreContext());
    await ready(mode);
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [2100, 900]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(([w, h]) => {
        const box = document.querySelector('#textures').getBoundingClientRect();
        return box.width === w && box.height === h;
      }, [width, height]);
      assert.ok(await page.evaluate(() =>
        document.querySelector('#motion').getBoundingClientRect().bottom <
        document.querySelector('#chord-name').getBoundingClientRect().top
      ), 'motion control must stay above the chord label');
    }
  }

  await page.setViewportSize({ width: 1220, height: 760 });
  for (const mode of ['forest', 'cavern', 'pipes', 'wormhole', 'freestyle', 'continuous']) {
    await page.selectOption('#mode', mode);
    await page.evaluate(() => window.send(144, 60, 100));
    await page.waitForSelector(mode === 'forest' ? '#forest:visible' : '.shader-active #textures:visible');
    await page.selectOption('#mode', 'tidal');
    await ready();
    await page.evaluate(() => window.send(128, 60, 80));
  }
  assert.equal(await page.evaluate(() => document.querySelector('#textures').getContext('webgl2').getError()), 0);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
  await page.context().setOffline(true);
  await page.reload();
  await ready();
  url.search = '?mode=pulse';
  await page.goto(url.href);
  await ready('pulse');
  assert.equal(await page.locator('#mode').inputValue(), 'pulse');
  assert.deepEqual(errors, []);

  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  for (const [mode, image] of [['pulse', 'pulse.jpg'], ['tidal', 'still.jpg']]) {
    url.search = '?mode=' + mode;
    await page.goto(url.href);
    await page.waitForFunction(name => getComputedStyle(document.querySelector('#space')).backgroundImage.includes(name), image);
    await page.evaluate(name => {
      const poster = new Image();
      poster.src = 'tidal/' + name;
      return poster.decode();
    }, image);
    assert.equal(await page.locator('.' + mode + '-ready').count(), 0);
  }
  await page.selectOption('#mode', 'forest');
  await page.waitForSelector('#forest:visible');
  console.log('Browser integration passed, including offline reload, context restore and static fallback.');
} finally {
  await browser.close();
}
