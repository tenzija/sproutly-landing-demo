(() => {
  function connectSound() {
    const button = document.getElementById("sound");
    const label = document.getElementById("sound-label");
    if (!button || !label) return;

    const Audio = window.AudioContext || window.webkitAudioContext;
    let context, volume, airFilter, breezeDepth, bird, birdTimer, suspendTimer;
    let playing = false;
    let revision = 0;
    let shelter = 0;

    // The same breeze loses its high frequencies as the camera passes the soil
    // line. Bird calls become distant before we climb back into the crown.
    function voiceLandscape() {
      if (!playing || !airFilter) return;
      airFilter.frequency.setTargetAtTime(960 - 710 * shelter, context.currentTime, .22);
      breezeDepth.gain.setTargetAtTime(350 - 265 * shelter, context.currentTime, .25);
    }
    window.addEventListener("grove:frame", ({detail}) => {
      const p = detail.reduced ? Math.round(detail.chapter) : detail.chapter;
      const near = Math.max(0, Math.min(1, (p - 1.22) / .55, (2.55 - p) / .36));
      const next = Math.round(near * near * (3 - 2 * near) * 40) / 40;
      if (shelter !== next) { shelter = next; voiceLandscape(); }
    });

    function showState() {
      button.setAttribute("aria-pressed", String(playing));
      label.textContent = playing ? "Sound on" : "Sound off";
    }

    function unavailable() {
      playing = false;
      showState();
      button.disabled = true;
      button.title = "Forest sound is unavailable in this browser";
      label.textContent = "Sound unavailable";
    }

    function buildAmbience() {
      context = new Audio();
      volume = context.createGain();
      volume.gain.value = 0;
      volume.connect(context.destination);

      // Smooth random noise, then slowly open and close its filter like a breeze.
      const air = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
      const samples = air.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        previous = previous * 0.86 + (Math.random() - 0.5) * 0.32;
        samples[i] = previous;
      }
      const wind = context.createBufferSource();
      wind.buffer = air;
      wind.loop = true;
      airFilter = context.createBiquadFilter();
      airFilter.type = "lowpass";
      airFilter.frequency.value = 960;
      airFilter.Q.value = 0.4;
      const sway = context.createOscillator();
      sway.frequency.value = 0.073;
      breezeDepth = context.createGain();
      breezeDepth.gain.value = 350;
      sway.connect(breezeDepth).connect(airFilter.frequency);
      wind.connect(airFilter).connect(volume);
      wind.start();
      sway.start();
    }

    function scheduleBird() {
      birdTimer = window.setTimeout(() => {
        if (!playing || document.hidden) return;
        const voice = context.createOscillator();
        const envelope = context.createGain();
        const start = context.currentTime + 0.03;
        const pitch = 1500 + Math.random() * 700;
        // A short, double rising call with a little variation between birds.
        envelope.gain.value = 0;
        for (const offset of [0, 0.23]) {
          const time = start + offset;
          voice.frequency.setValueAtTime(pitch * (1 + offset), time);
          voice.frequency.exponentialRampToValueAtTime(pitch * 1.55, time + 0.08);
          voice.frequency.exponentialRampToValueAtTime(pitch * 1.2, time + 0.15);
          envelope.gain.setValueAtTime(0, time);
          envelope.gain.linearRampToValueAtTime(0.038 * (1 - .92 * shelter), time + 0.026);
          envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
        }
        voice.connect(envelope).connect(volume);
        bird = voice;
        voice.onended = () => {
          voice.disconnect();
          envelope.disconnect();
          if (bird === voice) bird = undefined;
        };
        voice.start(start);
        voice.stop(start + 0.42);
        scheduleBird();
      }, 3800 + Math.random() * 8500);
    }

    function stop(immediate = false) {
      revision++;
      playing = false;
      showState();
      clearTimeout(birdTimer);
      clearTimeout(suspendTimer);
      if (!context || context.state === "closed") return;
      const now = context.currentTime;
      volume.gain.cancelScheduledValues(now);
      if (immediate) volume.gain.setValueAtTime(0, now);
      else volume.gain.setTargetAtTime(0, now, 0.045);
      if (bird) bird.stop(now + (immediate ? 0 : 0.2));
      const suspend = () => { context.suspend().catch(() => {}); };
      if (immediate) suspend();
      else suspendTimer = window.setTimeout(suspend, 260);
    }

    async function toggle() {
      if (playing) return stop();
      if (document.hidden) return;
      const request = ++revision;
      clearTimeout(suspendTimer);
      playing = true;
      showState();
      try {
        if (!context) buildAmbience();
        await context.resume();
        if (request !== revision) return;
        voiceLandscape();
        volume.gain.cancelScheduledValues(context.currentTime);
        volume.gain.setTargetAtTime(0.24, context.currentTime, 0.35);
        scheduleBird();
      } catch {
        if (request !== revision) return;
        if (volume) stop(true);
        unavailable();
      }
    }

    if (!Audio) return unavailable();
    button.addEventListener("click", toggle);
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(true); });
    window.addEventListener("pagehide", () => stop(true));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", connectSound, { once: true });
  else connectSound();
})();
