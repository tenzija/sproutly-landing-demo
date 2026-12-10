(() => {
  "use strict";

  // Each lens is composed for a named place on the same specimen. Height is
  // the vertical field of view in model units at that point. The middle of
  // each leg is available for flight while the ends leave time to read.
  const shots = [
    { at: 0,   aim: "grove", bearing: -13, tilt: 18, height: 13.6, phone: 10.9, fov: 39, shift: .405, roll: 0, aperture: 0 },
    { at: .12, aim: "grove", bearing: -10, tilt: 18, height: 13.1, phone: 10.6, fov: 40, shift: .40, roll: 0, aperture: 0 },
    { at: .28, aim: "fruit", bearing: 12, tilt: 16, height: 5.35, phone: 4.45, fov: 43, shift: .20, roll: -2, aperture: .22 },
    { at: .43, aim: "fruit", bearing: 35, tilt: 9, height: 1.10, phone: .99, fov: 40, shift: .035, roll: -6, aperture: .86 },
    { at: .55, aim: "leaf", bearing: 42, tilt: 21, height: 1.08, phone: .87, fov: 46, shift: -.06, roll: -9, aperture: 1 },
    { at: .71, aim: "fork", bearing: 35, tilt: -6, height: 3.3, phone: 2.75, fov: 47, shift: -.30, roll: -3, aperture: .39 },
    { at: .92, aim: "fork", bearing: 25, tilt: 8, height: 4.8, phone: 4.5, fov: 37, shift: -.43, roll: 0, aperture: .22 },
    { at: 1.1, aim: "fork", bearing: 29, tilt: 9, height: 4.75, phone: 4.5, fov: 37, shift: -.43, roll: 0, aperture: .22 },
    { at: 1.33, aim: "scar", bearing: 51, tilt: 4, height: 1.83, phone: 1.55, fov: 42, shift: -.20, roll: 4, aperture: .82 },
    { at: 1.54, aim: "rootStudy", bearing: 101, tilt: 49, height: 3.6, phone: 2.9, fov: 45, shift: .03, roll: 2, aperture: .52 },
    { at: 1.7, aim: "rootStudy", bearing: 106, tilt: 14, height: 2.9, phone: 2.5, fov: 41, shift: .19, roll: 0, aperture: .38 },
    { at: 1.94, aim: "crossSection", bearing: 106, tilt: 14, height: 6.85, phone: 6.35, fov: 38, shift: .42, roll: 0, aperture: .1 },
    { at: 2.16, aim: "crossSection", bearing: 106, tilt: 14, height: 6.85, phone: 6.35, fov: 38, shift: .42, roll: 0, aperture: .1 },
    { at: 2.29, aim: "collar", bearing: 106, tilt: 14, height: 4.6, phone: 3.75, fov: 39, shift: .17, roll: 0, aperture: .18 },
    { at: 2.435, aim: "newGrowth", bearing: 107, tilt: 12, height: 1.68, phone: 1.36, fov: 40, shift: .04, roll: 0, aperture: .66 },
    { at: 2.49, aim: "newGrowth", bearing: 112, tilt: 13, height: 1.32, phone: 1.09, fov: 40, shift: .035, roll: 0, aperture: .66 },
    { at: 2.665, aim: "grove", bearing: 155, tilt: 33, height: 10.9, phone: 8.65, fov: 46, shift: .07, roll: -2, aperture: .1 },
    { at: 2.84, aim: "grove", bearing: 210, tilt: 36, height: 14.4, phone: 11.0, fov: 40, shift: .32, roll: -1, aperture: 0 },
    { at: 3, aim: "grove", bearing: 221, tilt: 23, height: 14.1, phone: 11.1, fov: 38, shift: .405, roll: 0, aperture: 0 }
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
    ["bearing", "tilt", "height", "phone", "fov", "shift", "roll", "aperture"]
      .map(key => [key, curve(shot => shot[key])])
  );
  let focus, marks, rootNetwork, surveyFrame;

  // Fit the planted roots in the free part of the page at the survey's fixed
  // bearing. A near feeder needs more room on screen than a far one of equal size.
  function frameRootSystem(aspect, portrait) {
    if (surveyFrame?.aspect === aspect) return surveyFrame;
    const soilShot = shots.find(shot => shot.aim === "crossSection");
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
        if (path.kind === "aerial" && point[1] > rootNetwork.bounds.max[1]) continue;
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
    surveyFrame = { aspect, target, height: 2 * distance * tan };
    return surveyFrame;
  }

  function sample(progress, aspect, trace = null) {
    if (!focus) {
      const model = window.SproutlyTreeModel.create();
      rootNetwork = model.rootNetwork;
      marks = { grove: [0,2.23,0], crossSection: [1.65,-.35,-.23], collar: rootNetwork.paths[0].points[0], ...model.anchors };
      focus = [0,1,2].map(axis => curve(shot => marks[shot.aim][axis]));
    }
    const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 3);
    const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
    let i = 0;
    while (i < shots.length - 2 && shots[i + 1].at < p) i++;
    const step = shots[i + 1].at - shots[i].at;
    const t = (p - shots[i].at) / step;
    const get = key => tracks[key](i, t, step);

    const portrait = ease(clamp((1.28 - ratio) / .34, 0, 1));
    // The Impact figures occupy more of a phone screen than the opening copy.
    // Lift and withdraw along the same arc to leave the entire crown in view.
    const closing = ease(clamp((p - 2.48) / .52, 0, 1));
    let height = Math.max(get("height") * lerp(1, 1.68, portrait), get("phone") / ratio)
      * (1 + .27 * closing * portrait);
    const target = focus.map(axis => axis(i, t, step));
    let spread = 0;
    if (Number.isFinite(trace)) {
      const gate = ease(clamp((p - 1.70) / .23, 0, 1)) * (1 - ease(clamp((p - 2.25) / .11, 0, 1)));
      spread = gate * ease(clamp(trace / .84, 0, 1));
      const wide = frameRootSystem(ratio, portrait);
      for (let axis = 0; axis < 3; axis++) target[axis] = lerp(target[axis], wide.target[axis], spread);
      height = lerp(height, wide.height, spread);
    }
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
        lerp(lerp(.015, .39 + .16 * closing - .28 * flight, portrait), lerp(.045, .50, portrait), spread)],
      roll: get("roll") * radians * lerp(1,.58,portrait), aperture: get("aperture"), focusDepth,
      wind: .27 + .26 * flight, scan: survey, rootLight: .13 + .87 * soil
    };
  }

  const studies = [
    { start: .31, end: .475, key: "fruit", name: "Fig fruit" },
    { start: .505, end: .665, key: "leaf", name: "Leaf venation" },
    { start: 1.23, end: 1.445, key: "scar", name: "Branch scar" },
    { start: 1.51, end: 1.805, key: "rootStudy", name: "Buttress root" },
    { start: 2.405, end: 2.525, key: "newGrowth", name: "Fig leaf bud" }
  ];
  function detail(progress) {
    const study = studies.find(s => progress > s.start && progress < s.end);
    if (!study) return null;
    const opacity = ease(clamp(Math.min(progress-study.start,study.end-progress)/.035,0,1));
    return {name: study.name, anchor: window.SproutlyTreeModel.create().anchors[study.key], opacity};
  }
  window.SproutlyTreeCamera = { sample, detail };
})();
