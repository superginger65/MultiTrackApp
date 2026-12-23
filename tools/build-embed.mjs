// Builds the compact versions of each player, for embedding in the ASF Portal,
// next to every player's index.html:
//
//   embed.html      tall and narrow, for the side panel beside the book
//   embed-bar.html  wide and short, for a bar along the bottom of the book
//
//   node tools/build-embed.mjs
//
// index.html stays the full-screen version and is never changed. The compact
// versions are generated from it, so after adding or editing a player, run
// this again. They keep every element id and onclick from index.html, so the
// folder's app.js works unchanged; the look comes from /embed.css or
// /embed-bar.css, and /embed.js adds the readouts.

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const YEARS = ["Year1", "Year2"];

// Included by duets where Teacher and Teacher Strum are either/or.
const teacherToggle = `<script src="../../teacher-toggle.js"></script>`;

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

/** What a player's index.html holds: its title, recording, tracks and sliders. */
function parse(dir) {
  const html = readFileSync(join(dir, "index.html"), "utf8");

  const tracks = [...html.matchAll(/<label for="track(\d+)">([^<]*)<\/label>\s*<button id="mute-track\1"/g)].map(
    (m) => ({ n: m[1], label: m[2].trim().replace(/:$/, "") }),
  );
  const buttons = (html.match(/id="mute-track\d+"/g) || []).length;
  // Some players (e.g. Brother John) are a single recording with no tracks.
  if (tracks.length !== buttons) {
    throw new Error(`${dir}: found ${tracks.length} track labels for ${buttons} mute buttons`);
  }

  return {
    title: one(html, /<h1>([^<]*)<\/h1>/, "title", dir)[1].trim(),
    audio: one(html, /<audio id="master-audio"[\s\S]*?<\/audio>/, "master audio", dir)[0],
    tracks,
    timeline: inputTag(html, "timeline", dir),
    loopStart: inputTag(html, "loop-start", dir),
    loopEnd: inputTag(html, "loop-end", dir),
    speed: inputTag(html, "speed", dir),
    teacherToggle: html.includes(teacherToggle),
  };
}

// ---- Pieces both layouts share ---------------------------------------------

function head(p, css) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${p.title} – Audio Player</title>
  <!-- Compact version for embedding. Generated from index.html by tools/build-embed.mjs: edit index.html, then rebuild. -->
  <link rel="stylesheet" href="../../${css}">
</head>`;
}

const transport = `<div class="transport">
      <button class="timeline" id="restart" onclick="restartTracks()" title="Back to the start">⏮︎</button>
      <button class="timeline play" id="master-play-pause" onclick="toggleMasterPlayPause()" title="Play / pause">⏵︎</button>
    </div>`;

const timelineRow = (p) => `<div class="row timeline-row">
      <span class="time" id="time-current">0:00</span>
      ${p.timeline}
      <span class="time" id="time-total">0:00</span>
    </div>`;

const audio = (p) => `<div id="Tracks"></div>
    <div id="master-track">
      ${p.audio}
    </div>`;

function tracks(p) {
  if (!p.tracks.length) return "";
  const cards = p.tracks
    .map(
      ({ n, label }) => `      <div class="track">
        <label for="mute-track${n}">${label}</label>
        <button id="mute-track${n}" onclick="toggleTrack(${n}, true)" title="Mute / unmute ${label}">🔊</button>
      </div>`,
    )
    .join("\n");
  return `<div id="track-container" class="tracks">
${cards}
    </div>`;
}

const speed = (p) => `<label class="row speed" for="speed">
        <span class="name">Speed</span>
        ${p.speed}
        <span class="value" id="speed-value">100%</span>
      </label>`;

const loopButton = `<button id="toggle-loop" onclick="toggleLoop()" title="Loop a section">🔁 Loop</button>`;

const loopControls = (p) => `<div id="loop-controls" hidden>
        <label class="row" for="loop-start">
          <span class="name">Start</span>
          ${p.loopStart}
          <span class="time" id="loop-start-value">0:00</span>
        </label>
        <label class="row" for="loop-end">
          <span class="name">End</span>
          ${p.loopEnd}
          <span class="time" id="loop-end-value">0:00</span>
        </label>
      </div>`;

const scripts = (p) => `<script src="app.js"></script>${p.teacherToggle ? `
  ${teacherToggle}` : ""}
  <script src="../../embed.js"></script>`;

// ---- Layouts ------------------------------------------------------------------

/** Tall and narrow: the side panel. */
function panelPage(p) {
  return `${head(p, "embed.css")}
<body class="embed">
  <main class="player">
    ${transport}

    ${timelineRow(p)}

    ${audio(p)}

    ${tracks(p)}

    <div class="options">
      ${speed(p)}

      ${loopButton}

      ${loopControls(p)}
    </div>
  </main>

  ${scripts(p)}
</body>
</html>
`;
}

/** Wide and short: a bar along the bottom of the book. */
function barPage(p) {
  return `${head(p, "embed-bar.css")}
<body class="embed-bar">
  <main class="bar">
    ${transport}

    ${timelineRow(p)}

    ${audio(p)}

    ${tracks(p)}

    <div class="options">
      ${speed(p)}
      ${loopButton}
    </div>

    ${loopControls(p)}
  </main>

  ${scripts(p)}
</body>
</html>
`;
}

// ---- Build ------------------------------------------------------------------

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
    const p = parse(dir);
    writeFileSync(join(dir, "embed.html"), panelPage(p));
    writeFileSync(join(dir, "embed-bar.html"), barPage(p));
    built++;
  }
}
console.log(`Built embed.html and embed-bar.html for ${built} players.`);
if (skipped.length) console.log(`Skipped (not a standard player): ${skipped.join(", ")}`);
