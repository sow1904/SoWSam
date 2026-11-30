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
// New places that are not yet in the game, joined in the road search.
// why: the user's design (2026-11-28). 관도 on the way from 연진 to 허도.
const EXTRA = [["guandu", "관도", 34.73, 114.0]];

// Cell flags.
const F = { LAND: 1, YELLOW: 2, YANGZI: 4, MINOR: 8, FORD: 16, LAKE: 32 };
const YANGZI_GORGE_LON = 111.3; // above 이릉 the 장강 is crossed like a lesser river
// Real heights: NOAA ETOPO5 (public domain, 5 arc-minutes, 4320x2160 big-endian
// int16 metres from 90°N, 0°E). Kept in resources/ (not committed). Only the
// heights come from it: coast, lakes and rivers stay our own drawn Han-era ones.
const DEM_FILE = process.env.DEM || path.join(__dirname, "..", "resources", "dem", "ETOPO5.DAT");
function loadDem() {
  if (!fs.existsSync(DEM_FILE)) return null;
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
      // nine samples across the cell, so a ridge between samples is not missed
      let s = 0;
      for (let a = -1; a <= 1; a++) for (let o = -1; o <= 1; o++) s += dem(la + a * 0.03, lo + o * 0.03);
      elev[idx(c, r)] = s / 9;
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
  riversLL.forEach(([, pts], k) => {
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
      ? 1 + 4 * Math.pow(rise[i] / RISE_M, 1.5) + Math.pow(relief[i] / 400, 2) + Math.max(0, (elev[i] - 3000) / 500)
      : 1 + 8 * Math.pow(Math.max(0, hm[i] - 0.1), 1.5);
    v *= 1 + 0.4 * dm[i];
    cost[i] = Math.min(254, Math.round(v * 10));
  }
  // Crossing a river costs extra once (entering it from off it).
  const CROSS = { ford: 20, minor: 8 };

  // ---- places ----
  const nodes = [];
  for (const [id, m] of Object.entries(M.cities)) nodes.push({ id, name: m[0], lat: m[3], lon: m[4], kind: "city" });
  for (const [id, s] of Object.entries(S.FORT_SITES.main)) if (s[1] !== "port") nodes.push({ id, name: s[0], lat: s[5], lon: s[6], kind: s[8] ? "way" : s[1] });
  for (const [id, name, lat, lon] of EXTRA) nodes.push({ id, name, lat, lon, kind: "fort", extra: true });
  const nodeAt = new Map();
  for (const n of nodes) {
    // On its own cell, or the nearest one it can stand on.
    let [c0, r0] = llCell(n.lat, n.lon), best = null;
    for (let r = r0 - 3; r <= r0 + 3; r++) for (let c = c0 - 3; c <= c0 + 3; c++) {
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const i = idx(c, r);
      if (cost[i] === 255 || nodeAt.has(i)) continue;
      const d = Math.hypot(c - c0, r - r0);
      if (!best || d < best.d) best = { c, r, d };
    }
    if (!best) { console.warn("no cell for", n.id); continue; }
    n.c = best.c; n.r = best.r; n.i = idx(best.c, best.r);
    nodeAt.set(n.i, n);
  }
  const placed = nodes.filter((n) => n.i !== undefined);

  // ---- the road search ----
  const ewKm = new Float32Array(rows);
  for (let r = 0; r < rows; r++) ewKm[r] = (CELL_KM * Math.cos((cellLL(0, r)[0] * Math.PI) / 180)) / Math.cos((32 * Math.PI) / 180);
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function stepCost(a, b, dc, dr, r) {
    const ka = cost[a], kb = cost[b];
    if (ka === 255 || kb === 255) return Infinity;
    const km = dc && dr ? Math.hypot(ewKm[r], CELL_KM) : dc ? ewKm[r] : CELL_KM;
    let v = ((ka + kb) / 20) * (km / CELL_KM);
    const fa = flags[a], fb = flags[b];
    if ((fb & F.FORD) && !(fa & F.FORD)) v += CROSS.ford / 10;
    if ((fb & F.MINOR) && !(fa & F.MINOR)) v += CROSS.minor / 10;
    return v; // in plain-cell units (10 km of flat road)
  }
  // Binary heap Dijkstra from one cell, out to a budget.
  function search(src, budget) {
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    const heap = [];
    const push = (i, d) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    dist[src] = 0; push(src, 0);
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i] || d > budget) continue;
      const c = i % cols, r = (i / cols) | 0;
      for (const [dc, dr] of NB) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const j = idx(cc, rr), nd = d + stepCost(i, j, dc, dr, r);
        if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(j, nd); }
      }
    }
    return { dist, prev };
  }
  // A place's shadow: cells within this many steps of it count as passing it.
  // A road that is nearly as cheap through a third place goes through it
  // (ALPHA: how much dearer the way through may be).
  const SHADOW = +(process.env.SHADOW || 1), BUDGET = +(process.env.BUDGET || 75), ALPHA = +(process.env.ALPHA || 1.2); // 75 plain cells = 750 km of flat road
  const near = new Int32Array(N).fill(-1); // which place a cell lies close by (-1 none, -2 several)
  placed.forEach((n, k) => {
    for (let r = n.r - SHADOW; r <= n.r + SHADOW; r++) for (let c = n.c - SHADOW; c <= n.c + SHADOW; c++) {
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const i = idx(c, r);
      near[i] = near[i] === -1 || near[i] === k ? k : -2;
    }
  });
  const edges = new Map(); // key -> { a, b, cost, km, cells }
  const D = placed.map(() => new Float32Array(placed.length).fill(Infinity)); // cost between places
  const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  placed.forEach((A, ka) => {
    const { dist, prev } = search(A.i, BUDGET);
    placed.forEach((B, kb) => { D[ka][kb] = dist[B.i]; });
    placed.forEach((B, kb) => {
      if (kb === ka || !(dist[B.i] < BUDGET)) return;
      const cells = [];
      let clear = true;
      for (let i = B.i; i !== -1; i = prev[i]) {
        cells.push(i);
        const z = near[i];
        if (z !== -1 && z !== ka && z !== kb) {
          // a cell near a third place (or near several, one of them a third)
          if (z >= 0) { clear = false; break; }
          for (const [k, n] of placed.entries()) if (k !== ka && k !== kb && Math.max(Math.abs(n.c - (i % cols)), Math.abs(n.r - ((i / cols) | 0))) <= SHADOW) { clear = false; break; }
          if (!clear) break;
        }
      }
      const k = key(A.id, B.id);
      if (process.env.WHY === k && ka < kb) console.log("WHY", k, "cost", dist[B.i].toFixed(1), clear ? "clear" : "passes near " + (near[cells[cells.length - 1]] >= 0 ? placed[near[cells[cells.length - 1]]].id : "several"), "from", A.c, A.r, "to", B.c, B.r);
      if (!clear) return;
      let km = 0;
      for (let j = 1; j < cells.length; j++) {
        const a = cells[j - 1], b = cells[j], r = (a / cols) | 0;
        const dc = (b % cols) - (a % cols), dr = ((b / cols) | 0) - r;
        km += dc && dr ? Math.hypot(ewKm[r], CELL_KM) : dc ? ewKm[r] : CELL_KM;
      }
      const e = { a: A.id, b: B.id, ka, kb, cost: dist[B.i], km: Math.round(km), cells: cells.reverse() };
      if (!edges.has(k) || edges.get(k).cost > e.cost) edges.set(k, e);
    });
  });

  // Through a third place nearly as cheaply: not a road of its own.
  for (const [k, e] of [...edges]) {
    const d = Math.min(D[e.ka][e.kb], D[e.kb][e.ka]);
    const via = placed.find((C, kc) => kc !== e.ka && kc !== e.kb && D[e.ka][kc] + D[kc][e.kb] <= ALPHA * d);
    if (process.env.WHY === k) console.log("WHY", k, via ? "via " + via.id : "kept");
    if (via) edges.delete(k);
  }

  // ---- compare with the hand roads ----
  const hand = new Set();
  for (const [a, b] of M.roads || []) hand.add(key(a, b));
  for (const [id, s] of Object.entries(S.FORT_SITES.main)) {
    if (s[1] === "port") continue;
    for (const end of [s[2]].concat(Array.isArray(s[3]) ? s[3] : [s[3]])) if (end) hand.add(key(id, end));
  }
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
  const box = { lat1: GEO_BOX.lat1, lon0: GEO_BOX.lon0, pxPerDegLon, pxPerDegLat, yTop, cellPx };
  const file = path.join(__dirname, "..", "js", "data", "grid.js");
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
      const t = Math.min(1, (cost[i] - 10) / 50); // plain light, mountains dark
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
