// Builds embed.html — the compact version of each player, for showing inside
// the ASF Portal's side panel — next to every player's index.html.
//
//   node tools/build-embed.mjs
//
// index.html stays the full-screen version and is never changed. embed.html is
// generated from it, so after adding or editing a player, run this again. It
// keeps every element id and onclick from index.html, so the folder's app.js
// works unchanged; the look comes from /embed.css and /embed.js.

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const YEARS = ["Year1", "Year2"];

function one(html, re, what, dir) {
  const m = html.match(re);
  if (!m) throw new Error(`${dir}: no ${what}`);
  return m;
}

/** The original input tag, without the inline 50% width. */
function inputTag(html, id, dir) {
  const tag = one(html, new RegExp(`<input[^>]*\\bid="${id}"[^>]*>`), `#${id}`, dir)[0];
  return tag.replace(/\s*style="width:\s*50%;?"/, "").replace(/\s*\/>$/, ">");
}

function build(dir) {
  const html = readFileSync(join(dir, "index.html"), "utf8");

  const title = one(html, /<h1>([^<]*)<\/h1>/, "title", dir)[1].trim();
  const audio = one(html, /<audio id="master-audio"[\s\S]*?<\/audio>/, "master audio", dir)[0];

  const tracks = [...html.matchAll(/<label for="track(\d+)">([^<]*)<\/label>\s*<button id="mute-track\1"/g)].map(
    (m) => ({ n: m[1], label: m[2].trim().replace(/:$/, "") }),
  );
  const buttons = (html.match(/id="mute-track\d+"/g) || []).length;
  // Some players (e.g. Brother John) are a single recording with no tracks.
  if (tracks.length !== buttons) {
    throw new Error(`${dir}: found ${tracks.length} track labels for ${buttons} mute buttons`);
  }

  const timeline = inputTag(html, "timeline", dir);
  const loopStart = inputTag(html, "loop-start", dir);
  const loopEnd = inputTag(html, "loop-end", dir);
  const speed = inputTag(html, "speed", dir);

  const trackCards = tracks
    .map(
      ({ n, label }) => `      <div class="track">
        <label for="mute-track${n}">${label}</label>
        <button id="mute-track${n}" onclick="toggleTrack(${n}, true)" title="Mute / unmute ${label}">🔊</button>
      </div>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} – Audio Player</title>
  <!-- Compact version for embedding. Generated from index.html by tools/build-embed.mjs: edit index.html, then rebuild. -->
  <link rel="stylesheet" href="../../embed.css">
</head>
<body class="embed">
  <main class="player">
    <h1>${title}</h1>

    <div class="transport">
      <button class="timeline" id="restart" onclick="restartTracks()" title="Back to the start">⏮︎</button>
      <button class="timeline" id="rewind-30" onclick="moveTracks(-30)" title="Back 30 seconds">⏪30s</button>
      <button class="timeline" id="rewind-10" onclick="moveTracks(-10)" title="Back 10 seconds">⏪10s</button>
      <button class="timeline play" id="master-play-pause" onclick="toggleMasterPlayPause()" title="Play / pause">⏵︎</button>
      <button class="timeline" id="fast-forward-10" onclick="moveTracks(10)" title="Forward 10 seconds">⏩10s</button>
      <button class="timeline" id="fast-forward-30" onclick="moveTracks(30)" title="Forward 30 seconds">⏩30s</button>
    </div>

    <div class="row timeline-row">
      <span class="time" id="time-current">0:00</span>
      ${timeline}
      <span class="time" id="time-total">0:00</span>
    </div>

    <div id="Tracks"></div>
    <div id="master-track">
      ${audio}
    </div>

${tracks.length ? `    <div id="track-container" class="tracks">
${trackCards}
    </div>
` : ""}
    <div class="options">
      <div class="row">
        <button id="toggle-loop" onclick="toggleLoop()" title="Loop a section">🔁 Loop</button>
        <label class="row speed" for="speed">
          <span>Speed</span>
          ${speed}
          <span class="value" id="speed-value">100%</span>
        </label>
      </div>

      <div id="loop-controls" hidden>
        <label class="row" for="loop-start">
          <span class="name">Start</span>
          ${loopStart}
          <span class="time" id="loop-start-value">0:00</span>
        </label>
        <label class="row" for="loop-end">
          <span class="name">End</span>
          ${loopEnd}
          <span class="time" id="loop-end-value">0:00</span>
        </label>
      </div>
    </div>
  </main>

  <script src="app.js"></script>
  <script src="../../embed.js"></script>
</body>
</html>
`;
}

let built = 0;
const skipped = [];
for (const year of YEARS) {
  for (const name of readdirSync(join(root, year), { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const dir = join(root, year, name.name);
    const index = join(dir, "index.html");
    if (!existsSync(index)) continue;
    const html = readFileSync(index, "utf8");
    // The early prototypes (MultiTrackApp*) have per-track volume sliders and
    // aren't one of the book's players; they have no compact version.
    if (!html.includes('id="master-audio"') || html.includes("volume-slider")) {
      skipped.push(`${year}/${name.name}`);
      continue;
    }
    writeFileSync(join(dir, "embed.html"), build(dir));
    built++;
  }
}
console.log(`Built ${built} embed.html files.`);
if (skipped.length) console.log(`Skipped (not a standard player): ${skipped.join(", ")}`);
