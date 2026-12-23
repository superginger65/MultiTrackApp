// For duets with two teacher accompaniments: Teacher as written (track 2) and
// Teacher Strum (track 3). In class the teacher plays one or the other, never
// both, so turning one on mutes the other, and the page opens with the strum
// muted. Muting the one that is playing leaves both off, for student alone.
//
// Load right after the folder's app.js, whose toggleTrack this wraps.
(function () {
  const TEACHER = 2;
  const STRUM = 3;
  const partner = { [TEACHER]: STRUM, [STRUM]: TEACHER };
  const appToggleTrack = window.toggleTrack;

  function isMuted(trackId) {
    return document.getElementById(`mute-track${trackId}`).classList.contains('mute');
  }

  window.toggleTrack = function (trackId, shouldPlay) {
    const other = partner[trackId];
    if (other && isMuted(trackId) && !isMuted(other)) {
      // Turn this one on before muting the other, so that app.js never sees
      // every track muted; only the second step loads a recording.
      appToggleTrack(trackId, false);
      appToggleTrack(other, shouldPlay);
    } else {
      appToggleTrack(trackId, shouldPlay);
    }
  };

  window.toggleTrack(STRUM, true);
})();
