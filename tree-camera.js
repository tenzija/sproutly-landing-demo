(() => {
  "use strict";

  // Composition at the reading stops and the sight lines that join them.
  // Height is the vertical span at the subject; phone is a minimum horizontal span.
  const shots = [
    { at: 0, aim: "grove", bearing: 18, tilt: 25, height: 12.1, phone: 10.9, fov: 40, shift: .405, roll: 0, aperture: 0 },
    { at: .13, aim: "grove", bearing: 21, tilt: 21, height: 11.7, phone: 10.25, fov: 40, shift: .40, roll: -.3, aperture: .04 },
    { at: .25, aim: "orchard", bearing: 26, tilt: 15, height: 6.15, phone: 5.2, fov: 41, shift: .28, roll: -.9, aperture: .26 },
    { at: .39, aim: "fruit", bearing: 32, tilt: 6, height: 2.16, phone: 1.70, fov: 41, shift: .105, roll: -1.4, aperture: .76 },
    { at: .45, aim: "fruit", bearing: 35, tilt: 5, height: 1.88, phone: 1.50, fov: 41, shift: .09, roll: -1.05, aperture: .86 },
    { at: .55, aim: "leaf", bearing: 36, tilt: 27, height: 1.39, phone: 1.13, fov: 42, shift: .02, roll: -.55, aperture: .94 },
    { at: .60, aim: "leaf", bearing: 38, tilt: 26, height: 1.49, phone: 1.21, fov: 42, shift: -.01, roll: -.35, aperture: .82 },
    { at: .76, aim: "alley", bearing: 33, tilt: 12, height: 3.95, phone: 3.5, fov: 42, shift: -.24, roll: .4, aperture: .32 },
    { at: .94, aim: "fork", bearing: 27, tilt: 9, height: 5.03, phone: 4.40, fov: 40, shift: -.41, roll: .2, aperture: .18 },
    { at: 1.10, aim: "fork", bearing: 22, tilt: 9, height: 4.66, phone: 4.10, fov: 40, shift: -.42, roll: 0, aperture: .26 },
    { at: 1.33, aim: "scar", bearing: 16, tilt: 9.2, height: 2.05, phone: 1.64, fov: 41, shift: -.12, roll: .7, aperture: .75 },
    { at: 1.39, aim: "scar", bearing: 16.5, tilt: 9.2, height: 2.22, phone: 1.79, fov: 41, shift: -.07, roll: .65, aperture: .65 },
    { at: 1.52, aim: "bankEntry", bearing: 57, tilt: 19, height: 4.25, phone: 3.85, fov: 42, shift: .13, roll: .5, aperture: .29 },
    { at: 1.67, aim: "rootStudy", bearing: 101, tilt: 12, height: 3.65, phone: 2.9, fov: 41, shift: .21, roll: 0, aperture: .40 },
    { at: 1.94, aim: "crossSection", bearing: 106, tilt: 14, height: 7.45, phone: 6.65, fov: 39, shift: .40, roll: 0, aperture: .1 },
    { at: 2.16, aim: "rootSpread", bearing: 106, tilt: 14, height: 0, phone: 0, fov: 39, shift: .405, roll: 0, aperture: .09 },
    { at: 2.28, aim: "rootSpread", bearing: 106, tilt: 14, height: 0, phone: 0, fov: 39, shift: .405, roll: 0, aperture: .09 },
    { at: 2.40, aim: "rise", bearing: 106, tilt: 14, height: 5.75, phone: 4.8, fov: 40, shift: .17, roll: 0, aperture: .28 },
    { at: 2.495, aim: "newGrowth", bearing: 108, tilt: 13, height: 2.17, phone: 1.70, fov: 41, shift: .10, roll: -.45, aperture: .63 },
    { at: 2.565, aim: "newGrowth", bearing: 112, tilt: 13, height: 1.68, phone: 1.35, fov: 41, shift: .085, roll: -.7, aperture: .69 },
    { at: 2.72, aim: "canopyEdge", bearing: 130, tilt: 21, height: 6.8, phone: 5.55, fov: 41, shift: .18, roll: -.9, aperture: .23 },
    { at: 2.88, aim: "grove", bearing: 156, tilt: 24, height: 13.65, phone: 11, fov: 40, shift: .36, roll: -.45, aperture: 0 },
    { at: 3, aim: "grove", bearing: 164, tilt: 22, height: 13.85, phone: 11.2, fov: 40, shift: .405, roll: 0, aperture: 0 }
  ];
  const radians = Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  // Shared tangents keep velocity continuous at each shot. At a change of
  // direction flatten the tangent so the camera never overshoots a close-up.
  function curve(read) {
    const values = shots.map(read);
    const slopes = values.slice(1).map((value, i) =>
      (value - values[i]) / (shots[i + 1].at - shots[i].at));
    const tangent = values.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === values.length - 1) return slopes[i - 1];
      const before = slopes[i - 1], after = slopes[i];
      return before * after > 0 ? 2 * before * after / (before + after) : 0;
    });
    return (i, t, step) => {
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * values[i] + (t3 - 2 * t2 + t) * step * tangent[i]
        + (3 * t2 - 2 * t3) * values[i + 1] + (t3 - t2) * step * tangent[i + 1];
    };
  }

  const tracks = Object.fromEntries(
    ["bearing", "tilt", "fov", "shift", "roll", "aperture"]
      .map(key => [key, curve(shot => shot[key])])
  );
  const lenses = new Map();

  // Fit the planted roots in the free part of the page at the survey's fixed
  // bearing. A near feeder needs more room on screen than a far one of equal size.
  function frameRootSystem(rootNetwork, aspect, portrait) {
    const soilShot = shots.find(shot => shot.aim === "rootSpread");
    const yaw = soilShot.bearing * radians, tilt = soilShot.tilt * radians;
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const up = [-Math.sin(yaw)*Math.sin(tilt), Math.cos(tilt), -Math.cos(yaw)*Math.sin(tilt)];
    const back = [Math.sin(yaw)*Math.cos(tilt), Math.sin(tilt), Math.cos(yaw)*Math.cos(tilt)];
    const axes = [right, up, back];
    const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    const tan = Math.tan(soilShot.fov * radians / 2);
    const slopes = [tan * aspect * lerp(.51, .90, portrait), tan * lerp(.52, .245, portrait)];
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    const negativeEdge = [-Infinity, -Infinity], positiveEdge = [-Infinity, -Infinity];
    for (const path of rootNetwork.paths) {
      for (const point of path.points) {
        const v = axes.map(axis => dot(point, axis));
        for (let k = 0; k < 3; k++) {
          low[k] = Math.min(low[k], v[k]);
          high[k] = Math.max(high[k], v[k]);
        }
        for (let k = 0; k < 2; k++) {
          negativeEdge[k] = Math.max(negativeEdge[k], v[2] - v[k]/slopes[k]);
          positiveEdge[k] = Math.max(positiveEdge[k], v[2] + v[k]/slopes[k]);
        }
      }
    }
    const center = low.map((a, k) => (a + high[k]) / 2);
    const target = [0, 1, 2].map(k =>
      center[0]*right[k] + center[1]*up[k] + center[2]*back[k]);
    let distance = 0;
    for (let k = 0; k < 2; k++) {
      const offset = center[k]/slopes[k];
      distance = Math.max(distance, Math.max(negativeEdge[k]+offset, positiveEdge[k]-offset) - center[2]);
    }
    return { target, height: 2 * distance * tan };
  }

  function buildLens(ratio, portrait) {
    const { anchors, rootNetwork, positions } = window.SproutlyTreeModel.create();
    const blend = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
    const wide = frameRootSystem(rootNetwork, ratio, portrait);
    const grove = [0, 2.45, 0];
    const collar = rootNetwork.paths[0].points[0];
    const marks = { ...anchors, grove, rootSpread: wide.target,
      orchard: blend(grove, anchors.fruit, .73),
      alley: blend(anchors.leaf, anchors.fork, .50),
      bankEntry: blend(anchors.scar, anchors.rootStudy, .58),
      crossSection: blend(collar, anchors.rootStudy, .43),
      rise: blend(wide.target, anchors.newGrowth, .49),
      canopyEdge: blend(anchors.newGrowth, grove, .48)
    };
    function heightAt(shot) {
      if (shot.aim === "rootSpread") return wide.height;
      let span = Math.max(shot.height * lerp(1, 1.68, portrait), shot.phone / ratio);
      if (shot.aim !== "grove") return span;
      // Fit actual foliage and soil to the space beside (or above) the copy.
      // A sparse scan at lens construction is sufficient for this soft margin.
      const yaw = shot.bearing*radians, pitch = shot.tilt*radians, tan = Math.tan(shot.fov*radians/2);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const xLimit = tan * ratio * lerp(.55,.91,portrait);
      const yLimit = tan * lerp(.84,shot.at > 2 ? .34 : .47,portrait);
      for (let i=0; i<positions.length; i+=39) {
        const x=positions[i]-grove[0], y=positions[i+1]-grove[1], z=positions[i+2]-grove[2];
        const lateral=x*cy-z*sy, front=x*sy+z*cy;
        const vertical=y*cp-front*sp, depth=front*cp+y*sp;
        const distance=depth+Math.max(Math.abs(lateral)/xLimit,Math.abs(vertical)/yLimit);
        span=Math.max(span,2*tan*distance);
      }
      return span;
    }
    return {marks, focus: [0,1,2].map(axis => curve(shot => marks[shot.aim][axis])),
      logHeight: curve(shot => Math.log(heightAt(shot)))};
  }

  function sample(progress, aspect) {
    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 3);
    const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
    const portrait = ease(clamp((1.28 - ratio) / .34, 0, 1));
    // The canvas and the background can differ by the width of the scrollbar.
    if (!lenses.has(ratio)) {
      if (lenses.size === 2) lenses.delete(lenses.keys().next().value);
      lenses.set(ratio, buildLens(ratio, portrait));
    }
    const { focus, logHeight, marks } = lenses.get(ratio);
    let i = 0;
    while (i < shots.length - 2 && shots[i + 1].at < p) i++;
    const step = shots[i + 1].at - shots[i].at;
    const t = (p - shots[i].at) / step;
    const get = key => tracks[key](i, t, step);

    const closing = ease(clamp((p - 2.64) / .31, 0, 1));
    // A dolly from 10 m to 5 m should feel like a dolly from 2 m to 1 m.
    const height = Math.exp(logHeight(i, t, step));
    const target = focus.map(axis => axis(i, t, step));
    const fov = get("fov");
    const distance = height / (2 * Math.tan(fov * radians / 2));
    const bearing = get("bearing") * radians, tilt = get("tilt") * radians;
    const horizontal = distance * Math.cos(tilt);
    let focusDepth = distance;
    if (p > .43 && p < .55) {
      // Keep the fruit sharp as the lens starts to slide. Then pull focus
      // across the shoot to the nearer leaf, measured along the optical axis.
      const back = [Math.sin(bearing)*Math.cos(tilt), Math.sin(tilt), Math.cos(bearing)*Math.cos(tilt)];
      const depthOf = point => distance + back.reduce((sum, v, k) => sum + v*(target[k]-point[k]), 0);
      const pull = ease(clamp((p - .455) / .065, 0, 1));
      focusDepth = 1 / lerp(1 / Math.max(.14, depthOf(marks.fruit)), 1 / Math.max(.14, depthOf(marks.leaf)), pull);
    }
    const flight = Math.sin(Math.PI * p) ** 2;
    const survey = ease(clamp((p - .50) / .34, 0, 1)) * (1 - ease(clamp((p - 1.26) / .51, 0, 1)));
    const soil = ease(clamp((p - 1.23) / .63, 0, 1)) * (1 - ease(clamp((p - 2.18) / .51, 0, 1)));

    return {
      eye: [
        target[0] + Math.sin(bearing) * horizontal,
        target[1] + Math.sin(tilt) * distance,
        target[2] + Math.cos(bearing) * horizontal
      ],
      target, fov,
      shift: [lerp(get("shift"), 0, portrait),
        lerp(.02, .405 + .155 * closing - .23 * flight, portrait)],
      roll: get("roll") * radians * lerp(1,.58,portrait), aperture: get("aperture"), focusDepth,
      wind: .27 + .26 * flight, scan: survey, rootLight: .13 + .87 * soil
    };
  }

  const studies = [
    { start: .31, end: .475, key: "fruit", name: "Fruiting pod" },
    { start: .505, end: .665, key: "leaf", name: "Understory leaf" },
    { start: 1.23, end: 1.445, key: "scar", name: "Hardwood anchor" },
    { start: 1.51, end: 1.805, key: "rootStudy", name: "Soil profile" },
    { start: 2.475, end: 2.645, key: "newGrowth", name: "New canopy growth" }
  ];
  function detail(progress) {
    const study = studies.find(s => progress > s.start && progress < s.end);
    if (!study) return null;
    const opacity = ease(clamp(Math.min(progress-study.start,study.end-progress)/.035,0,1));
    return {name: study.name, anchor: window.SproutlyTreeModel.create().anchors[study.key], opacity};
  }
  window.SproutlyTreeCamera = { sample, detail };
})();
