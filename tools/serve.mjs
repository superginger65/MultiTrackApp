// Serves the players on this computer, to try changes before pushing them:
//
//   node tools/serve.mjs [port]
//
// The ASF Portal uses these players instead of the live ones when its
// .env.local has AUDIO_PLAYER_URL=http://localhost:4100/year1
// Answers range requests, which browsers need to jump around in a recording.

import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = normalize(join(dirname(fileURLToPath(import.meta.url)), ".."));
const port = Number(process.argv[2]) || 4100;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mp3": "audio/mpeg" };

createServer((req, res) => {
  try {
    let file = normalize(join(root, decodeURIComponent(new URL(req.url, "http://localhost").pathname)));
    if (file !== root && !file.startsWith(root + sep)) throw new Error("outside the folder");
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    const { size } = statSync(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(range ? 206 : 200, {
      "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": end - start + 1,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
      ...(range && { "Content-Range": `bytes ${start}-${end}/${size}` }),
    });
    createReadStream(file, { start, end }).pipe(res);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "localhost", () => console.log(`Players at http://localhost:${port}/`));
