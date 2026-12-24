// Cache the tissue at display resolution. Each dendritic arbor can move independently.
function glow(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(.28, color + '68');
  g.addColorStop(1, color + '00');
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = g;
  ctx.fillRect(x-r, y-r, 2*r, 2*r);
  ctx.globalAlpha = 1;
}

function tissue(canvas) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  let seed = 321;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const unit = Math.sqrt(w*h) / 6;
  ctx.fillStyle = '#04061a';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, w*.28, h*.45, unit*4, '#073655');
  glow(ctx, w*.8, h*.7, unit*4, '#351451');
  const cells = Array.from({ length: 36 }, (_, i) => ({
    x: (i%6 + .18 + rand()*.64)*w/6, y: (Math.floor(i/6) + .18 + rand()*.64)*h/6,
    r: unit*(.042 + rand()**3*.095), color: rand() < .32 ? '#c182ff' : '#45dafa',
  }));

  function branch(ctx, x, y, angle, len, depth, color) {
    for (let j = 0; j < 7; j++) {
      angle += (rand()-.5)*.86;
      const nx = x + Math.cos(angle)*len/7, ny = y + Math.sin(angle)*len/7;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(nx,ny);
      ctx.strokeStyle = color + (depth ? '48' : '27');
      ctx.lineWidth = Math.max(.45, len*(.016 + depth*.015)*(1-j/9));
      ctx.stroke();
      x = nx;
      y = ny;
      if (depth && (j === 3 || j === 6)) {
        branch(ctx,x,y,angle + (j===3 ? .9 : -.6),len*.61,depth-1,color);
      }
    }
    glow(ctx,x,y,unit*.018,color,.55);
  }
  for (let i=0; i<2400; i++) {
    glow(ctx,rand()*w,rand()*h,unit*(.004 + rand()**5*.065),'#729be9',rand()*.52);
  }
  ctx.lineCap = 'round';
  for (const cell of cells) {
    const { x,y,r,color } = cell;
    cell.homeX = x;
    cell.homeY = y;
    const len = r*3 + unit*.13;
    const arbor = cell.arbor = document.createElement('canvas');
    arbor.width = arbor.height = Math.ceil(4.6*len);
    const branches = arbor.getContext('2d');
    branches.lineCap = 'round';
    branches.globalCompositeOperation = 'lighter';
    branches.translate(arbor.width/2,arbor.height/2);
    for (let j=0; j<9; j++) branch(branches,0,0,j*.698+rand()*.45,len,3,color);
    // Sample each winding axon once for both the resting fiber and moving charge.
    const nearest = cells.filter(c => c !== cell).sort((a,b) =>
      Math.hypot(a.x-x,a.y-y) - Math.hypot(b.x-x,b.y-y));
    cell.paths = nearest.slice(0,4).map(target => {
      const dx = target.x-x, dy = target.y-y, bend = rand()-.5;
      const points = Array.from({length: 65}, (_,j) => {
        const t = j/64;
        const offset = Math.sin(Math.PI*t)*(bend*.52 + .043*Math.sin(t*13) + rand()*.016);
        return [x + dx*t - dy*offset, y + dy*t + dx*offset];
      });
      return { target, points, offsets: points.map(([px,py],j) =>
        [px-x-dx*j/64, py-y-dy*j/64, Math.sin(Math.PI*j/64)]) };
    });
    glow(branches,0,0,r*5,color,.31);
    glow(branches,0,0,r*1.8,color,.8);
    glow(branches,0,0,r*.72,'#fff6ca');
    for (let j=0; j<55; j++) {
      const d = rand()*r;
      glow(branches,d*Math.cos(j),d*Math.sin(j),r*.12,color);
    }
  }
  return cells;
}

