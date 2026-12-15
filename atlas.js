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
  const guide = document.querySelector("#field-guide");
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
    const still = showChapter(position);
    window.dispatchEvent(new CustomEvent("grove:frame", {
      detail: { chapter: position, reduced: motion.matches, still }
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
    const guideTop = guide.getBoundingClientRect().top;
    const readingGuide = guideTop <= window.innerHeight * .52;
    const covered = guideTop <= 2;
    if (guideCoversScene !== covered) {
      guideCoversScene = covered;
      window.dispatchEvent(new CustomEvent("grove:guide", { detail: { visible: covered } }));
    }
    if (inGuide !== readingGuide) {
      inGuide = readingGuide;
      root.classList.toggle("in-guide", inGuide);
      instruments.inert = inGuide;
      active = -1;
    }
    target = progressAtScroll();
    if (!cameraFrame) cameraFrame = requestAnimationFrame(scrub);
  }

  function showChapter(progress) {
    updateRootLight(progress);
    // Each macro has its own reading stop between the four chapter openings.
    const current = Math.round(progress);
    let still = current;
    for (const note of notes) {
      const visible = progress >= note.start && progress < note.end;
      if (visible) still = note.pose;
      note.element.classList.toggle("on-screen", visible && !inGuide);
      note.element.inert = staged && (!visible || inGuide);
    }
    chapters.forEach((section, index) => {
      const distance = progress - index;
      const visible = !inGuide && distance >= -.24 && (distance < .22 || index === chapters.length - 1);
      spreads[index].inert = staged && !visible;
      section.classList.toggle("between-scenes", staged && !visible);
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

  function onScroll() {
    if (!pending) pending = requestAnimationFrame(paintChapter);
  }
  function measure() {
    staged = spreads.every(spread => spread.offsetHeight <= window.innerHeight + 2);
    root.classList.toggle("atlas-stage", staged);
    chapters.forEach(section => section.classList.toggle("staged-chapter", staged));
    offsets = chapters.map(section => section.offsetTop);
    onScroll();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  window.addEventListener("pageshow", () => {
    // Let the browser land on a shared chapter before easing later navigation.
    position = undefined;
    measure();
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
  let labelWidth = 0;
  window.addEventListener("resize", () => { labelWidth = 0; }, { passive: true });
  window.addEventListener("grove:detail", ({detail}) => {
    const {name, x, y, opacity} = detail;
    callout.hidden = !opacity || x < 16 || x > innerWidth-16 || y < 82 || y > innerHeight-80;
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
