// The host only transports bytes. Blood owns the layout, topology, MIDI
// envelopes, animation, camera transforms and all particle positions.
export function createEngine(wasm, palette) {
  wasm.__wasm_call_ctors?.();
  const blocks = Array.from({ length: 9 }, (_, i) => {
    const n = wasm.tidal_size(i);
    const p = wasm.blood_alloc(n * 4, 16) >>> 0;
    if (!p) throw Error('Tidal Bloom could not allocate scene memory');
    return [p, n];
  });
  const [state, joints, mesh, indices, ends, instances, dust, colors, sparks] = blocks;
  const view = (block, Type = Float32Array) => new Type(wasm.memory.buffer, ...block);
  view(colors).set(palette);
  view(state).fill(0);
  view(joints).fill(0);
  wasm.tidal_topology(...indices, ...ends);
  wasm.tidal_seed(...dust);
  const reset = () => wasm.tidal_reset(...state);
  reset();
  const geometry = [...state, ...joints, ...mesh, ...instances];
  return {
    state: view(state).subarray(0, 16), mesh: view(mesh), indices: view(indices, Uint32Array),
    ends: view(ends, Uint32Array), instances: view(instances), dust: view(dust), sparks: view(sparks), reset,
    input([status, a = 0, b = 0]) { wasm.tidal_input(...state, status, a, b); },
    frame(dt, aspect, count) {
      const length = Math.min(dust[1], count * 4);
      return wasm.tidal_frame(...geometry, dust[0], length, ...colors, ...sparks, dt, aspect);
    },
  };
}
