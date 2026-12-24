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

// Link to the ASF Portal, which shows the piece's score beside this player and
// highlights each note as it sounds. This page tells the page it is embedded in
// where the recording is, and does what that page asks (play, pause, go to a
// time, loop a section). Opened on its own it does nothing. The portal's side is
// src/app/book/[slug]/player-link.ts; keep the two in step.
(function () {
  const audio = document.getElementById('master-audio');
  if (!audio || window.parent === window) return;

  const loopControls = document.getElementById('loop-controls');
  const loopStart = document.getElementById('loop-start');
  const loopEnd = document.getElementById('loop-end');
  const loopButton = document.getElementById('toggle-loop');

  // The section being looped, in seconds, so the score can go back in time for it.
  function loop() {
    if (!loopControls || loopControls.hidden) return null;
    return { start: Number(loopStart.value), end: Number(loopEnd.value) };
  }

  function report() {
    window.parent.postMessage({
      asfPlayer: {
        time: audio.currentTime,
        rate: audio.playbackRate,
        loop: loop(),
        // Whether it can be asked to loop a section.
        canLoop: !!(loopControls && loopStart && loopEnd && loopButton),
        // Not while it is waiting for data or jumping, when the time stands still.
        playing: !audio.paused && !audio.seeking && audio.readyState > 2,
        paused: audio.paused,
      },
    }, '*'); // Any page may embed the player, and this is nothing private.
  }
  ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'timeupdate', 'ratechange', 'loadedmetadata', 'ended']
    .forEach((type) => audio.addEventListener(type, report));
  // After the handlers above have set the loop.
  loopButton?.addEventListener('click', report);
  loopStart?.addEventListener('input', report);
  loopEnd?.addEventListener('input', report);

  // Loops a section ({ start, end } in seconds), or stops looping (null).
  function setLoop(section) {
    if (!loopControls || !loopStart || !loopEnd || !loopButton) return;
    if (!section) {
      if (!loopControls.hidden) loopButton.click();
      return;
    }
    const start = Math.max(0, Number(section.start));
    let end = Number(section.end);
    // Go back just before the recording is over, or the player would stop there.
    if (audio.duration > 0) end = Math.min(end, audio.duration - 0.05);
    if (!(end > start)) return;
    for (const slider of [loopStart, loopEnd]) {
      slider.step = 'any'; // Whole seconds are too coarse for single notes.
      if (audio.duration > Number(slider.max)) slider.max = audio.duration;
    }
    loopStart.value = start;
    loopEnd.value = end;
    if (loopControls.hidden) loopButton.click();
    else for (const slider of [loopStart, loopEnd]) slider.dispatchEvent(new Event('input'));
  }

  // app.js only looks for the end of the loop on timeupdate, about four times a
  // second, which lets the next notes be heard. So go back at the moment itself,
  // or rather a little sooner: the sound takes a moment to start again, and each
  // time round would come in late. How long it takes is measured each time.
  let loopTimer = 0;
  let restart = 0.06; // seconds
  let wentBack = null;
  function goBack(start) {
    wentBack = { at: performance.now(), start };
    audio.currentTime = start;
  }
  audio.addEventListener('timeupdate', () => {
    if (!wentBack || audio.seeking || audio.paused || audio.currentTime <= wentBack.start) return;
    const played = (audio.currentTime - wentBack.start) / audio.playbackRate;
    const took = (performance.now() - wentBack.at) / 1000 - played;
    wentBack = null;
    // A longer wait was for something else, such as loading.
    if (took >= 0 && took < 0.3) restart = Math.min(0.15, (restart + took) / 2);
  });
  audio.addEventListener('pause', () => { wentBack = null; });
  function timeLoop() {
    clearTimeout(loopTimer);
    const section = loop();
    if (!section || section.end <= section.start || audio.paused || audio.seeking) return;
    // Not so much sooner that a very short loop is lost.
    const sooner = Math.min(restart, (section.end - section.start) / audio.playbackRate / 4);
    const left = (section.end - audio.currentTime) / audio.playbackRate - sooner;
    if (left > 1) return; // There will be another timeupdate before then.
    if (left <= 0.005) goBack(section.start);
    else loopTimer = setTimeout(timeLoop, left * 1000);
  }
  ['timeupdate', 'playing', 'seeked', 'ratechange', 'pause'].forEach((type) => audio.addEventListener(type, timeLoop));
  loopStart?.addEventListener('input', timeLoop);
  loopEnd?.addEventListener('input', timeLoop);

  // While a score is showing, the space bar plays and pauses, also when the
  // last click was in here (when key presses come to this page, not the portal).
  let spaceBar = false;
  function onSpace(e) {
    if (!spaceBar || e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); // or it would also press the button clicked last
    if (e.type === 'keydown' && !e.repeat) toggleMasterPlayPause();
  }
  window.addEventListener('keydown', onSpace, true);
  window.addEventListener('keyup', onSpace, true);

  window.addEventListener('message', (e) => {
    const ask = e.source === window.parent && e.data && e.data.asfPlayerAsk;
    if (!ask) return;
    if (typeof ask.spaceBar === 'boolean') spaceBar = ask.spaceBar;
    if (ask.loop !== undefined) setLoop(ask.loop);
    if (Number.isFinite(ask.time)) audio.currentTime = Math.max(0, ask.time);
    // app.js's own button, so that its icon stays right.
    if (typeof ask.play === 'boolean' && ask.play === audio.paused) toggleMasterPlayPause();
    report();
  });
  report();
})();
