(() => {
  "use strict";

  const chapters = Array.from(document.querySelectorAll("main .chapter"));
  const navigation = document.querySelectorAll(".desktop-nav a, .ticks a, .index-links a");
  const names = ["The grove", "Tree record", "Ecosystem", "Impact"];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const chapterNumber = document.querySelector("#chapter-number");
  const chapterName = document.querySelector("#chapter-name");
  const advance = document.querySelector("#advance");
  const advanceLabel = advance.querySelector("span");
  const ticks = Array.from(document.querySelectorAll(".ticks a"));
  const root = document.documentElement;
  const clamp = value => Math.max(0,Math.min(1,value));
  const ease = value => { const t = clamp(value); return t*t*(3-2*t); };
  let offsets = [];
  let active = -1;
  let pending = 0;
  let position;
  let target = 0;
  let lastTime = 0;
  let cameraFrame = 0;

  // Wheel, touch, scrollbar, and anchor navigation all feed one camera clock.
  function scrub(time) {
    cameraFrame = 0;
    if (document.hidden) { lastTime = 0; return; }
    const dt = lastTime ? Math.min(80, time - lastTime) : 16;
    lastTime = time;
    if (position === undefined) target = progressAtScroll();
    if (position === undefined || motion.matches) position = target;
    else position += (target - position) * (1 - Math.exp(-dt / 78));
    if (Math.abs(target - position) < .0004) position = target;
    showChapter(position);
    window.dispatchEvent(new CustomEvent("grove:frame", {
      detail: { chapter: position, reduced: motion.matches }
    }));
    if (position !== target) cameraFrame = requestAnimationFrame(scrub);
    else lastTime = 0;
  }

  function progressAtScroll() {
    const y = Math.max(0, window.scrollY);
    let start = offsets.length - 1;
    while (start > 0 && y < offsets[start]) start--;
    // The camera arrives when the next chapter's text occupies the viewport.
    const distance = offsets[start + 1] - offsets[start];
    const fraction = distance ? Math.min(1, (y - offsets[start]) / distance) : 0;
    return start + fraction;
  }
  function paintChapter() {
    pending = 0;
    target = progressAtScroll();
    if (!cameraFrame) cameraFrame = requestAnimationFrame(scrub);
  }

  function showChapter(progress) {
    const chapter = motion.matches ? Math.round(progress) : progress;
    const exposure = ease((chapter - 1.64) / .18) * (1 - ease((chapter - 2.23) / .14));
    const exposureChanged = exposure !== rootExposure;
    rootExposure = exposure;
    if (manualTrace && (chapter < 1.64 || chapter > 2.37)) {
      manualTrace = false;
      pauseTrace();
      setTrace(0, false);
    } else if (playFrame && (progress < 1.82 || progress > 2.22)) {
      pauseTrace();
    }
    if (!manualTrace) {
      const following = !motion.matches && progress > 2 && progress < 2.37;
      const time = following ? clamp((progress - 2) / .29) : 0;
      if (following !== isTracing || time !== traceTime) setTrace(time, following);
    } else if (exposureChanged) setTrace(traceTime);
    const current = Math.round(progress);
    chapters.forEach((section, index) => {
      const staged = section.classList.contains("staged-chapter");
      const travel = progress - index;
      const depart = travel > 0;
      const ink = staged ? (motion.matches ? Number(index === current)
        : ease(depart ? (.34-travel)/.20 : (.32+travel)/.21)) : 1;
      const title = staged && !motion.matches ? ease(depart ? (.32-travel)/.15 : (.31+travel)/.15) : 1;
      const inactive = staged && ink < .015;
      // Keep tall or zoomed layouts in document flow so every control is reachable.
      section.inert = inactive;
      section.classList.toggle("between-scenes", inactive);
      section.style.setProperty("--chapter-ink",ink.toFixed(3));
      section.style.setProperty("--line-travel",((depart ? -1 : 1)*(1-title)*88).toFixed(2)+"%");
      section.style.setProperty("--copy-travel",((depart ? -1 : 1)*(1-ink)*19).toFixed(2)+"px");
      ticks[index].style.setProperty("--tick-progress",clamp(progress-index).toFixed(3));
    });
    if (active === current) return;
    active = current;
    chapterNumber.textContent = String(current + 1).padStart(2, "0");
    chapterName.textContent = names[current];
    navigation.forEach(link => {
      if (link.hash === "#" + chapters[current].id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    const last = current === chapters.length - 1;
    advance.href = "#" + chapters[last ? 0 : current + 1].id;
    advanceLabel.textContent = last ? "Back to the grove" : "Scroll to explore";
    advance.setAttribute("aria-label", last ? "Back to the grove" : "Continue to " + names[current + 1]);
    advance.querySelector("use").setAttribute("href", last ? "#icon-compass" : "#icon-mouse");
  }

  function onScroll() {
    if (!pending) pending = requestAnimationFrame(paintChapter);
  }
  function measure() {
    offsets = chapters.map(section => section.offsetTop);
    const fits = chapters.map(section => section.querySelector(".spread").offsetHeight <= window.innerHeight + 2);
    chapters.forEach((section, i) => {
      section.classList.toggle("staged-chapter", fits[i]);
      section.classList.toggle("reading-chapter", !fits[i]);
    });
    root.classList.toggle("atlas-stage", fits.every(Boolean));
    onScroll();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  window.addEventListener("pageshow", () => {
    // Let the browser land on a shared chapter before easing later navigation.
    position = undefined;
    measure();
    requestAnimationFrame(() => root.classList.add("atlas-navigable"));
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) measure(); });
  motion.addEventListener("change", onScroll);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.querySelector("main"));
  measure();

  if (!location.hash && window.scrollY < 2 && !motion.matches) {
    function enter() {
      if (target < .025 && !motion.matches) root.classList.add("grove-arrival");
    }
    window.addEventListener("grove:ready",enter,{once:true});
    window.addEventListener("scroll",()=>root.classList.remove("grove-arrival"),{once:true,passive:true});
  }

  document.querySelectorAll("[data-open]").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById(button.dataset.open).showModal();
    });
  });
  document.querySelectorAll("dialog").forEach(dialog => {
    dialog.querySelector(".close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      }
    });
  });
  document.querySelectorAll(".index-links a, [data-jump]").forEach(link => {
    link.addEventListener("click", () => link.closest("dialog").close());
  });

  const pin = document.querySelector(".tree-pin");
  const callout = document.getElementById("field-callout");
  const partName = callout.querySelector("span");
  window.addEventListener("grove:detail", ({detail}) => {
    const {name, x, y, opacity} = detail;
    callout.hidden = !opacity || x < 16 || x > innerWidth-16 || y < 82 || y > innerHeight-80;
    if (callout.hidden) return;
    if (partName.textContent !== name) partName.textContent = name;
    callout.classList.toggle("to-left",x > innerWidth*.60);
    callout.style.transform = "translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0)";
    callout.style.opacity = opacity.toFixed(3);
  });
  window.addEventListener("grove:anchor", ({ detail }) => {
    pin.hidden = !detail.visible;
    if (detail.visible) {
      pin.style.setProperty("--pin-x", detail.x.toFixed(1) + "px");
      pin.style.setProperty("--pin-y", detail.y.toFixed(1) + "px");
    }
  });

  const range = document.getElementById("root-range");
  const landmark = document.getElementById("root-landmark");
  const play = document.getElementById("root-play");
  const playIcon = play.querySelector("use");
  let traceTime = 0, rootExposure = 0, isTracing = false, manualTrace = false, playFrame = 0;
  let stations;
  function landmarks() {
    if (!stations) {
      const paths = window.SproutlyTreeModel.create().rootNetwork.paths;
      const onset = kind => Math.min(...paths.filter(path => path.kind === kind)
        .map(path => path.start));
      stations = [[0,"Root collar"],[.05,"Buttresses"],[onset("lateral"),"Lateral roots"],
        [onset("feeder"),"Feeder roots"],[onset("hair"),"Root hairs"],[1,"Full network"]];
    }
    return stations;
  }
  function updatePlay() {
    let label = traceTime > 0 ? "Resume root network animation" : "Play root network animation";
    if (motion.matches) label = traceTime >= 1 ? "Return to root collar" : "Next root network stage";
    else if (playFrame) label = "Pause root network animation";
    else if (traceTime >= 1) label = "Replay root network animation";
    if (play.title === label) return;
    play.setAttribute("aria-label", label);
    play.title = label;
    playIcon.setAttribute("href", playFrame ? "#icon-pause" : traceTime >= 1 ? "#icon-replay" : "#icon-play");
  }
  function setTrace(time, active = true) {
    traceTime = clamp(time);
    isTracing = active;
    // Leave the complete network on screen before the light recedes. The
    // camera settles at the collar in time for a continuous replay.
    const value = motion.matches ? traceTime : ease((traceTime - .025) / .745);
    const release = motion.matches ? 0 : ease((traceTime - .85) / .15);
    const opacity = motion.matches ? 1 : ease(traceTime / .11) * (1 - release);
    const framing = value * (motion.matches ? 1 : 1 - ease((traceTime - .84) / .16));
    const percent = Math.round(100 * traceTime);
    let name = landmarks().filter(([at]) => value >= at).at(-1)[1];
    if (release > 0) name = traceTime === 1 ? "Trace complete" : "Fading out";
    if (landmark.textContent !== name) landmark.textContent = name;
    if (range.valueAsNumber !== percent) range.value = percent;
    range.style.setProperty("--traced", percent + "%");
    range.setAttribute("aria-valuetext", name + ", " + percent + "%");
    window.dispatchEvent(new CustomEvent("grove:root-trace", {
      detail: { value, active, framing, opacity: active ? opacity * (manualTrace ? rootExposure : 1) : 0 }
    }));
    if (!playFrame) updatePlay();
  }
  function pauseTrace() {
    cancelAnimationFrame(playFrame);
    playFrame = 0;
    updatePlay();
  }
  range.addEventListener("input", () => {
    manualTrace = true;
    pauseTrace();
    setTrace(range.valueAsNumber / 100);
  });
  play.addEventListener("click", () => {
    manualTrace = true;
    if (playFrame) return pauseTrace();
    if (motion.matches) {
      const next = landmarks().find(([at]) => at > traceTime);
      return setTrace(next ? next[0] : 0);
    }
    if (traceTime >= 1) setTrace(0);
    const initial = traceTime, started = performance.now();
    function advanceTrace(now) {
      setTrace(initial + (now - started) / 10800);
      if (traceTime < 1) playFrame = requestAnimationFrame(advanceTrace);
      else pauseTrace();
    }
    playFrame = requestAnimationFrame(advanceTrace);
    updatePlay();
  });
  motion.addEventListener("change", () => {
    pauseTrace();
    if (manualTrace) setTrace(traceTime);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseTrace(); });
  document.addEventListener("toggle", event => { if (event.target.matches("dialog[open]")) pauseTrace(); }, true);
  updatePlay();
})();
