// Heights for the 3D terrain test page (tools/terrain3d.html): NOAA ETOPO5
// (public domain; resources/dem/ETOPO5.DAT, not committed) sampled on a
// 512 x 512 grid laid over the fourth painting (assets/map4, 2048 x 2048,
// drawn on plain latitude and longitude: S.geoXY in js/data/map.js), so each
// height sits under its spot of the picture.
// Writes tools/terrain3d/heights.bin: 512 x 512 little-endian int16 metres,
// row by row from the top of the picture.   usage: node tools/terrain3d-data.js
const fs = require("fs");
const path = require("path");

const N = 512, PIC = 2048;
const GEO = { lon0: 96, lon1: 129, lat0: 16, lat1: 43.5 }; // as S.geoXY
const sx = PIC / (GEO.lon1 - GEO.lon0), sy = sx / Math.cos((32 * Math.PI) / 180);
const top = (PIC - (GEO.lat1 - GEO.lat0) * sy) / 2;

const DEM = process.env.DEM || path.join(__dirname, "..", "resources", "dem", "ETOPO5.DAT");
const b = fs.readFileSync(DEM); // 4320 x 2160 big-endian int16 metres from 90°N, 0°E
const raw = (r, c) => b.readInt16BE((Math.min(2159, Math.max(0, r)) * 4320 + ((c % 4320) + 4320) % 4320) * 2);
const height = (la, lo) => {
  const y = (90 - la) * 12, x = (((lo % 360) + 360) % 360) * 12;
  const r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
  return (raw(r, c) * (1 - fx) + raw(r, c + 1) * fx) * (1 - fy) + (raw(r + 1, c) * (1 - fx) + raw(r + 1, c + 1) * fx) * fy;
};

const out = Buffer.alloc(N * N * 2);
let lo = Infinity, hi = -Infinity;
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const px = ((i + 0.5) * PIC) / N, py = ((j + 0.5) * PIC) / N;
    const h = Math.round(height(GEO.lat1 - (py - top) / sy, GEO.lon0 + px / sx));
    out.writeInt16LE(Math.max(-32768, Math.min(32767, h)), (j * N + i) * 2);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
}
const dir = path.join(__dirname, "terrain3d");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "heights.bin"), out);
console.log(`wrote tools/terrain3d/heights.bin (${N}x${N}, ${lo} to ${hi} m)`);
