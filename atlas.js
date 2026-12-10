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
  let staged = false;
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

  function paintChapter() {
    pending = 0;
    const y = Math.max(0, window.scrollY);
    let start = offsets.length - 1;
    while (start > 0 && y < offsets[start]) start--;
    // The camera arrives when the next chapter's text occupies the viewport.
    const distance = offsets[start + 1] - offsets[start];
    const fraction = distance ? Math.min(1, (y - offsets[start]) / distance) : 0;
    const progress = start + fraction;
    target = progress;
    if (!cameraFrame) cameraFrame = requestAnimationFrame(scrub);
  }

  function showChapter(progress) {
    const current = Math.round(progress);
    chapters.forEach((section, index) => {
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
    staged = chapters.every(section => section.querySelector(".spread").offsetHeight <= window.innerHeight + 2);
    root.classList.toggle("atlas-stage",staged);
    onScroll();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  window.addEventListener("pageshow", measure);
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

  const surface = document.querySelector(".orbit-surface");
  let yaw = 0;
  let pitch = 0;
  let drag = null;
  function orbit(nextYaw, nextPitch) {
    yaw = Math.max(-Math.PI, Math.min(Math.PI, nextYaw));
    pitch = Math.max(-.36, Math.min(.36, nextPitch));
    window.dispatchEvent(new CustomEvent("grove:orbit", { detail: { yaw, pitch } }));
  }
  document.querySelector("#orbit-left").addEventListener("click", () => orbit(yaw - Math.PI / 7, pitch));
  document.querySelector("#orbit-right").addEventListener("click", () => orbit(yaw + Math.PI / 7, pitch));
  document.querySelector(".orbit-controls").addEventListener("keydown", event => {
    if (event.key === "Home") { event.preventDefault(); orbit(0, 0); return; }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    orbit(yaw + (event.key === "ArrowLeft" ? -.18 : .18), pitch);
  });
  surface.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, yaw, pitch, id: event.pointerId };
    surface.setPointerCapture(event.pointerId);
    surface.classList.add("dragging");
  });
  surface.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
    orbit(drag.yaw + dx / Math.max(200, surface.clientWidth) * Math.PI,
      drag.pitch - dy / Math.max(200, surface.clientHeight) * .7);
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    surface.classList.remove("dragging");
  }
  surface.addEventListener("pointerup", release);
  surface.addEventListener("pointercancel", release);
  surface.addEventListener("lostpointercapture", release);
})();
