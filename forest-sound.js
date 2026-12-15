(() => {
  const button = document.getElementById("sound");
  const label = document.getElementById("sound-label");
  if (!button || !label) return;

  // Felix Blume, Dawn in the Amazonian Rainforest (CC0). This excerpt was
  // crossfaded at the seam before encoding. https://freesound.org/s/408048/
  const recording = "assets/amazon-dawn.m4a";
  let track, context, distanceFilter, level, pauseTimer;
  let selected = false;
  let shelter = 0;
  let revision = 0;

  function showSound(on) {
    selected = on;
    button.setAttribute("aria-pressed", String(on));
    label.textContent = on ? "Sound on" : "Sound off";
  }

  function mix() {
    if (!track || !selected) return;
    const gain = .8 - .34 * shelter;
    if (context) {
      const now = context.currentTime;
      // Air and leaves screen out the distant high calls as we reach the soil.
      distanceFilter.frequency.setTargetAtTime(10500 * Math.pow(.18, shelter), now, .36);
      level.gain.setTargetAtTime(gain, now, .28);
    } else {
      track.volume = gain;
    }
  }

  function prepare() {
    track = new Audio();
    track.loop = true;
    track.preload = "none";
    track.src = recording;
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    // Native playback also works when the demo is opened directly from disk.
    if (!AudioEngine || location.protocol === "file:") return;
    try {
      context = new AudioEngine({ latencyHint: "playback" });
      distanceFilter = context.createBiquadFilter();
      distanceFilter.type = "lowpass";
      distanceFilter.Q.value = .5;
      distanceFilter.frequency.value = 10500 * Math.pow(.18, shelter);
      level = context.createGain();
      level.gain.value = 0;
      context.createMediaElementSource(track).connect(distanceFilter).connect(level).connect(context.destination);
    } catch {
      if (context) context.close().catch(() => {});
      context = undefined;
    }
  }

  function stop(immediate = false) {
    ++revision;
    clearTimeout(pauseTimer);
    showSound(false);
    if (!track) return;
    const pause = () => {
      track.pause();
      if (context) context.suspend().catch(() => {});
    };
    if (immediate || !context) {
      if (level && context) level.gain.setValueAtTime(0, context.currentTime);
      pause();
    } else {
      level.gain.setTargetAtTime(0, context.currentTime, .035);
      pauseTimer = window.setTimeout(pause, 175);
    }
  }

  async function toggle() {
    if (selected) return stop();
    if (document.hidden) return;
    const request = ++revision;
    clearTimeout(pauseTimer);
    button.removeAttribute("title");
    showSound(true);
    try {
      if (!track) prepare();
      if (track.error) track.load();
      mix();
      // Start both during the trusted gesture for iOS playback policies.
      await Promise.all([context?.resume(), track.play()]);
    } catch {
      if (request !== revision) return;
      stop(true);
      button.title = "Could not play the field recording. Select to retry.";
      label.textContent = "Retry sound";
    }
  }

  window.addEventListener("grove:frame", ({ detail }) => {
    const p = detail.reduced ? (detail.still ?? Math.round(detail.chapter)) : detail.chapter;
    const t = Math.max(0, Math.min(1, (p - 1.22) / .60, (2.65 - p) / .42));
    const next = Math.round(t * t * (3 - 2 * t) * 40) / 40;
    if (next === shelter) return;
    shelter = next;
    mix();
  });
  button.addEventListener("click", toggle);
  window.addEventListener("grove:guide", ({ detail }) => { if (detail.visible && selected) stop(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(true); });
  window.addEventListener("pagehide", () => stop(true));
})();