export function createCortex(parent, engine) {
  const canvas = document.createElement('canvas');
  canvas.id = 'cortex';
  const base = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const net = engine.activity;
  let cells, dirty = true;
  return {
    input: engine.input,
    reset() { engine.reset(); dirty = true; },
    dispose() {
      canvas.remove();
      cells = undefined;
      base.width = canvas.width = 0;
    },
    draw(dt, animate) {
      const { clientWidth: w, clientHeight: h } = parent;
      if (!w || !h) return false;
      const scale = Math.min(devicePixelRatio, Math.sqrt(3600000/(w*h)));
      if (!cells || canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
        canvas.width = base.width = Math.round(w*scale);
        canvas.height = base.height = Math.round(h*scale);
        cells = tissue(base);
        dirty = true;
      }
      if (!canvas.isConnected) parent.append(canvas);
      if (!animate && !dirty) return true;
      dirty = false;
      engine.frame(animate ? dt : 0);
      const time = engine.state[0];
      const width = canvas.width, height = canvas.height;
      const unit = Math.sqrt(width*height);
      const zoom = 1.11 + .04*Math.sin(time*.72);
      ctx.setTransform(zoom,0,0,zoom,
        width*((1-zoom)/2 + .031*Math.sin(time*.48)),
        height*((1-zoom)/2 + .028*Math.cos(time*.58)));
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(base,0,0);
      ctx.globalCompositeOperation = 'lighter';
      // A crest moves diagonally through the tissue. Move both ends of each
      // fiber before drawing so electrical trails stay attached as it flexes.
      cells.forEach((cell,i) => {
        const u = cell.homeX/width, v = cell.homeY/height;
        const phase = time*1.85 - u*5 - v*3;
        cell.wave = Math.max(0,Math.cos(phase))**5;
        cell.x = cell.homeX + width*(.015*Math.sin(phase) + .006*Math.cos(time*1.15+i));
        cell.y = cell.homeY + height*(.017*Math.cos(phase) + .008*Math.sin(time*1.45+i));
      });
      ctx.lineCap = 'round';
      for (const cell of cells) {
        ctx.beginPath();
        for (const {target,points,offsets} of cell.paths) {
          const dx = target.x-cell.x, dy = target.y-cell.y;
          ctx.moveTo(cell.x,cell.y);
          for (let j=0; j<=64; j++) {
            const [ox,oy,envelope] = offsets[j];
            const sway = envelope*.042*Math.sin(time*2.3-j*.13+cell.homeX);
            const point = points[j];
            point[0] = cell.x + dx*j/64 + ox - dy*sway;
            point[1] = cell.y + dy*j/64 + oy + dx*sway;
            ctx.lineTo(point[0],point[1]);
          }
        }
        ctx.strokeStyle = cell.color;
        ctx.lineWidth = unit*.00085;
        ctx.globalAlpha = .23;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      function fire(cell, t, power, color) {
        for (const {points: path} of cell.paths) {
          const end = Math.min(64, Math.floor(t*64));
          const fade = Math.min(1, power * Math.min(1, (1.6-t)*1.67));
          ctx.beginPath();
          for (let j=Math.max(0,end-22); j<=end; j++) ctx.lineTo(...path[j]);
          ctx.strokeStyle = color;
          ctx.lineWidth = cell.r*.68;
          ctx.globalAlpha = fade*.12;
          ctx.stroke();
          ctx.lineWidth = cell.r*.2;
          ctx.globalAlpha = fade;
          ctx.stroke();
          glow(ctx,...path[end],cell.r*(t >= 1 ? 5 : 2.1),color,fade);
          glow(ctx,...path[end],cell.r*.52,'#fffae0',fade);
        }
      }
      cells.forEach((cell,i) => {
        const {x,y,r,color} = cell;
        const breath = Math.sin(time*2.05 - x/width*6 - y/height*3 + .6*Math.sin(i));
        const size = cell.arbor.width*(1.06 + .125*breath + .17*cell.wave + .18*Math.min(1,net[i]));
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(.19*Math.sin(time*1.3+i*3));
        ctx.drawImage(cell.arbor,-size/2,-size/2,size,size);
        ctx.restore();
        glow(ctx,x,y,r*(3.5+breath),color,.32 + .22*breath);
        if (net[i] > .001) glow(ctx,x,y,r*5,'#ff8748',net[i]);
      });
      for (let i=36; i<net.length-1; i+=3) {
        const t = net[i+1], power = net[i+2];
        if (!power || t >= 1.6) continue;
        const cell = cells[net[i]];
        fire(cell,t,power,'#ff7929');
        const radius = unit*(.015 + t*.155);
        const fade = 0.56*Math.min(1,power)*(1-t/1.6)**2;
        const halo = ctx.createRadialGradient(cell.x,cell.y,0,cell.x,cell.y,radius);
        halo.addColorStop(0,'#ff351588');
        halo.addColorStop(.68,'#ff341513');
        halo.addColorStop(.89,'#ff562476');
        halo.addColorStop(.93,'#ffe989');
        halo.addColorStop(1,'#ff551100');
        ctx.fillStyle = halo;
        ctx.globalAlpha = fade;
        ctx.fillRect(cell.x-radius,cell.y-radius,radius*2,radius*2);
        ctx.globalAlpha = 1;
      }
      // Small suspended motes drift at different depths.
      for (let i=0; i<120; i++) {
        const depth = .3 + .7*(i*0.618%1);
        const x = width*(.5 + .55*Math.sin(i*43.7 + time*.11*depth));
        const y = height*((i*.7549 + time*.07*depth)%1);
        glow(ctx,x,y,unit*.008*depth,'#9defff',.48+.35*Math.sin(time*2+i));
      }
      return true;
    },
  };
}
