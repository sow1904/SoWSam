// The hidden terrain grid (C안): 10 km cells on true latitude and longitude,
// each with how dear it is to march through, and which rivers cut it. Roads
// between places are then found on it: two places are joined when the
// cheapest way between them does not pass close by a third place.
// Called from tools/mapgen.js --geo --grid <out.png> with the terrain it
// drew. Writes js/data/grid.js (the grid), the picture <out.png> (generated
// roads over the cost map) and prints how they differ from the hand roads.
const fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");

const CELL_KM = 10;
// Rise over the ground within 30 km at which a cell costs five plain cells
// (tunable: env RISE). 태항 and 진령 stand about 600-900 m over their valleys.
const RISE_M = +(process.env.RISE || 900);
// Stretch the relief (env HEIGHT_X, 1 = as measured). ETOPO5's 9 km cells
// smooth ridges down and valleys up, so mountains came out too gentle: the
// user chose x2 for it (2026-12-02). With ETOPO 2022 the user chose x1.5
// (2026-12-04), which keeps the mean cost of a land cell as it was.
// (Set below, once the height file is known.)
let HEIGHT_X;
// Fords: where an army may cross the 황하 without boats of its own (a
// crossing the grid lets through). Places are approximate (확인 필요); they
// are snapped to the nearest 황하 cell.
const FORDS = [
  ["금성진", 36.06, 103.8],
  ["군자진", 39.9, 111.2],
  ["용문", 35.65, 110.45],
  ["포판진", 34.85, 110.33],
  ["풍릉도", 34.62, 110.32],
  ["모진", 34.79, 111.2],
  ["맹진", 34.89, 112.7],
  ["연진", 35.2, 114.2],
  ["백마진", 35.55, 114.8],
  ["창정진", 36.1, 115.45],
  ["평원진", 36.9, 116.5],
];

