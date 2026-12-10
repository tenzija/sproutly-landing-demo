(() => {
  "use strict";

  // Each lens is composed for a named place on the same specimen. Height is
  // the vertical field of view in model units at that point. The middle of
  // each leg is available for flight while the ends leave time to read.
  const shots = [
    { at: 0,   aim: "grove", bearing: -13, tilt: 18, height: 13.6, phone: 10.9, fov: 39, shift: .405, roll: 0, aperture: 0 },
    { at: .12, aim: "grove", bearing: -10, tilt: 18, height: 13.1, phone: 10.6, fov: 40, shift: .40, roll: 0, aperture: 0 },
    { at: .28, aim: "fruit", bearing: 12, tilt: 16, height: 5.35, phone: 4.45, fov: 43, shift: .20, roll: -2, aperture: .22 },
    { at: .43, aim: "fruit", bearing: 35, tilt: 9, height: 1.32, phone: 1.15, fov: 40, shift: .035, roll: -6, aperture: .86 },
    { at: .55, aim: "leaf", bearing: 42, tilt: 21, height: 1.08, phone: .87, fov: 46, shift: -.06, roll: -9, aperture: 1 },
    { at: .71, aim: "fork", bearing: 35, tilt: -6, height: 3.3, phone: 2.75, fov: 47, shift: -.30, roll: -3, aperture: .39 },
    { at: .92, aim: "fork", bearing: 25, tilt: 8, height: 4.8, phone: 4.5, fov: 37, shift: -.43, roll: 0, aperture: .22 },
    { at: 1.1, aim: "fork", bearing: 29, tilt: 9, height: 4.75, phone: 4.5, fov: 37, shift: -.43, roll: 0, aperture: .22 },
    { at: 1.33, aim: "scar", bearing: 51, tilt: 4, height: 1.83, phone: 1.55, fov: 42, shift: -.20, roll: 4, aperture: .82 },
    { at: 1.54, aim: "rootStudy", bearing: 89, tilt: 68, height: 2.7, phone: 2.25, fov: 48, shift: .03, roll: 8, aperture: .65 },
    { at: 1.7, aim: "rootStudy", bearing: 104, tilt: 5, height: 2.15, phone: 1.9, fov: 42, shift: .19, roll: 3, aperture: .48 },
    { at: 1.94, aim: "crossSection", bearing: 108, tilt: -4, height: 6.4, phone: 6.05, fov: 38, shift: .42, roll: 0, aperture: .13 },
    { at: 2.12, aim: "crossSection", bearing: 112, tilt: -4, height: 6.45, phone: 6.1, fov: 38, shift: .42, roll: 0, aperture: .13 },
    { at: 2.39, aim: "crossSection", bearing: 125, tilt: -12, height: 6.1, phone: 4.9, fov: 46, shift: .16, roll: -4, aperture: .3 },
    { at: 2.59, aim: "grove", bearing: 167, tilt: 46, height: 11.6, phone: 8.5, fov: 48, shift: .01, roll: -5, aperture: .07 },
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
  let focus;

  function sample(progress, aspect) {
    if (!focus) {
      const marks = { grove: [0,2.23,0], crossSection: [0,.18,0], ...window.SproutlyTreeModel.create().anchors };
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
    const height = Math.max(get("height") * lerp(1, 1.68, portrait), get("phone") / ratio)
      * (1 + .27 * closing * portrait);
    const fov = get("fov");
    const distance = height / (2 * Math.tan(fov * radians / 2));
    const bearing = get("bearing") * radians, tilt = get("tilt") * radians;
    const horizontal = distance * Math.cos(tilt);
    const target = focus.map(axis => axis(i, t, step));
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
      shift: [lerp(get("shift"), 0, portrait), lerp(.015, .39 + .16 * closing - .28 * flight, portrait)],
      roll: get("roll") * radians * lerp(1,.58,portrait), aperture: get("aperture"), focusDepth: distance,
      wind: .27 + .26 * flight, scan: survey, rootLight: .13 + .87 * soil
    };
  }

  const studies = [
    { start: .31, end: .475, key: "fruit", name: "Fig fruit" },
    { start: .48, end: .665, key: "leaf", name: "Leaf venation" },
    { start: 1.23, end: 1.445, key: "scar", name: "Branch scar" },
    { start: 1.51, end: 1.805, key: "rootStudy", name: "Buttress root" }
  ];
  function detail(progress) {
    const study = studies.find(s => progress > s.start && progress < s.end);
    if (!study) return null;
    const opacity = ease(clamp(Math.min(progress-study.start,study.end-progress)/.035,0,1));
    return {name: study.name, anchor: window.SproutlyTreeModel.create().anchors[study.key], opacity};
  }
  window.SproutlyTreeCamera = { sample, detail };
})();
