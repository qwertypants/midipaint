# MIDI Paint

Play a MIDI keyboard to reveal and travel through 3D worlds made from KennethFal’s Painted Worlds materials. Bass brings in distant shapes, higher notes light up surfaces, and chords open the foreground.

[**Open MIDI Paint**](https://qwertypants.github.io/midipaint/) · [Open Freestyle](https://qwertypants.github.io/midipaint/?mode=freestyle) · [Watch the 21-second Freestyle preview](https://raw.githubusercontent.com/qwertypants/midipaint/main/docs/freestyle-preview.mp4)

![Freestyle arriving inside Canopy Floor, with textured surfaces surrounding the camera](docs/freestyle.jpg)

## Play

Open the site in Chrome, connect your USB MIDI keyboard, and select **Connect MIDI keyboard**. Allow MIDI access if prompted. Use your keyboard or another instrument app for piano sound.

- **Continuous** reveals different materials from the same world as you play.
- **Freestyle** lets each phrase build the scene. Hold three or more notes for about 1.5 seconds to travel through the portal. The sustain pedal can keep the chord ringing, and harder strikes make the crossing faster. Release the last note or the pedal to let the scene dissolve.
- **Living Cavern** gives you a fixed scene to explore.
- **Endless Forest** flies forward over rolling hills. Play MIDI notes to pick up speed and grow trees across the slopes. Higher notes plant closer trees, and harder strikes grow taller ones.
- **Tidal Bloom** lights a translucent jellyfish from within. Hold three distinct notes for 600 ms to wake the swarm. [Watch the silent 12-second preview](docs/tidal-preview.mp4).
- **Crimson Current** takes you inside a pulsing blood vessel. [Watch the silent 12-second preview](docs/pulse-preview.mp4).
- **Electric Cortex** sends sparks across a network of branching neurons.

## Electric Cortex

Choose **Electric Cortex** or open `?mode=cortex`. The tissue moves quietly between notes. Only note attacks fire synapses. Each note sends out a golden shockwave. Each pitch fires one of 36 neurons. Strike harder for a brighter, faster impulse along four axons. Watch for a gold flash at each receiving cell. Chords fire several pathways together, sustain prolongs the glow and modulation speeds transmission.

Blood tracks the voices and up to 96 simultaneous impulses. Canvas 2D draws the branching tissue and traveling light. Pause and reduced motion freeze the network.

## Crimson Current

Choose **Crimson Current** or open the app with `?mode=pulse`. Follow the red cells as they roll past the lens. Low notes send a pressure wave down the vessel. High notes brighten the suspended particles. Hold three distinct pitches for 600 ms to light up the branching capillaries. Sustain keeps that glow alive.

Pitch bend steers the current. Modulation speeds the flow and aftertouch stretches the cells. Program changes shift the highlights from amber to rose. All 16 channels on the selected input feed the same [Blood](https://blood-lang.org/) MIDI engine as Tidal Bloom.

Blood builds the vessel, the dimpled cell surface and each cell’s position and orientation. It also computes the pulse, camera and up to 9,600 particles. WebGL2 shades the surfaces and adds depth of field and bloom. The renderer adjusts resolution up to 4K as performance allows. Pause and reduced motion keep the view still. A captured frame is available offline if WebGL2 or WebAssembly is unavailable.

## Tidal Bloom

Choose **Tidal Bloom** or open the app with `?mode=tidal`. Play low notes to contract the bell and send out ripples. Play high notes for showers of sparks. Strike harder to send brighter light down the tendrils. The sustain pedal keeps the swarm awake. Try pitch bend, modulation and aftertouch while holding a chord.

The scene responds to all 16 channels on the selected input. Expression and volume shape brightness, pan moves the jellyfish, and program changes shift its colors. Other controls affect the current. Clock, transport and other system traffic produce subtle changes in the water. The app uses standard Web MIDI access without SysEx. Press **C** for chord names and **U** to hide or restore the controls.

[Blood](https://blood-lang.org/) computes the 3D surfaces, tendril physics, camera, particles and MIDI responses. WebGL2 lights and composites the scene. Rendering adapts to frame rate, up to 4K, 80,000 particles and 24 smaller jellyfish. Reduced motion keeps the scene still. Without WebGL2 or WebAssembly, a frame captured from the scene appears instead.

## Build and check the Blood modes

The release WebAssembly module is included. To rebuild, use Blood 0.0.21 on PATH, Clang with a wasm32 target and `wasm-ld`. Set `BLOOD_CC` or `BLOOD_WASM_LD` to override those tools. The script also checks the active Rust toolchain for a linker.

```sh
sh tidal/build.sh
node tests/tidal.mjs
node tests/pulse.mjs
node tests/cortex.mjs
```

The build runs Blood tests, type checking and linting. Keep `tidal/tidal.wasm` with its sources and increment the service worker cache revision when changing the app shell.

For browser checks, serve the repository with `python3 -m http.server 8000 --bind 127.0.0.1`. In another terminal with Node 22.18+ and Google Chrome, run the following. The test uses simulated MIDI ports and an isolated browser profile.

```sh
npm install --prefix tests --no-save --no-package-lock playwright
node tests/browser.mjs http://127.0.0.1:8000/
```

## Materials

The visualizer uses original textures from [KennethFal’s Painted Worlds studio](https://kennethfal-painted-worlds.static.hf.space/). See the [asset credits](assets/SOURCE.txt) and [material license](assets/LICENSE) for details.