// Cell flags.
const F = { LAND: 1, YELLOW: 2, YANGZI: 4, MINOR: 8, FORD: 16, LAKE: 32 };
const YANGZI_GORGE_LON = 111.3; // above 이릉 the 장강 is crossed like a lesser river
// Real heights: NOAA ETOPO5 (public domain, 5 arc-minutes, 4320x2160 big-endian
// int16 metres from 90°N, 0°E). Kept in resources/ (not committed). Only the
// heights come from it: coast, lakes and rivers stay our own drawn Han-era ones.
// Or (preferred, when on disk) NOAA ETOPO 2022 at 60 arc-seconds (about
// 1.8 km), the game's box cut out as ESRI ASCII (the URL is in
// tools/terrain3d-data.js): ETOPO5 has false ridges in China, such as a
// 600-900 m stripe on the plain north of 낙양.
const DEM_DIR = path.join(__dirname, "..", "resources", "dem");
const DEM_FILE = process.env.DEM || [path.join(DEM_DIR, "etopo2022_60s.asc"), path.join(DEM_DIR, "ETOPO5.DAT")].find((f) => fs.existsSync(f)) || path.join(DEM_DIR, "ETOPO5.DAT");
function loadAsc(file) { // ESRI ASCII grid, rows from the north, cell centres
  const text = fs.readFileSync(file, "latin1"), head = {};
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
const FINE_DEM = /\.asc$/i.test(DEM_FILE);
HEIGHT_X = +(process.env.HEIGHT_X || (FINE_DEM ? 1.5 : 2));
function loadDem() {
  if (!fs.existsSync(DEM_FILE)) return null;
  if (/\.asc$/i.test(DEM_FILE)) return loadAsc(DEM_FILE);
  const b = fs.readFileSync(DEM_FILE);
  const raw = (r, c) => b.readInt16BE((Math.min(2159, Math.max(0, r)) * 4320 + ((c % 4320) + 4320) % 4320) * 2);
  return (la, lo) => { // bilinear, metres
    const y = (90 - la) * 12, x = (((lo % 360) + 360) % 360) * 12;
    const r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
    return (raw(r, c) * (1 - fx) + raw(r, c + 1) * fx) * (1 - fy) + (raw(r + 1, c) * (1 - fx) + raw(r + 1, c + 1) * fx) * fy;
  };
}

module.exports = function build({ W, H, K, P, GEO_BOX, land, h, dry, riversLL, LAKES, S, M, out }) {
  const t0 = Date.now();
  if (!S.FORT_SITES) require("vm").runInThisContext(fs.readFileSync(path.join(__dirname, "..", "js", "forts.js"), "utf8"), { filename: "forts.js" });
  // Pixel size in km: the geo picture keeps one scale both ways at 32°N.
  const pxPerDegLon = W / (GEO_BOX.lon1 - GEO_BOX.lon0);
  const kmPerPx = (111.32 * Math.cos((32 * Math.PI) / 180)) / pxPerDegLon;
  const cellPx = CELL_KM / kmPerPx;
  const cols = Math.floor(W / cellPx), rows = Math.floor(H / cellPx);
  const N = cols * rows;
  const [, yTop] = P(GEO_BOX.lat1, GEO_BOX.lon0);
  const pxPerDegLat = pxPerDegLon / Math.cos((32 * Math.PI) / 180);
  const cellLL = (c, r) => [GEO_BOX.lat1 - ((r + 0.5) * cellPx - yTop) / pxPerDegLat, GEO_BOX.lon0 + ((c + 0.5) * cellPx) / pxPerDegLon];
  const llCell = (la, lo) => { const [x, y] = P(la, lo); return [Math.floor(x / cellPx), Math.floor(y / cellPx)]; };
  const idx = (c, r) => r * cols + c;

  // ---- terrain per cell, from the drawn picture ----
  const flags = new Uint8Array(N), hm = new Float32Array(N), dm = new Float32Array(N);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let n = 0, l = 0, hs = 0, ds = 0;
    for (let y = Math.floor(r * cellPx); y < Math.min(H, Math.floor((r + 1) * cellPx)); y++)
      for (let x = Math.floor(c * cellPx); x < Math.min(W, Math.floor((c + 1) * cellPx)); x++) {
        const i = y * W + x; n++;
        if (land[i]) { l++; hs += h[i]; ds += dry[i]; }
      }
    const i = idx(c, r);
    if (l * 2 >= n) flags[i] |= F.LAND;
    hm[i] = l ? hs / l : 0; dm[i] = l ? ds / l : 0;
  }
  // Real heights, when the file is there. Two measures, since ETOPO5 is smooth
  // (about 9 km, and contoured in feet in this part of Asia):
  //   rise: how far the cell stands above the lowest ground within 30 km.
  //     Mountains stand high over their valleys; a high plain (관중, 하서) not.
  //   slope: the height step to its neighbours over the next 10 km.
  const dem = loadDem(), elev = new Float32Array(N), relief = new Float32Array(N), rise = new Float32Array(N);
  if (dem) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [la, lo] = cellLL(c, r);
      // samples across the cell, so a ridge between samples is not missed:
      // 3 x 3 for ETOPO5 (9 km cells), 5 x 5 for the finer ETOPO 2022
      const k = FINE_DEM ? 2 : 1, step = FINE_DEM ? 0.018 : 0.03;
      let s = 0;
      for (let a = -k; a <= k; a++) for (let o = -k; o <= k; o++) s += dem(la + a * step, lo + o * step);
      elev[idx(c, r)] = s / ((2 * k + 1) * (2 * k + 1));
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = idx(c, r);
      let s = 0, n = 0, top = 0;
      for (let a = -1; a <= 1; a++) for (let o = -1; o <= 1; o++) {
        if ((!a && !o) || r + a < 0 || c + o < 0 || r + a >= rows || c + o >= cols) continue;
        const d = Math.abs(elev[idx(c + o, r + a)] - elev[i]) / (a && o ? Math.SQRT2 : 1);
        s += d; n++; if (d > top) top = d;
      }
      relief[i] = n ? (s / n + top) / 2 : 0;
      let low = elev[i];
      for (let a = -3; a <= 3; a++) for (let o = -3; o <= 3; o++)
        if (a * a + o * o <= 10 && r + a >= 0 && c + o >= 0 && r + a < rows && c + o < cols) low = Math.min(low, elev[idx(c + o, r + a)]);
      rise[i] = elev[i] - low;
    }
    console.log("heights from", path.relative(process.cwd(), DEM_FILE));
  } else console.log("no", DEM_FILE, "- using the drawn heights");
  for (const [la, lo, rad] of LAKES) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [a, b] = cellLL(c, r);
      if (Math.hypot(a - la, (b - lo) * Math.cos((la * Math.PI) / 180)) < rad) { flags[idx(c, r)] |= F.LAKE; flags[idx(c, r)] &= ~F.LAND; }
    }
  }
  // Rivers as 4-connected lines of cells, so no diagonal step slips across.
  function supercover(la1, lo1, la2, lo2, fn) {
    const [x1, y1] = P(la1, lo1).map((v) => v / cellPx), [x2, y2] = P(la2, lo2).map((v) => v / cellPx);
    let c = Math.floor(x1), r = Math.floor(y1);
    const c2 = Math.floor(x2), r2 = Math.floor(y2);
    const dx = x2 - x1, dy = y2 - y1, sx = Math.sign(dx), sy = Math.sign(dy);
    const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity;
    let tx = dx ? (sx > 0 ? c + 1 - x1 : x1 - c) * tdx : Infinity, ty = dy ? (sy > 0 ? r + 1 - y1 : y1 - r) * tdy : Infinity;
    fn(c, r);
    for (let guard = 0; (c !== c2 || r !== r2) && guard < 10000; guard++) {
      if (tx < ty) { c += sx; tx += tdx; } else { r += sy; ty += tdy; }
      fn(c, r);
    }
  }
  riversLL.forEach(([, pts0], k) => {
    // The two great rivers run on to the sea: a drawn line that stops a few
    // cells short of the coast would let armies walk round its mouth.
    let pts = pts0;
    if (k === 0 || k === 3) {
      const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dla = (b[0] - a[0]) / len, dlo = (b[1] - a[1]) / len;
      for (let t = 0.05; t < 3; t += 0.05) {
        const [c, r] = llCell(b[0] + dla * t, b[1] + dlo * t);
        if (c < 0 || r < 0 || c >= cols || r >= rows || !(flags[idx(c, r)] & F.LAND)) { pts = pts.concat([[b[0] + dla * t, b[1] + dlo * t]]); break; }
      }
    }
    for (let j = 1; j < pts.length; j++) {
      supercover(pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1], (c, r) => {
        if (c < 0 || r < 0 || c >= cols || r >= rows) return;
        const i = idx(c, r);
        if (!(flags[i] & F.LAND)) return;
        const lon = cellLL(c, r)[1];
        flags[i] |= k === 0 ? F.YELLOW : k === 3 && lon > YANGZI_GORGE_LON ? F.YANGZI : F.MINOR;
      });
    }
  });
  const fords = FORDS.map(([name, la, lo]) => {
    const [c0, r0] = llCell(la, lo);
    let best = null;
    for (let r = r0 - 3; r <= r0 + 3; r++) for (let c = c0 - 3; c <= c0 + 3; c++) {
      if (c < 0 || r < 0 || c >= cols || r >= rows || !(flags[idx(c, r)] & F.YELLOW)) continue;
      const d = Math.hypot(c - c0, r - r0);
      if (!best || d < best.d) best = { c, r, d };
    }
    if (!best) { console.warn("ford off the river:", name); return null; }
    // The river line may be two cells thick here: open its cells next to the ford too.
    for (let r = best.r - 1; r <= best.r + 1; r++) for (let c = best.c - 1; c <= best.c + 1; c++)
      if (c >= 0 && r >= 0 && c < cols && r < rows && flags[idx(c, r)] & F.YELLOW) flags[idx(c, r)] |= F.FORD;
    return [name, best.c, best.r];
  }).filter(Boolean);

  // ---- cost per cell: tenths of a plain day's 10 km (255 = no way) ----
  const cost = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const f = flags[i];
    if (!(f & F.LAND)) { cost[i] = 255; continue; }
    if ((f & F.YELLOW) && !(f & F.FORD)) { cost[i] = 255; continue; }
    if (f & F.YANGZI) { cost[i] = 255; continue; } // by ship only (ports)
    let v = dem
      ? 1 + 4 * Math.pow((rise[i] * HEIGHT_X) / RISE_M, 1.5) + Math.pow((relief[i] * HEIGHT_X) / 400, 2) + Math.max(0, (elev[i] - 3000) / 500)
      : 1 + 8 * Math.pow(Math.max(0, hm[i] - 0.1), 1.5);
    v *= 1 + 0.4 * dm[i];
    cost[i] = Math.min(254, Math.round(v * 10));
  }

  // ---- roads, with the hand fixes (shared with the grid editor and the game) ----
  for (const f of ["gridroads.js", "data/grid-fix.js"]) {
    const p = path.join(__dirname, "..", "js", f);
    if (fs.existsSync(p)) require("vm").runInThisContext(fs.readFileSync(p, "utf8"), { filename: f });
  }
  const fix = S.GRID_FIX || {};
  const box = { lat1: GEO_BOX.lat1, lon0: GEO_BOX.lon0, pxPerDegLon, pxPerDegLat, yTop, cellPx };
  const g = S.gridOpen({ km: CELL_KM, cols, rows, box, costArr: cost, flagsArr: flags }, fix);
  const nodes = S.gridPlaces(M, S.FORT_SITES.main, fix);
  const { placed, edges, cut } = S.gridRoads(g, nodes, fix, {
    shadow: +(process.env.SHADOW || 1), budget: +(process.env.BUDGET || 120), alpha: +(process.env.ALPHA || 1.2), why: process.env.WHY,
  });
  const key = S.gridKey;
  console.log(`fixes: ${(fix.cells || []).length} cells, ${(fix.places || []).length} new places, ${(fix.add || []).length} roads added, ${(fix.block || []).length} blocked (${cut.length} of them were found)`);

  // ---- compare with the hand roads ----
  const hand = S.gridHandRoads(M, S.FORT_SITES.main);
  const nameOf = Object.fromEntries(nodes.map((n) => [n.id, n.name]));
  const label = (k) => k.split("|").map((x) => nameOf[x] || x).join("–");
  const both = [], onlyGrid = [], onlyHand = [];
  for (const [k, e] of edges) (hand.has(k) ? both : onlyGrid).push([k, e]);
  for (const k of hand) if (!edges.has(k)) onlyHand.push(k);
  const rough = (e) => (e.cost * CELL_KM / Math.max(1, e.km)).toFixed(2);
  console.log(`grid ${cols}x${rows} (${CELL_KM} km), ${placed.length} places, ${edges.size} roads found, ${hand.size} hand roads`);
  console.log(`  both ${both.length}, only found ${onlyGrid.length}, only hand ${onlyHand.length}`);
  console.log("\n== found, not in the hand roads (km, roughness)");
  for (const [k, e] of onlyGrid.sort((x, y) => x[1].km - y[1].km)) console.log(`  ${label(k)}  ${e.km}km ×${rough(e)}`);
  console.log("\n== hand roads not found");
  for (const k of onlyHand) console.log(`  ${label(k)}`);
  console.log("\n== both (km found / roughness)");
  console.log("  " + both.map(([k, e]) => `${label(k)} ${e.km}km×${rough(e)}`).join(", "));

  // ---- the grid for the game ----
  const b64 = (u8) => Buffer.from(u8).toString("base64");
  const file = process.env.GRID_OUT || path.join(__dirname, "..", "js", "data", "grid.js");
  fs.writeFileSync(file, [
    "// The hidden terrain grid (C안), made by tools/mapgen.js --geo --grid. Do not edit by hand.",
    "// 10 km cells on true latitude and longitude. cost: tenths of a plain cell's march (255 = no",
    "// way by land); flags: 1 land, 2 황하, 4 장강 below 이릉, 8 lesser river, 16 ford, 32 lake.",
    "(function () {",
    "  const S = (globalThis.SAM = globalThis.SAM || {});",
    `  S.GRID = { km: ${CELL_KM}, cols: ${cols}, rows: ${rows}, box: ${JSON.stringify(box)},`,
    `    fords: ${JSON.stringify(fords)},`,
    `    cost: "${b64(cost)}",`,
    `    flags: "${b64(flags)}" };`,
    "})();",
    "",
  ].join("\r\n"));
  console.log("\nwrote", path.relative(process.cwd(), file), (fs.statSync(file).size / 1024).toFixed(0) + " KB");

  // ---- the picture ----
  const Z = 4, PW = cols * Z, PH = rows * Z, img = Buffer.alloc(PW * PH * 3);
  const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= PW || y >= PH) return; const o = (y * PW + x) * 3; img[o] = rgb[0]; img[o + 1] = rgb[1]; img[o + 2] = rgb[2]; };
  const fillCell = (i, rgb, inset = 0) => { const c = i % cols, r = (i / cols) | 0; for (let y = inset; y < Z - inset; y++) for (let x = inset; x < Z - inset; x++) put(c * Z + x, r * Z + y, rgb); };
  for (let i = 0; i < N; i++) {
    const f = flags[i];
    let rgb;
    if (f & F.LAKE || !(f & F.LAND)) rgb = [168, 190, 205];
    else if (f & F.FORD) rgb = [250, 210, 40];
    else if (f & F.YELLOW) rgb = [150, 120, 70];
    else if (f & F.YANGZI) rgb = [70, 110, 160];
    else {
      const t = Math.min(1, (g.cost[i] - 10) / 50); // plain light, mountains dark
      rgb = [Math.round(236 - 150 * t), Math.round(230 - 150 * t), Math.round(214 - 140 * t)];
      if (f & F.MINOR) rgb = [rgb[0] - 40, rgb[1] - 20, rgb[2] + 10];
    }
    fillCell(i, rgb);
  }
  // hand roads only: straight thin blue
  const line = (x1, y1, x2, y2, rgb) => { const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1)); for (let s = 0; s <= n; s++) { if ((s >> 2) & 1) continue; put(Math.round(x1 + ((x2 - x1) * s) / n), Math.round(y1 + ((y2 - y1) * s) / n), rgb); } };
  const at = Object.fromEntries(placed.map((n) => [n.id, n]));
  for (const k of onlyHand) {
    const [a, b] = k.split("|").map((x) => at[x]);
    if (a && b) line(a.c * Z + Z / 2, a.r * Z + Z / 2, b.c * Z + Z / 2, b.r * Z + Z / 2, [40, 80, 220]);
  }
  for (const [k, e] of edges) {
    const rgb = hand.has(k) ? [40, 40, 40] : [210, 40, 40];
    for (const i of e.cells) fillCell(i, rgb, 1);
  }
  for (const n of placed) for (let y = -1; y <= Z; y++) for (let x = -1; x <= Z; x++) {
    const edge = y === -1 || x === -1 || y === Z || x === Z;
    put(n.c * Z + x, n.r * Z + y, edge ? [0, 0, 0] : n.extra ? [255, 0, 200] : n.kind === "city" ? [255, 255, 255] : [60, 200, 90]);
  }
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${PW}x${PH}`, "-i", "-", out], { input: img, maxBuffer: 1 << 28 });
  console.log("wrote", out, `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
};
