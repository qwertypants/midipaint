'use strict';

function createForest(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const horizon = .43;
  const focalLength = .86;
  const ridgeSpacing = 3.8;
  const treeSpacing = 1.45;
  const near = 1.15;
  const far = 74;
  const haze = [183, 204, 168];
  const groundColor = [48, 106, 64];
  const shadowColor = [18, 65, 43];
  const leafColor = [66, 129, 74];
  const saplings = [];
  let distance = 0;
  let width = 0;
  let height = 0;
  let dirty = true;

  function random(index, salt) {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function terrain(x, z) {
    return .72 * Math.sin(x * .36 + z * .19) +
      .46 * Math.sin(x * .68 - z * .32) +
      .29 * Math.cos(x * 1.13 + z * .55) +
      .35 * Math.sin(z * .39);
  }

  function tint(color, fog, light = 1) {
    return 'rgb(' + color.map((channel, i) => Math.round(channel * light * (1 - fog) + haze[i] * fog)).join(',') + ')';
  }

  function tree(x, y, size, seed, colors, bloom) {
    const spread = size * (.19 + seed * .11);
    ctx.fillStyle = colors[0];
    ctx.fillRect(x - size * .026, y - size * .39, size * .052, size * .42);
    for (let tier = 0; tier < 3; tier++) {
      const tip = y - size * (.65 + tier * .175);
      const radius = spread * (1 - tier * .22);
      const skirt = tip + size * .46;
      ctx.fillStyle = colors[0];
      ctx.beginPath();
      ctx.moveTo(x + radius * .14, tip);
      ctx.quadraticCurveTo(x + radius * .33, skirt - size * .11, x + radius, skirt);
      ctx.quadraticCurveTo(x, skirt + size * .099, x - radius, skirt - size * .016);
      ctx.quadraticCurveTo(x - radius * .29, skirt - size * .12, x + radius * .14, tip);
      ctx.fill();
      ctx.fillStyle = colors[1];
      ctx.beginPath();
      ctx.moveTo(x + radius * .14, tip);
      ctx.quadraticCurveTo(x - radius * .29, skirt - size * .12, x - radius, skirt - size * .016);
      ctx.quadraticCurveTo(x - radius * .32, skirt + size * .056, x + radius * .1, skirt + size * .036);
      ctx.quadraticCurveTo(x - radius * .04, skirt - size * .12, x + radius * .14, tip);
      ctx.fill();
    }
    if (bloom > 0) {
      ctx.globalAlpha = bloom;
      ctx.fillStyle = colors[1];
      for (let i = 0; i < 5; i++) {
        const angle = i * 2.4 + seed;
        const radius = size * (.26 + .22 * (1 - bloom));
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * radius, y - size * .5 + Math.sin(angle) * radius, size * .019, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function plant(pitch, velocity) {
    const depth = 17 - pitch / 127 * 10;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const position = ((pitch % 12) / 11 - .5) * aspect * .76;
    saplings.push({ x: position * depth / focalLength, z: distance + depth, velocity, pitch, age: 0 });
    if (saplings.length > 160) saplings.shift();
    dirty = true;
  }

  function render(dt, energy, animate) {
    if (!ctx) return;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    if (!cssWidth || !cssHeight) return;
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1_500_000 / (cssWidth * cssHeight)));
    const nextWidth = Math.round(cssWidth * scale);
    const nextHeight = Math.round(cssHeight * scale);
    if (width !== nextWidth || height !== nextHeight) {
      width = canvas.width = nextWidth;
      height = canvas.height = nextHeight;
      dirty = true;
    }
    if (!animate && !dirty) return;
    dirty = false;
    if (animate) distance += dt * (.72 + Math.min(energy, 1.4) * 3.35);

    const aspect = width / height;
    const left = -aspect / 2;
    const right = aspect / 2;
    ctx.setTransform(height, 0, 0, height, width / 2, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, .69);
    sky.addColorStop(0, '#376875');
    sky.addColorStop(.55, '#b2c8a7');
    sky.addColorStop(1, '#f2dca2');
    ctx.fillStyle = sky;
    ctx.fillRect(left, 0, aspect, 1);

    const sunX = left + aspect * .73;
    const glow = ctx.createRadialGradient(sunX, .29, .039, sunX, .29, .44);
    glow.addColorStop(0, '#fff1bbce');
    glow.addColorStop(1, '#fff1bb00');
    ctx.fillStyle = glow;
    ctx.fillRect(left, 0, aspect, .71);
    ctx.fillStyle = '#fff5c9';
    ctx.beginPath();
    ctx.arc(sunX, .29, .046, 0, 2 * Math.PI);
    ctx.fill();
    for (let i = 0; i < 13; i++) {
      const x = left - .16 + random(i, 17) * (aspect + .32);
      const y = .16 + random(i, 18) * .28;
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, .22);
      cloud.addColorStop(0, '#fff3d16b');
      cloud.addColorStop(1, '#fff3d100');
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, .13);
      ctx.translate(-x, -y);
      ctx.fillStyle = cloud;
      ctx.fillRect(x - .22, y - .22, .44, .44);
      ctx.restore();
    }

    const cameraHeight = 3.05 + terrain(0, distance) * .36;
    const rows = [];
    const firstRow = Math.floor((distance + near) / ridgeSpacing);
    const lastRow = Math.ceil((distance + far) / ridgeSpacing);
    for (let row = firstRow; row <= lastRow; row++) {
      rows.push({ z: row * ridgeSpacing, ridge: row });
      for (let band = 1; band <= 2; band++) {
        rows.push({ z: (row + band / 3) * ridgeSpacing, seed: row * 3 + band });
      }
    }
    for (let i = saplings.length - 1; i >= 0; i--) {
      const sapling = saplings[i];
      if (sapling.z - distance < near) {
        saplings.splice(i, 1);
        continue;
      }
      sapling.age = animate ? sapling.age + dt : Math.max(sapling.age, 1.2);
      rows.push({ z: sapling.z, sapling });
    }
    rows.sort((a, b) => b.z - a.z);

    for (const { z, ridge, seed, sapling } of rows) {
      const depth = z - distance;
      if (depth < near || depth > far + ridgeSpacing) continue;
      const perspective = focalLength / depth;
      const fog = 1 - Math.exp(-depth * .052);
      const groundY = x => horizon + (cameraHeight - terrain(x, z)) * perspective;

      if (ridge !== undefined) {
        const light = .83 + random(ridge, 65) * .26;
        const ground = ctx.createLinearGradient(0, horizon, 0, Math.max(.6, groundY(0) + .25));
        ground.addColorStop(0, tint(groundColor, fog, light * 1.24));
        ground.addColorStop(1, tint(shadowColor, fog, light));
        ctx.fillStyle = ground;
        ctx.beginPath();
        ctx.moveTo(left, groundY(left / perspective));
        const segments = Math.max(16, Math.ceil(aspect / .012));
        for (let i = 1; i <= segments; i++) {
          const x = left + aspect * i / segments;
          ctx.lineTo(x, groundY(x / perspective));
        }
        ctx.lineTo(right, 1);
        ctx.lineTo(left, 1);
        ctx.fill();
        continue;
      }

      const shadow = tint(shadowColor, fog);
      if (sapling) {
        const growth = Math.min(1, sapling.age / 1.2);
        const size = (1.55 + sapling.velocity * 1.2) * perspective * (1 - (1 - growth) ** 3);
        const color = 'hsl(' + (53 + sapling.pitch % 12 * 5) + ' 46% 56%)';
        tree(sapling.x * perspective, groundY(sapling.x), size, sapling.velocity,
          [shadow, color], animate ? 1 - growth : 0);
        continue;
      }

      const colors = [shadow, tint(leafColor, fog)];
      const spacing = treeSpacing;
      const first = Math.floor((left - .26) / (perspective * spacing));
      const last = Math.ceil((right + .26) / (perspective * spacing));
      for (let i = first; i <= last; i++) {
        const variation = random(i, seed);
        const x = (i + variation * .85) * spacing;
        const size = (.61 + variation * 1.03) * perspective;
        const y = groundY(x);
        if (y - size > 1) continue;
        tree(x * perspective, y, size, variation, colors, 0);
      }
    }
  }

  return { plant, render };
}
