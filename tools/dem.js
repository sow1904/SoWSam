// Real heights for the node tools (tools/grid-build.js, tools/mapgen-ink.js
// --real). Kept in resources/dem (not committed):
//   etopo2022_60s.asc  NOAA ETOPO 2022 at 60 arc-seconds (about 1.8 km), the
//                      game's box cut out as ESRI ASCII (the URL is in
//                      tools/terrain3d-data.js). Preferred.
//   ETOPO5.DAT         NOAA ETOPO5 (5 arc-minutes, 4320 x 2160 big-endian
//                      int16 metres from 90°N, 0°E). Coarse, with false
//                      ridges in China (a 600-900 m stripe on the plain
//                      north of 낙양).
// Both public domain. env DEM names another file.
//   const dem = require("./dem.js"); dem.file; dem.fine; const height = dem.load(); height(lat, lon) // metres
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "resources", "dem");
const file = process.env.DEM || [path.join(DIR, "etopo2022_60s.asc"), path.join(DIR, "ETOPO5.DAT")].find((f) => fs.existsSync(f)) || path.join(DIR, "ETOPO5.DAT");
const fine = /\.asc$/i.test(file);

function loadAsc(f) { // ESRI ASCII grid, rows from the north, cell centres
  const text = fs.readFileSync(f, "latin1"), head = {};
  let at = 0;
  for (let k = 0; k < 6; k++) {
    const end = text.indexOf("\n", at);
    const [key, val] = text.slice(at, end).trim().split(/\s+/);
    head[key.toLowerCase()] = +val;
    at = end + 1;
  }
  const W = head.ncols, R = head.nrows, cell = head.cellsize, lonW = head.xllcenter, latN = head.yllcenter + (R - 1) * cell;
  const z = new Float32Array(W * R);
  for (let k = 0, i = at; k < z.length; k++) {
    while (text.charCodeAt(i) <= 32) i++;
    let j = i;
    while (j < text.length && text.charCodeAt(j) > 32) j++;
    z[k] = +text.slice(i, j);
    i = j;
  }
  const raw = (r, c) => z[Math.min(R - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, c))];
  return (la, lo) => { // bilinear, metres
    const y = (latN - la) / cell, x = (lo - lonW) / cell;
    const r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
    return (raw(r, c) * (1 - fx) + raw(r, c + 1) * fx) * (1 - fy) + (raw(r + 1, c) * (1 - fx) + raw(r + 1, c + 1) * fx) * fy;
  };
}
function loadEtopo5(f) {
  const b = fs.readFileSync(f);
  const raw = (r, c) => b.readInt16BE((Math.min(2159, Math.max(0, r)) * 4320 + ((c % 4320) + 4320) % 4320) * 2);
  return (la, lo) => { // bilinear, metres
    const y = (90 - la) * 12, x = (((lo % 360) + 360) % 360) * 12;
    const r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
    return (raw(r, c) * (1 - fx) + raw(r, c + 1) * fx) * (1 - fy) + (raw(r + 1, c) * (1 - fx) + raw(r + 1, c + 1) * fx) * fy;
  };
}
// The height function, or null when the file is missing.
function load() {
  if (!fs.existsSync(file)) return null;
  return fine ? loadAsc(file) : loadEtopo5(file);
}
module.exports = { file, fine, load };
