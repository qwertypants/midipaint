// The host only transports bytes. Blood owns the layout, topology, MIDI
// envelopes, animation, camera transforms and all particle positions.
export function createEngine(wasm, palette, mode = 'tidal') {
  wasm.__wasm_call_ctors?.();
  const pulse = mode === 'pulse';
  const cortex = mode === 'cortex';
  const size = cortex ? i => i ? wasm.tidal_cortex_size() : wasm.tidal_size(0)
    : pulse ? wasm.tidal_pulse_size : wasm.tidal_size;
  const blocks = Array.from({ length: cortex ? 2 : pulse ? 8 : 9 }, (_, i) => {
    const n = size(i);
    const p = wasm.blood_alloc(n * 4, 16) >>> 0;
    if (!p) throw Error('Blood could not allocate scene memory');
    return [p, n];
  });
  const view = (block, Type = Float32Array) => new Type(wasm.memory.buffer, ...block);
  const [state] = blocks;
  view(state).fill(0);
  const reset = () => wasm.tidal_reset(...state);
  reset();
  const midi = {
    state: view(state).subarray(0, 16), reset,
    input([status, a = 0, b = 0]) { wasm.tidal_input(...state, status, a, b); },
  };
  if (cortex) {
    const net = blocks[1];
    const activity = view(net);
    activity.fill(0);
    return {
      state: midi.state, activity,
      reset() { reset(); activity.fill(0); },
      input([status, a = 0, b = 0]) { wasm.tidal_cortex_input(...state, ...net, status, a, b); },
      frame(dt) { wasm.tidal_cortex_frame(...state, ...net, dt); },
    };
  }
  if (pulse) {
    const [, wall, wallIds, cell, cellIds, instances, motes, camera] = blocks;
    wasm.tidal_pulse_topology(...wallIds, ...cell, ...cellIds);
    view(camera).fill(0);
    const geometry = [...state, ...wall, ...instances, ...camera];
    return {
      ...midi,
      wall: view(wall), wallIds: view(wallIds, Uint32Array), cell: view(cell),
      cellIds: view(cellIds, Uint32Array), instances: view(instances),
      motes: view(motes), camera: view(camera).subarray(0, 4),
      frame(dt, aspect, count) {
        const length = Math.min(motes[1], count * 4);
        return wasm.tidal_pulse_frame(...geometry, motes[0], length, dt, aspect);
      },
    };
  }
  const [, joints, mesh, indices, ends, instances, dust, colors, sparks] = blocks;
  view(colors).set(palette);
  view(joints).fill(0);
  wasm.tidal_topology(...indices, ...ends);
  wasm.tidal_seed(...dust);
  const geometry = [...state, ...joints, ...mesh, ...instances];
  return {
    ...midi,
    mesh: view(mesh), indices: view(indices, Uint32Array),
    ends: view(ends, Uint32Array), instances: view(instances), dust: view(dust), sparks: view(sparks),
    frame(dt, aspect, count) {
      const length = Math.min(dust[1], count * 4);
      return wasm.tidal_frame(...geometry, dust[0], length, ...colors, ...sparks, dt, aspect);
    },
  };
}
