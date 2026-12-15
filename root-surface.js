(() => {
  "use strict";

  const fields = new WeakMap();

  // Store arrival * exposure and exposure. Interpolating this pair over a
  // triangle keeps arrival stable where the soft edge runs out of pigment.
  function forModel(model) {
    if (fields.has(model)) return fields.get(model);
    const { positions, materials, rootNetwork } = model;
    const field = new Uint16Array(materials.length * 2);
    const cells = new Map();
    const size = .23;
    const key = (x, y, z) => x + 256 * (y + 128 * z);

    for (const path of rootNetwork.paths) {
      if (path.kind === "aerial") continue;
      const radius = [.21, .105, .065, .046][Math.min(3, path.depth)];
      const step = (path.end - path.start) / (path.points.length - 1);
      for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i - 1], b = path.points[i];
        const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
        const segment = { a, dx, dy, dz, inv: 1 / (dx*dx + dy*dy + dz*dz || 1),
          reach: 1/(radius*radius), arrival: path.start + (i-1)*step, step };
        const lo = a.map((v, k) => Math.floor((Math.min(v, b[k]) - radius) / size));
        const hi = a.map((v, k) => Math.floor((Math.max(v, b[k]) + radius) / size));
        for (let z=lo[2]; z<=hi[2]; z++) for (let y=lo[1]; y<=hi[1]; y++) {
          for (let x=lo[0]; x<=hi[0]; x++) {
            const k = key(x,y,z);
            if (!cells.has(k)) cells.set(k, []);
            cells.get(k).push(segment);
          }
        }
      }
    }

    // Only the fused buttresses and root tubes participate. Nearby crop
    // stems, buried stones and fern stalks can never pick up a trace.
    for (const [first, end] of rootNetwork.surfaceRanges) {
      for (let i=first; i<end; i++) {
        const x=positions[3*i], y=positions[3*i+1], z=positions[3*i+2];
        const nearby = cells.get(key(Math.floor(x/size), Math.floor(y/size), Math.floor(z/size)));
        if (!nearby) continue;
        const bank = rootNetwork.bankWeight(x,y,z);
        if (bank<=0) continue;
        let best=1, arrival=0;
        for (const s of nearby) {
          const px=x-s.a[0], py=y-s.a[1], pz=z-s.a[2];
          const t=Math.max(0, Math.min(1, (s.dx*px+s.dy*py+s.dz*pz)*s.inv));
          const ex=px-t*s.dx, ey=py-t*s.dy, ez=pz-t*s.dz;
          const d=(ex*ex+ey*ey+ez*ez)*s.reach;
          if (d>=best) continue;
          best=d;
          arrival=s.arrival+t*s.step;
        }
        const exposure = bank*(1-best)*(1-best);
        field[i*2]=Math.round(65535*arrival*exposure);
        field[i*2+1]=Math.round(65535*exposure);
      }
    }
    fields.set(model,field);
    return field;
  }

  window.SproutlyRootSurface = { forModel };
})();
