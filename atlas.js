(() => {
  "use strict";

  const chapters = Array.from(document.querySelectorAll("main .chapter"));
  const navigation = document.querySelectorAll(".desktop-nav a, .ticks a, .index-links a");
  const names = ["The plot", "Field record", "Living soil", "Impact"];
  const spreads = chapters.map(section => section.querySelector(".spread"));
  const notes = Array.from(document.querySelectorAll(".field-note"), element => {
    const pose = Number(element.dataset.pose);
    element.style.setProperty("--stop", (pose % 1) * 100 + "%");
    return { element, pose, start: Number(element.dataset.start), end: Number(element.dataset.end) };
  });
  // Word-sized masks keep the editorial line breaks free to change on phones.
  for (const title of document.querySelectorAll(".field-note h3")) {
    const words = title.textContent.trim().split(/\s+/);
    const fragment = document.createDocumentFragment();
    words.forEach((word, index) => {
      const mask = document.createElement("span"), ink = document.createElement("span");
      mask.className = "word-mask";
      mask.style.setProperty("--order", Math.min(index, 5));
      ink.textContent = word;
      mask.append(ink);
      if (index) fragment.append(" ");
      fragment.append(mask);
    });
    title.replaceChildren(fragment);
  }
  const guide = document.querySelector("#field-guide");
  const impact = chapters[chapters.length - 1];
  const mast = document.querySelector(".mast");
  const world = document.querySelector("#world");
  const instruments = document.querySelector(".instrument");
  let staged = false, inGuide = false, guideCoversScene = false, lastTraceTime = -1, lastReduced = null;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const chapterNumber = document.querySelector("#chapter-number");
  const chapterName = document.querySelector("#chapter-name");
  const advance = document.querySelector("#advance");
  const advanceLabel = advance.querySelector("span");
  const ticks = Array.from(document.querySelectorAll(".ticks a"));
  const root = document.documentElement;
  const clamp = value => Math.max(0,Math.min(1,value));
  const ease = value => { const t = clamp(value); return t*t*(3-2*t); };
  let offsets = [], readingStops = [];
  let labelWidth = 0;
  const portrait = matchMedia("(max-aspect-ratio: 10/9)");
  let active = -1;
  let lastTravel = -1, lastHeight = 0, mastHeight = 0;
  let pending = 0;
  let position;
  let velocity = 0;
  let target = 0;
  let lastTime = 0;
  let cameraFrame = 0;

  // Wheel, touch, scrollbar, and anchor navigation all feed one camera clock.
  function scrub(time) {
    cameraFrame = 0;
    if (document.hidden) { lastTime = 0; return; }
    const dt = (lastTime ? Math.min(80, time - lastTime) : 16) / 1000;
    lastTime = time;
    if (position === undefined) target = progressAtScroll();
    if (position === undefined || motion.matches) {
      position = target;
      velocity = 0;
    } else {
      // An exact critically damped step gives a wheel notch a soft start.
      // Touch, trackpad and keyboard still use the native scroll position.
      const rate = 24, offset = position - target;
      const impulse = velocity + rate * offset;
      const decay = Math.exp(-rate * dt);
      position = target + (offset + impulse * dt) * decay;
      velocity = (velocity - rate * impulse * dt) * decay;
      if (offset * (position - target) <= 0 ||
          (Math.abs(target - position) < .0004 && Math.abs(velocity) < .009)) {
        position = target;
        velocity = 0;
      }
    }
    const still = showChapter(position);
    window.dispatchEvent(new CustomEvent("grove:frame", {
      detail: { chapter: position, reduced: motion.matches, still }
    }));
    if (position !== target) cameraFrame = requestAnimationFrame(scrub);
    else lastTime = 0;
  }

  function progressAtScroll() {
    const y = Math.max(0, window.scrollY);
    if (readingStops.length) {
      const next = readingStops.findIndex(stop => stop.y > y);
      if (next < 0) return readingStops[readingStops.length - 1].pose;
      if (next === 0) return 0;
      const a = readingStops[next - 1], b = readingStops[next];
      const fraction = clamp((y - a.y) / (b.y - a.y));
      // Give the reader time with the current specimen before moving to the next.
      const t = ease((fraction - .24) / .76);
      return a.pose + (b.pose - a.pose) * t;
    }
    let start = offsets.length - 1;
    while (start > 0 && y < offsets[start]) start--;
    // The camera arrives when the next chapter's text occupies the viewport.
    const distance = offsets[start + 1] - offsets[start];
    const fraction = distance ? Math.min(1, (y - offsets[start]) / distance) : 0;
    return start + fraction;
  }
  function paintChapter() {
    pending = 0;
    const guideTop = guide.getBoundingClientRect().top;
    const height = window.innerHeight;
    const travel = Math.max(0, Math.min(height, height - guideTop));
    if (travel !== lastTravel || height !== lastHeight) {
      lastTravel = travel;
      lastHeight = height;
      const passage = travel / height;
      const controls = 1 - ease(passage / .14);
      instruments.style.setProperty("--controls-opacity", controls.toFixed(3));
      instruments.inert = controls === 0;
      mast.style.setProperty("--mast-fill", ease((passage - .02) / .49).toFixed(3));
      impact.style.setProperty("--passed", Math.max(0, window.scrollY - offsets[offsets.length - 1]).toFixed(1) + "px");
      world.style.setProperty("--guide-travel", travel.toFixed(1) + "px");
      world.style.setProperty("--tree-exit-y", (-travel * .46).toFixed(1) + "px");
      world.style.setProperty("--scene-opacity", (1 - ease((passage - .79) / .19)).toFixed(3));
    }
    // On reaching Impact the final spread can leave in normal page geometry,
    // at the same speed as the guide as it enters from below.
    impact.classList.toggle("leaving-plot", window.scrollY >= offsets[offsets.length - 1]);
    const readingGuide = guideTop <= height * .52;
    const covered = guideTop <= 2;
    if (guideCoversScene !== covered) {
      guideCoversScene = covered;
      window.dispatchEvent(new CustomEvent("grove:guide", { detail: { visible: covered } }));
    }
    if (inGuide !== readingGuide) {
      inGuide = readingGuide;
      root.classList.toggle("in-guide", inGuide);
      active = -1;
    }
    target = progressAtScroll();
    if (!cameraFrame) cameraFrame = requestAnimationFrame(scrub);
  }

  function showChapter(progress) {
    updateRootLight(progress);
    // Each macro has its own reading stop between the four chapter openings.
    const current = portrait.matches ? Math.floor(progress + .24) : Math.round(progress);
    let still = current;
    for (const note of notes) {
      const visible = progress >= note.start && progress < note.end;
      if (visible) still = note.pose;
      note.element.classList.toggle("on-screen", visible && !inGuide);
      const inactive = staged && (!visible || inGuide);
      if (note.element.inert !== inactive) note.element.inert = inactive;
      setPassage(note.element, visible && !inGuide, progress < note.start);
    }
    chapters.forEach((section, index) => {
      const distance = progress - index;
      const visible = section === impact
        ? distance >= -.24 && !guideCoversScene
        : !inGuide && distance >= -.24 && distance < .22;
      const inactive = staged && !visible;
      if (spreads[index].inert !== inactive) spreads[index].inert = inactive;
      section.classList.toggle("between-scenes", staged && !visible);
      setPassage(spreads[index], visible, distance < 0);
      ticks[index].style.setProperty("--tick-progress", clamp(progress-index).toFixed(3));
    });
    if (active === current) return still;
    active = current;
    chapterNumber.textContent = String(current + 1).padStart(2, "0");
    chapterName.textContent = names[current];
    navigation.forEach(link => {
      if (link.hash === (inGuide ? "#field-guide" : "#" + chapters[current].id)) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    const last = current === chapters.length - 1;
    advance.href = last ? "#field-guide" : "#" + chapters[current + 1].id;
    advanceLabel.textContent = last ? "Explore the field guide" : "Scroll to explore";
    advance.setAttribute("aria-label", last ? "Explore the field guide" : "Continue to " + names[current + 1]);
    advance.querySelector("use").setAttribute("href", last ? "#icon-compass" : "#icon-mouse");
    return still;
  }

  function setPassage(element, visible, ahead) {
    const side = visible ? "here" : ahead ? "ahead" : "past";
    if (element.dataset.passage !== side) element.dataset.passage = side;
  }

  function onScroll() {
    if (!pending) pending = requestAnimationFrame(paintChapter);
  }
  function measure() {
    const wasStaged = staged;
    const anchored = notes.find(note => "#" + note.element.id === location.hash);
    const previousStop = anchored && readingStops.find(stop => stop.pose === anchored.pose);
    const wasAtNote = previousStop && Math.abs(window.scrollY - previousStop.y) <= 2;
    // Measure the pinned composition without the extra reading space of the flow layout.
    root.classList.add("measuring-spreads");
    staged = spreads.every(spread => spread.offsetHeight <= window.innerHeight + 2);
    root.classList.remove("measuring-spreads");
    root.classList.toggle("atlas-stage", staged);
    chapters.forEach(section => section.classList.toggle("staged-chapter", staged));
    offsets = chapters.map(section => section.offsetTop);
    readingStops = !staged && portrait.matches
      ? [...chapters.map((element, pose) => ({ element, pose })), ...notes]
        .map(({ element, pose }) => ({ y: window.scrollY + element.getBoundingClientRect().top, pose }))
        .sort((a, b) => a.y - b.y)
      : [];
    labelWidth = 0;
    mastHeight = mast.offsetHeight;
    impact.style.setProperty("--mast-height", mastHeight + "px");
    if (wasAtNote) anchored.element.scrollIntoView({ block: "start", behavior: "instant" });
    if (wasStaged !== staged || position === undefined) {
      position = target = progressAtScroll();
      velocity = 0;
      showChapter(position);
    }
    onScroll();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  window.addEventListener("pageshow", event => {
    // Let the browser land on a shared chapter before easing later navigation.
    position = undefined;
    measure();
    const note = notes.find(item => "#" + item.element.id === location.hash);
    if (note && !event.persisted && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
      note.element.scrollIntoView({ block: "start", behavior: "instant" });
      position = target = progressAtScroll();
      showChapter(position);
    }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) measure(); });
  motion.addEventListener("change", onScroll);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.querySelector("main"));
  for (const element of [...spreads, ...notes.map(note => note.element)]) setPassage(element, false, true);
  root.classList.add("guide-scroll");
  measure();

  // Unpinned layouts reveal content as it reaches the reading area. Without
  // an observer (or with reduced motion), the entire document is readable.
  if ("IntersectionObserver" in window) {
    const reader = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.target.closest(".staged-chapter")) continue;
        if (!motion.matches) entry.target.classList.add("read-once");
        reader.unobserve(entry.target);
      }
    }, { threshold: .08 });
    document.querySelectorAll(".copy, .note-copy, .guide-entries article").forEach(el => reader.observe(el));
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
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.classList.contains("skip") || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = document.getElementById(link.hash.slice(1));
    if (!destination) return;
    event.preventDefault();
    link.closest("dialog")?.close();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    // A second destination can be chosen while the first trip is still moving.
    window.scrollTo({ top: window.scrollY, behavior: "instant" });
    const top = destination.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: motion.matches ? "instant" : "smooth" });
    if (event.detail === 0) {
      const focusDestination = () => {
        if (location.hash !== link.hash) return;
        destination.tabIndex = -1;
        destination.focus({ preventScroll: true });
      };
      if (motion.matches || Math.abs(top - window.scrollY) < 2) focusDestination();
      else window.addEventListener("scrollend", focusDestination, { once: true });
    }
  });

  const pin = document.querySelector(".tree-pin");
  const callout = document.getElementById("field-callout");
  const partName = callout.querySelector("span");
  if ("ResizeObserver" in window) new ResizeObserver(() => { labelWidth = 0; }).observe(partName);
  window.addEventListener("grove:detail", ({detail}) => {
    const {name, x, y, opacity} = detail;
    const labelFloor = portrait.matches ? innerHeight * .46 : innerHeight - 80;
    callout.hidden = !opacity || x < 16 || x > innerWidth-16 || y < mastHeight + 28 || y > labelFloor;
    if (callout.hidden) return;
    if (partName.textContent !== name || !labelWidth) {
      partName.textContent = name;
      labelWidth = partName.offsetWidth;
    }
    callout.classList.toggle("to-left", x + labelWidth + 36 > innerWidth);
    callout.style.transform = "translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0)";
    callout.style.opacity = opacity.toFixed(3);
  });
  window.addEventListener("grove:anchor", ({ detail }) => {
    pin.hidden = !detail.visible;
    if (detail.visible) {
      pin.classList.toggle("pin-left", detail.x + 155 > innerWidth);
      pin.style.setProperty("--pin-x", detail.x.toFixed(1) + "px");
      pin.style.setProperty("--pin-y", detail.y.toFixed(1) + "px");
    }
  });

  function updateRootLight(progress) {
    const reduced = motion.matches;
    const time = clamp((progress - 1.98) / .40);
    const active = time > 0 && time < 1;
    if (time === lastTraceTime && reduced === lastReduced) return;
    lastTraceTime = time;
    lastReduced = reduced;
    const value = reduced ? 1 : ease((time - .035) / .71);
    const opacity = reduced ? .52 : ease(time / .24) * ease((1 - time) / .29);
    const framing = reduced ? 0 : value * ease((1 - time) / .27);
    window.dispatchEvent(new CustomEvent("grove:root-trace", {
      detail: { active, value, opacity: active ? opacity : 0, framing: active ? framing : 0 }
    }));
  }
})();
