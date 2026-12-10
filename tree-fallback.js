(() => {
  "use strict";

  const world = document.getElementById("world");
  const canvas = document.getElementById("tree-study");
  if (!world || !canvas) return;

  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
  function smoothstep(lo, hi, x) {
    const t = clamp((x - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
  }
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let context, points, trunk, pixels, depth, preparing;
  let active = false, frame = 0, progress = 0, reduced = motion.matches;
  let yawOffset = 0, pitchOffset = 0;
  let lastAnchor, hadDetail = false;

  async function readTile(source) {
    if (!source) return null;
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const tile = document.createElement("canvas");
      tile.width = image.width; tile.height = image.height;
      const painter = tile.getContext("2d");
      painter.drawImage(image,0,0);
      return painter.getImageData(0,0,tile.width,tile.height);
    } catch { return null; }
  }
  function texel(tile, u, v, channel) {
    if (!tile) return channel === 1 ? 0 : .5;
    const x = Math.floor((u - Math.floor(u)) * tile.width);
    const y = Math.floor((v - Math.floor(v)) * tile.height);
    return tile.data[4 * (y * tile.width + x) + channel] / 255;
  }

  // Sample each material by surface area so fine roots and twigs survive
  // the point reduction. Texture sampling runs once, outside the frame loop.
  function study(model, count, leafTile, groundTile) {
    const { positions, normals, colors, indices, materials, surfaceUVs } = model;
    const areas = new Float64Array(indices.length / 3);
    let total = 0;
    for (let face = 0; face < areas.length; face++) {
      const a = 3 * indices[3 * face], b = 3 * indices[3 * face + 1], c = 3 * indices[3 * face + 2];
      const ax = positions[b] - positions[a], ay = positions[b + 1] - positions[a + 1], az = positions[b + 2] - positions[a + 2];
      const bx = positions[c] - positions[a], by = positions[c + 1] - positions[a + 1], bz = positions[c + 2] - positions[a + 2];
      // A little extra coverage on the slender wood preserves aerial-root
      // continuity when the camera moves to within a few metres of the trunk.
      const material = materials?.[indices[3 * face]];
      const weight = material === 0 || material === 4 ? 1.65 : 1;
      total += .5 * weight * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      areas[face] = total;
    }

    let seed = 0x70f190b5;
    function random() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const xyz = new Float32Array(count * 3);
    const rgb = new Uint8Array(count * 3);
    const kind = new Uint8Array(count);
    let face = 0;
    for (let j = 0; j < count; j++) {
      const destination = (j + random()) * total / count;
      while (areas[face] < destination && face < areas.length - 1) face++;
      const a = indices[face * 3], b = indices[face * 3 + 1], c = indices[face * 3 + 2];
      const u = Math.sqrt(random()), v = random();
      const wa = 1 - u, wb = u * (1 - v), wc = u * v;
      const interpolate = (source, axis) => wa * source[3 * a + axis] + wb * source[3 * b + axis] + wc * source[3 * c + axis];
      const x = interpolate(positions, 0), y = interpolate(positions, 1), z = interpolate(positions, 2);
      const nx = interpolate(normals, 0), ny = interpolate(normals, 1), nz = interpolate(normals, 2);
      const material = materials?.[a] ?? 0;
      const leaf = material === 1;
      const sun = (-nx * .60 + ny * .70 + nz * .39) / (Math.hypot(nx, ny, nz) || 1);
      const bounce = leaf ? Math.max(.2, Math.abs(sun)) : Math.max(0, sun);
      const exposed = leaf ? clamp(.49 + .11 * Math.hypot(x, z) + .09 * (y - 4.4), .45, 1) : 1;
      const light = (.50 + .95 * bounce) * exposed * (.93 + random() * .16);
      let surface = 1, vein = 0;
      if (leaf || material === 0 || material === 4) {
        const s = wa*surfaceUVs[2*a] + wb*surfaceUVs[2*b] + wc*surfaceUVs[2*c];
        const t = wa*surfaceUVs[2*a+1] + wb*surfaceUVs[2*b+1] + wc*surfaceUVs[2*c+1];
        if (leaf) {
          surface = .32 + 1.29 * texel(leafTile,s,t,0);
          vein = texel(leafTile,s,t,1);
        } else {
          surface = .55 + .86 * texel(groundTile,2*s,.73*t,2);
        }
      } else if (groundTile) {
        const top = Math.abs(ny) > .6;
        if (material === 5) surface = .5 + .88 * texel(groundTile,top ? x : x+z,top ? z : 2.4*y,0);
        if (material === 2 || material === 3) surface = .50 + .98 * texel(groundTile,top ? x : x+z,top ? z : y,1);
      }
      for (let axis = 0; axis < 3; axis++) {
        const source = interpolate(colors, axis)*surface + vein*(axis === 2 ? .06 : .17);
        const reflectance = source * light;
        // Low intensities retain enough colour to show the shaded side of bark.
        rgb[3 * j + axis] = Math.round(255 * clamp(Math.sqrt(Math.max(0, reflectance)) * .38 + reflectance * .70, .035, 1));
      }
      xyz[3 * j] = x; xyz[3 * j + 1] = y; xyz[3 * j + 2] = z;
      kind[j] = material;
    }
    return { xyz, rgb, kind, spacing: Math.sqrt(total / count) };
  }

  // A z-buffer keeps near branches legible when the camera passes in front
  // of the far canopy. Each sample has a softly antialiased one-pixel rim.
  function render() {
    frame = 0;
    if (!active || !points || document.hidden) return;
    const area = canvas.getBoundingClientRect();
    if (!area.width || !area.height) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(680000 / (area.width * area.height)));
    const w = Math.max(1, Math.round(area.width * ratio)), h = Math.max(1, Math.round(area.height * ratio));
    if (!pixels || canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      pixels = context.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    pixels.data.fill(0);
    depth.fill(0);
    const buffer = pixels.data;
    const p = reduced ? Math.round(progress) : progress;
    const camera = window.SproutlyTreeCamera.sample(p, area.width / area.height);
    const target = camera.target, eye = camera.eye;
    const dx = eye[0] - target[0], dy = eye[1] - target[1], dz = eye[2] - target[2];
    const distance = Math.hypot(dx, dy, dz);
    const orbit = smoothstep(1.4, 1.87, p) * (1 - smoothstep(2.12, 2.72, p));
    const bearing = Math.atan2(dx, dz) + yawOffset * orbit;
    const tilt = clamp(Math.asin(dy / distance) + pitchOffset * orbit, -1.39, 1.39);
    const ca = Math.cos(bearing), sa = Math.sin(bearing), ct = Math.cos(tilt), st = Math.sin(tilt);
    const roll = reduced ? 0 : camera.roll, cr = Math.cos(roll), sr = Math.sin(roll);
    const focal = .5 * h / Math.tan(camera.fov * Math.PI / 360);
    const centerX = w * (.5 + .5 * camera.shift[0]), centerY = h * (.5 - .5 * camera.shift[1]);
    const { xyz, rgb, kind, spacing } = points;
    const reconstruction = reduced ? 0 : smoothstep(2.24,2.48,p)*(1-smoothstep(2.86,2.97,p));
    const surveyHeight = 6.2 - 5.58*smoothstep(.48,1.46,p) - 1.72*smoothstep(1.33,1.91,p);
    const revealHeight = -2.38 + 10.9*smoothstep(2.40,2.90,p);
    for (let j = 0; j < kind.length; j++) {
      const i = j * 3;
      const x = xyz[i] - target[0], y = xyz[i + 1] - target[1], z = xyz[i + 2] - target[2];
      const horizontal = sa * x + ca * z;
      const cameraZ = distance - ct * horizontal - st * y;
      if (cameraZ <= .05) continue;
      const inv = 1 / cameraZ, scale = focal * inv;
      const right = ca * x - sa * z, up = ct * y - st * horizontal;
      const px = centerX + (cr * right + sr * up) * scale;
      const py = centerY - (cr * up - sr * right) * scale;
      const radius = clamp(spacing * scale * .53, .55, 2.6);
      if (px < -radius || px >= w + radius || py < -radius || py >= h + radius) continue;
      const woody = kind[j] === 4 || kind[j] === 2 || (kind[j] === 0 && xyz[i + 1] < 1.3);
      const rootGlow = woody ? camera.rootLight : 0;
      const sectionHeight = xyz[i+1] + .105*xyz[i] - .16*xyz[i+2];
      const beam = reduced ? 0 : camera.scan*(1-smoothstep(.025,.15,Math.abs(sectionHeight-surveyHeight)));
      const traced = reconstruction*smoothstep(-.2,.63,sectionHeight-revealHeight);
      const spark = (j%17)/16;
      const r = (rgb[i]+31*rootGlow)*(1-traced) + (86+138*spark)*traced + 47*beam;
      const g = (rgb[i+1]+12*rootGlow)*(1-traced) + (154+87*spark)*traced + 88*beam;
      const b = rgb[i+2]*(1-traced) + (116+65*spark)*traced + 54*beam;
      const left = Math.max(0, Math.floor(px - radius)), lastCol = Math.min(w - 1, Math.floor(px + radius));
      const top = Math.max(0, Math.floor(py - radius)), bottom = Math.min(h - 1, Math.floor(py + radius));
      const radius2 = radius * radius;
      for (let row = top; row <= bottom; row++) {
        const ry = row + .5 - py, rowSq = ry * ry;
        for (let col = left; col <= lastCol; col++) {
          const rx = col + .5 - px;
          const radial = (rowSq + rx * rx) / radius2;
          const coverage = clamp((radius2 * (1 - radial)) / radius + .32, 0, 1);
          const pixel = row * w + col;
          if (coverage < .12 || inv <= depth[pixel]) continue;
          const core = Math.max(0, 1 - radial);
          const glow = .61 + .59 * core * core;
          const blend = coverage * (.64 + .36 * core);
          const p = 4 * pixel, previousAlpha = buffer[p + 3] / 255;
          const alpha = blend + previousAlpha * (1 - blend);
          const share = blend / alpha;
          buffer[p] += (r * glow - buffer[p]) * share;
          buffer[p + 1] += (g * glow - buffer[p + 1]) * share;
          buffer[p + 2] += (b * glow - buffer[p + 2]) * share;
          buffer[p + 3] = 255 * alpha;
          if (blend > .42) depth[pixel] = inv;
        }
      }
    }
    context.putImageData(pixels, 0, 0);
    world.classList.add("study-ready");
    function project(point) {
      const x = point[0]-target[0], y = point[1]-target[1], z = point[2]-target[2];
      const horizontal = sa*x+ca*z, cameraZ = distance-ct*horizontal-st*y;
      const right = ca*x-sa*z, up = ct*y-st*horizontal;
      return [(centerX+(cr*right+sr*up)*focal/cameraZ)/w,
        (centerY-(cr*up-sr*right)*focal/cameraZ)/h, cameraZ];
    }
    const studyMark = reduced ? null : window.SproutlyTreeCamera.detail(p);
    if (studyMark) {
      const [x,y,z] = project(studyMark.anchor);
      window.dispatchEvent(new CustomEvent("grove:detail", {detail:{
        name:studyMark.name, x:area.left+area.width*x, y:area.top+area.height*y, opacity:z>.05 ? studyMark.opacity : 0
      }}));
      hadDetail=true;
    } else if (hadDetail) {
      window.dispatchEvent(new CustomEvent("grove:detail",{detail:{opacity:0}}));
      hadDetail=false;
    }
    const [pinX,pinY,cameraZ] = project(trunk);
    const anchor = {
      x: area.left + area.width * pinX, y: area.top + area.height * pinY,
      visible: p < .36 && cameraZ > 0 && Math.abs(pinX - .5) < .48 && Math.abs(pinY - .5) < .48
    };
    if (!lastAnchor || anchor.visible !== lastAnchor.visible ||
        (anchor.visible && Math.hypot(anchor.x - lastAnchor.x, anchor.y - lastAnchor.y) > .1)) {
      window.dispatchEvent(new CustomEvent("grove:anchor", { detail: anchor }));
      lastAnchor = anchor;
    }
  }

  function request() {
    if (active && !frame && !document.hidden) frame = requestAnimationFrame(render);
  }
  window.addEventListener("grove:fallback", () => {
    context ||= canvas.getContext("2d");
    if (!context || !window.SproutlyTreeModel || !window.SproutlyTreeCamera) return;
    active = true;
    lastAnchor = null;
    if (!points && !preparing) {
      const tree = window.SproutlyTreeModel.create();
      trunk = tree.anchors.trunk;
      preparing = Promise.all([readTile(window.SproutlyLeafTile),readTile(window.SproutlyGroundTile)])
        .then(([leaf, ground]) => { points = study(tree, 65000, leaf, ground); request(); });
    }
    request();
  });
  window.addEventListener("grove:ready", () => {
    active = false;
    cancelAnimationFrame(frame);
    frame = 0;
    world.classList.remove("study-ready");
  });
  window.addEventListener("grove:frame", ({ detail }) => {
    if (!Number.isFinite(detail?.chapter)) return;
    const previous = reduced ? Math.round(progress) : progress;
    progress = clamp(detail.chapter, 0, 3);
    reduced = typeof detail.reduced === "boolean" ? detail.reduced : motion.matches;
    if ((reduced ? Math.round(progress) : progress) !== previous) request();
  });
  window.addEventListener("grove:orbit", ({ detail }) => {
    if (!Number.isFinite(detail?.yaw) || !Number.isFinite(detail?.pitch)) return;
    yawOffset = clamp(detail.yaw, -Math.PI, Math.PI);
    pitchOffset = clamp(detail.pitch, -.55, .55);
    if (progress > 1.4 && progress < 2.72) request();
  });
  motion.addEventListener("change", () => { reduced = motion.matches; request(); });
  document.addEventListener("visibilitychange", request);
  window.addEventListener("resize", request, { passive: true });
  if ("ResizeObserver" in window) new ResizeObserver(request).observe(canvas);
})();
