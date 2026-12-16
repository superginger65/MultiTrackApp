// Extras for the compact player (embed.html). The player itself is the
// folder's app.js; this only adds readouts and loop defaults around it.
(function () {
  const audio = document.getElementById('master-audio');
  const timeline = document.getElementById('timeline');
  const speed = document.getElementById('speed');
  const loopButton = document.getElementById('toggle-loop');
  const loopControls = document.getElementById('loop-controls');
  const loopStart = document.getElementById('loop-start');
  const loopEnd = document.getElementById('loop-end');
  if (!audio) return;

  const $ = (id) => document.getElementById(id);

  function fmt(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  // The sliders' max is the piece's length.
  function length() {
    return Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Number(timeline.max);
  }

  function showTime() {
    $('time-current').textContent = fmt(audio.currentTime);
    $('time-total').textContent = fmt(length());
  }
  audio.addEventListener('timeupdate', showTime);
  audio.addEventListener('loadedmetadata', showTime);
  timeline.addEventListener('input', () => { $('time-current').textContent = fmt(timeline.value); });
  showTime();

  function showSpeed() {
    $('speed-value').textContent = Math.round(Number(speed.value)) + '%';
  }
  speed.addEventListener('input', showSpeed);
  showSpeed();

  function showLoop() {
    $('loop-start-value').textContent = fmt(loopStart.value);
    $('loop-end-value').textContent = fmt(loopEnd.value);
  }
  loopStart.addEventListener('input', showLoop);
  loopEnd.addEventListener('input', showLoop);

  // Runs after app.js's toggleLoop (the button's onclick). When the loop is
  // first turned on with no end set, loop the whole piece rather than
  // jumping straight back to the start.
  loopButton.addEventListener('click', () => {
    const on = !loopControls.hidden;
    loopButton.classList.toggle('active', on);
    loopButton.setAttribute('aria-pressed', String(on));
    if (on && Number(loopEnd.value) <= Number(loopStart.value)) {
      loopEnd.value = loopEnd.max;
    }
    showLoop();
  });
  loopButton.setAttribute('aria-pressed', 'false');
  showLoop();
})();
