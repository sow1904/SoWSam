// Heights for the 3D map (js/ui/map3d.js; also tools/terrain3d.html), laid over the
// fourth painting (assets/map4, 2048 x 2048, drawn on plain latitude and
// longitude: S.geoXY in js/data/map.js), so each height sits under its spot of
// the picture.
//
// Source: NOAA NCEI ETOPO 2022, 60 arc-second (about 1.8 km), public domain,
// the game's box cut out as ESRI ASCII through ERDDAP (not committed):
//   https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.esriAscii?z[(15.9):1:(43.6)][(95.9):1:(129.1)]
//   -> resources/dem/etopo2022_60s.asc
// Each output cell is the mean of the source cells inside it.
//
// Writes assets/terrain/heights.bin: N x N little-endian int16 metres, row
// by row from the top of the picture (the page takes N from the file size).
//   usage: node tools/terrain3d-data.js [N=1024]
const fs = require("fs");
const path = require("path");

const N = +(process.argv[2] || 1024), PIC = 2048;
const GEO = { lon0: 96, lon1: 129, lat0: 16, lat1: 43.5 }; // as S.geoXY
const sx = PIC / (GEO.lon1 - GEO.lon0), sy = sx / Math.cos((32 * Math.PI) / 180);
const top = (PIC - (GEO.lat1 - GEO.lat0) * sy) / 2;

// ---- read the ESRI ASCII grid: rows from the north, cell centres ----
const DEM = process.env.DEM || path.join(__dirname, "..", "resources", "dem", "etopo2022_60s.asc");
const text = fs.readFileSync(DEM, "latin1");
const head = {};
let at = 0;
for (let k = 0; k < 6; k++) {
  const end = text.indexOf("\n", at);
  const [key, val] = text.slice(at, end).trim().split(/\s+/);
  head[key.toLowerCase()] = +val;
  at = end + 1;
}
const W = head.ncols, R = head.nrows, cell = head.cellsize;
const lonW = head.xllcenter, latN = head.yllcenter + (R - 1) * cell; // centre of the first value
const z = new Float32Array(W * R);
{
  let k = 0, i = at;
  while (k < z.length) {
    while (text.charCodeAt(i) <= 32) i++;
    let j = i;
    while (j < text.length && text.charCodeAt(j) > 32) j++;
    z[k++] = +text.slice(i, j);
    i = j;
  }
}

// ---- the mean of the source cells inside each output cell ----
const lonOf = (px) => GEO.lon0 + px / sx, latOf = (py) => GEO.lat1 - (py - top) / sy;
const out = Buffer.alloc(N * N * 2);
let lo = Infinity, hi = -Infinity;
for (let j = 0; j < N; j++) {
  const la0 = latOf((j * PIC) / N), la1 = latOf(((j + 1) * PIC) / N); // la0 > la1
  let r0 = Math.round((latN - la0) / cell), r1 = Math.round((latN - la1) / cell);
  r0 = Math.max(0, Math.min(R - 1, r0)); r1 = Math.max(r0, Math.min(R - 1, r1));
  for (let i = 0; i < N; i++) {
    let c0 = Math.round((lonOf((i * PIC) / N) - lonW) / cell), c1 = Math.round((lonOf(((i + 1) * PIC) / N) - lonW) / cell);
    c0 = Math.max(0, Math.min(W - 1, c0)); c1 = Math.max(c0, Math.min(W - 1, c1));
    let sum = 0, n = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const v = z[r * W + c]; if (v > -99999) { sum += v; n++; } }
    const h = n ? Math.round(sum / n) : 0;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, h)), (j * N + i) * 2);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
}
const dir = path.join(__dirname, "..", "assets", "terrain");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "heights.bin"), out);
console.log(`wrote assets/terrain/heights.bin (${N}x${N}, ${lo} to ${hi} m) from ${path.basename(DEM)} (${W}x${R})`);
