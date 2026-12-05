// Roads from the terrain grid (C안). Shared by the build tool (node) and the
// grid editor (browser); the game will use it too.
//
// The grid (js/data/grid.js, S.GRID) holds, per 10 km cell, how dear it is to
// march through and which rivers cut it. The hand fixes (js/data/grid-fix.js,
// S.GRID_FIX) change cells, add new places, and force or forbid roads. Two
// places get a road when the cheapest way between them does not pass close by
// a third place, and is not nearly as cheap through a third place.
(function () {
  const S = (globalThis.SAM = globalThis.SAM || {});
  const F = { LAND: 1, YELLOW: 2, YANGZI: 4, MINOR: 8, FORD: 16, LAKE: 32 };
  S.GRID_FLAGS = F;
  // Brush kinds for hand-painted cells: cost in tenths of a plain cell.
  S.GRID_BRUSH = { plain: 10, hill: 20, trail: 30, rough: 40, mountain: 80, wall: 255 };

  const fromB64 = (s) => (typeof Buffer !== "undefined" ? new Uint8Array(Buffer.from(s, "base64")) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

  // The grid with the hand fixes laid on it. Returns plain arrays to search.
  S.gridOpen = function (G, fix) {
    const cols = G.cols, rows = G.rows, N = cols * rows, km = G.km, b = G.box;
    const cost = G.costArr ? G.costArr.slice() : fromB64(G.cost);
    const flags = G.flagsArr ? G.flagsArr.slice() : fromB64(G.flags);
    const baseCost = cost.slice(), baseFlags = flags.slice();
    const idx = (c, r) => r * cols + c;
    const cellLL = (c, r) => [b.lat1 - ((r + 0.5) * b.cellPx - b.yTop) / b.pxPerDegLat, b.lon0 + ((c + 0.5) * b.cellPx) / b.pxPerDegLon];
    const llCell = (la, lo) => [Math.floor(((lo - b.lon0) * b.pxPerDegLon) / b.cellPx), Math.floor((b.yTop + (b.lat1 - la) * b.pxPerDegLat) / b.cellPx)];
    for (const [c, r, v] of (fix && fix.cells) || []) {
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const i = idx(c, r);
      if (v === "ford") { flags[i] |= F.FORD; if (cost[i] === 255) cost[i] = 10; }
      else cost[i] = typeof v === "number" ? v : S.GRID_BRUSH[v] ?? cost[i];
    }
    // East-west km of one cell, by row (cells are square at 32°N only).
    const ewKm = new Float32Array(rows);
    for (let r = 0; r < rows; r++) ewKm[r] = (km * Math.cos((cellLL(0, r)[0] * Math.PI) / 180)) / Math.cos((32 * Math.PI) / 180);
    return { G, cols, rows, N, km, cost, flags, baseCost, baseFlags, idx, cellLL, llCell, ewKm };
  };

  // Every place a road can end at: cities, land strongholds, and new places
  // from the fixes. Ports are joined by water and stay out.
  S.gridPlaces = function (M, sites, fix) {
    const out = [];
    for (const [id, m] of Object.entries(M.cities)) out.push({ id, name: m[0], lat: m[3], lon: m[4], kind: "city" });
    for (const [id, s] of Object.entries(sites || {})) if (s[1] !== "port") out.push({ id, name: s[0], lat: s[5], lon: s[6], kind: s[8] ? "way" : s[1] });
    const have = new Set(out.map((n) => n.id));
    for (const [id, name, lat, lon, kind] of (fix && fix.places) || []) if (!have.has(id)) out.push({ id, name, lat, lon, kind: kind || "fort", extra: true });
    // A place moved by hand to another cell (e.g. onto the right bank).
    for (const n of out) if (fix && fix.at && fix.at[n.id]) n.fixedAt = fix.at[n.id];
    return out;
  };

  // The hand-made roads of the node map, to compare with.
  S.gridHandRoads = function (M, sites) {
    const hand = new Set();
    for (const [a, b] of M.roads || []) hand.add(S.gridKey(a, b));
    for (const [id, s] of Object.entries(sites || {})) {
      if (s[1] === "port") continue;
      for (const end of [s[2]].concat(Array.isArray(s[3]) ? s[3] : [s[3]])) if (end) hand.add(S.gridKey(id, end));
    }
    return hand;
  };
  S.gridKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const CROSS = { ford: 2, minor: 0.8 }; // extra, in plain cells, to step onto a river

  // One step between neighbour cells, in plain cells (10 km of flat road).
  function stepCost(g, a, b, dc, dr, r) {
    const ka = g.cost[a], kb = g.cost[b];
    if (ka === 255 || kb === 255) return Infinity;
    const km = dc && dr ? Math.hypot(g.ewKm[r], g.km) : dc ? g.ewKm[r] : g.km;
    let v = ((ka + kb) / 20) * (km / g.km);
    const fa = g.flags[a], fb = g.flags[b];
    if (fb & F.FORD && !(fa & F.FORD)) v += CROSS.ford;
    if (fb & F.MINOR && !(fa & F.MINOR)) v += CROSS.minor;
    return v;
  }

  // Cheapest ways out from one cell, as far as a budget (binary heap Dijkstra).
  // Keep dist in Float64: Float32 rounding made it skip cells.
  S.gridSearch = function (g, src, budget) {
    const { cols, rows, N } = g;
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    const hd = [], hi = [];
    const push = (i, d) => {
      let k = hd.length; hd.push(d); hi.push(i);
      while (k) { const p = (k - 1) >> 1; if (hd[p] <= d) break; hd[k] = hd[p]; hi[k] = hi[p]; k = p; }
      hd[k] = d; hi[k] = i;
    };
    const pop = () => {
      const d0 = hd[0], i0 = hi[0], d = hd.pop(), i = hi.pop();
      if (hd.length) {
        let k = 0;
        for (;;) {
          const l = 2 * k + 1, r = l + 1;
          let m = k, md = d;
          if (l < hd.length && hd[l] < md) { m = l; md = hd[l]; }
          if (r < hd.length && hd[r] < md) { m = r; md = hd[r]; }
          if (m === k) break;
          hd[k] = hd[m]; hi[k] = hi[m]; k = m;
        }
        hd[k] = d; hi[k] = i;
      }
      popD = d0; return i0;
    };
    let popD = 0;
    dist[src] = 0; push(src, 0);
    while (hd.length) {
      const i = pop(), d = popD;
      if (d > dist[i] || d > budget) continue;
      const c = i % cols, r = (i / cols) | 0;
      for (const [dc, dr] of NB) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const j = rr * cols + cc, nd = d + stepCost(g, i, j, dc, dr, r);
        if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(j, nd); }
      }
    }
    return { dist, prev };
  };

  // Put each place on its cell, or the nearest free one it can stand on.
  S.gridPlace = function (g, places) {
    const taken = new Set();
    // places set by hand first, so the others step aside
    places = places.slice().sort((a, b) => !!b.fixedAt - !!a.fixedAt);
    for (const n of places) {
      if (n.fixedAt) {
        const [c, r] = n.fixedAt, i = g.idx(c, r);
        if (c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.cost[i] !== 255 && !taken.has(i)) { n.c = c; n.r = r; n.i = i; taken.add(i); continue; }
      }
      const [c0, r0] = n.fixedAt || g.llCell(n.lat, n.lon); // a hand cell that is taken or impassable: the nearest to it
      let best = null;
      for (let r = r0 - 3; r <= r0 + 3; r++) for (let c = c0 - 3; c <= c0 + 3; c++) {
        if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
        const i = g.idx(c, r);
        if (g.cost[i] === 255 || taken.has(i)) continue;
        const d = Math.hypot(c - c0, r - r0);
        if (!best || d < best.d) best = { c, r, d };
      }
      if (!best) { n.i = undefined; continue; }
      n.c = best.c; n.r = best.r; n.i = g.idx(best.c, best.r);
      taken.add(n.i);
    }
    return places.filter((n) => n.i !== undefined);
  };

  // The roads. opts: shadow (cells around a place that count as passing it,
  // 1), budget (plain cells, 120 = 1200 km of flat road), alpha (a road nearly
  // as cheap through a third place, within this factor, goes through it: 1.2),
  // why (a key "a|b" to explain on the console).
  S.gridRoads = function (g, places, fix, opts = {}) {
    const SHADOW = opts.shadow ?? 1, BUDGET = opts.budget ?? 120, ALPHA = opts.alpha ?? 1.2, WHY = opts.why;
    const log = opts.log || ((...a) => console.log(...a));
    const { cols, rows, N } = g;
    const placed = S.gridPlace(g, places);
    const near = new Int32Array(N).fill(-1); // which place a cell lies close by (-1 none, -2 several)
    placed.forEach((n, k) => {
      for (let r = n.r - SHADOW; r <= n.r + SHADOW; r++) for (let c = n.c - SHADOW; c <= n.c + SHADOW; c++) {
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const i = g.idx(c, r);
        near[i] = near[i] === -1 || near[i] === k ? k : -2;
      }
    });
    const key = S.gridKey;
    const added = new Set(((fix && fix.add) || []).map(([a, b]) => key(a, b)));
    const blocked = new Set(((fix && fix.block) || []).map(([a, b]) => key(a, b)));
    const pathKm = (cells) => {
      let km = 0;
      for (let j = 1; j < cells.length; j++) {
        const a = cells[j - 1], b = cells[j], r = (a / cols) | 0;
        const dc = (b % cols) - (a % cols), dr = ((b / cols) | 0) - r;
        km += dc && dr ? Math.hypot(g.ewKm[r], g.km) : dc ? g.ewKm[r] : g.km;
      }
      return Math.round(km);
    };
    const edges = new Map(); // key -> { a, b, ka, kb, cost, km, cells, forced }
    const dropped = new Map(); // key -> why no road: { near: place id } or { via: place id }
    const D = placed.map(() => new Float64Array(placed.length).fill(Infinity));
    placed.forEach((A, ka) => {
      // a forced road may be longer than the budget
      let budget = BUDGET;
      for (const B of placed) if (added.has(key(A.id, B.id))) budget = Math.max(budget, BUDGET * 3);
      const { dist, prev } = S.gridSearch(g, A.i, budget);
      placed.forEach((B, kb) => { D[ka][kb] = dist[B.i]; });
      placed.forEach((B, kb) => {
        if (kb === ka || !(dist[B.i] < Infinity)) return;
        const k = key(A.id, B.id), forced = added.has(k);
        if (!forced && !(dist[B.i] < BUDGET)) return;
        const cells = [];
        let clear = true;
        for (let i = B.i; i !== -1; i = prev[i]) {
          cells.push(i);
          const z = near[i];
          if (forced || z === -1 || z === ka || z === kb) continue;
          if (z >= 0) { clear = false; if (!dropped.has(k)) dropped.set(k, { near: placed[z].id }); break; }
          // near several places, one of them maybe a third
          const c = i % cols, r = (i / cols) | 0;
          const third = placed.find((n, q) => q !== ka && q !== kb && Math.max(Math.abs(n.c - c), Math.abs(n.r - r)) <= SHADOW);
          if (third) { clear = false; if (!dropped.has(k)) dropped.set(k, { near: third.id }); break; }
        }
        if (WHY === k && ka < kb) log("WHY", k, "cost", dist[B.i].toFixed(1), clear ? "clear" : "passes near another place", "from", A.c, A.r, "to", B.c, B.r);
        if (!clear) return;
        cells.reverse();
        const e = { a: A.id, b: B.id, ka, kb, cost: dist[B.i], km: pathKm(cells), cells, forced };
        if (!edges.has(k) || edges.get(k).cost > e.cost) edges.set(k, e);
        dropped.delete(k);
      });
    });
    // Nearly as cheap through a third place: not a road of its own. Shortest
    // first, and only while the roads left still give nearly as cheap a way:
    // two places side by side (요서 and 창려) must not each be the other's
    // way through and so cut both their roads.
    const roadDist = (a, b, skip) => {
      const adj = new Map();
      for (const [k2, e2] of edges) if (k2 !== skip) {
        if (!adj.has(e2.a)) adj.set(e2.a, []); if (!adj.has(e2.b)) adj.set(e2.b, []);
        adj.get(e2.a).push([e2.b, e2.cost]); adj.get(e2.b).push([e2.a, e2.cost]);
      }
      const dist = new Map([[a, 0]]), done = new Set();
      for (;;) {
        let x = null, dx = Infinity;
        for (const [y, dy] of dist) if (!done.has(y) && dy < dx) { x = y; dx = dy; }
        if (x === null) return Infinity;
        if (x === b) return dx;
        done.add(x);
        for (const [y, w] of adj.get(x) || []) if (!(dist.get(y) <= dx + w)) dist.set(y, dx + w);
      }
    };
    for (const [k, e] of [...edges].sort((x, y) => x[1].cost - y[1].cost)) {
      if (e.forced) continue;
      const d = Math.min(D[e.ka][e.kb], D[e.kb][e.ka]);
      // C must lie between them: neither leg longer than the whole way (give
      // or take 15 km). A place just behind one end (양평관 beside 한중, on the
      // far side from 신성) does not swallow that end's roads.
      const between = (kc) => Math.max(D[e.ka][kc], D[kc][e.kb]) <= d + 1.5;
      const via = placed.find((C, kc) => kc !== e.ka && kc !== e.kb && D[e.ka][kc] + D[kc][e.kb] <= ALPHA * d && between(kc));
      if (via && !(roadDist(e.a, e.b, k) <= ALPHA * d * 1.1)) { if (WHY === k) log("WHY", k, "kept: the roads left go round"); dropped.delete(k); continue; }
      if (WHY === k) log("WHY", k, via ? "via " + via.id : "kept");
      if (via) { dropped.set(k, { via: via.id }); edges.delete(k); }
    }
    const cut = [];
    for (const k of blocked) if (edges.has(k)) { cut.push(edges.get(k)); edges.delete(k); }
    return { placed, edges, cut, dropped, D };
  };

  // How much of the grid's roughness a march feels: 1 would be all of it (a
  // ×3 mountain road takes three times as long as the plain). At 1 the passes
  // were about twice as slow as the hand roads (정형 563 km against 283), so
  // half for now; the user may raise it after playtests.
  S.GRID_ROUGH_K = 0.5;
  S.gridRough = (r) => 1 + S.GRID_ROUGH_K * Math.max(0, (r || 1) - 1);

  // The country (the city it belongs to) of every place on the roads. Each
  // stronghold and 거점 lies in the country of the city nearest to it by road
  // (km × how much the roughness slows a march), unless the fixes name its
  // city (fix.country, e.g. 여양 is a county of 위군, though 동군 is nearer).
  // A named city counts for that place alone: places beyond it keep the
  // country of the city nearest to them.
  //   cities: city ids; roads: [a, b, weight]; fixed: { place: city }
  S.gridCountries = function (cities, roads, fixed) {
    const adj = {};
    for (const [a, b, w] of roads) {
      (adj[a] = adj[a] || []).push([b, w]);
      (adj[b] = adj[b] || []).push([a, w]);
    }
    const isCity = new Set(cities);
    const country = {}, dist = {}, done = new Set();
    for (const c of cities) if (adj[c]) { country[c] = c; dist[c] = 0; }
    for (;;) {
      let cur = null;
      for (const id in dist) if (!done.has(id) && (cur === null || dist[id] < dist[cur])) cur = id;
      if (cur === null) break;
      done.add(cur);
      for (const [n, w] of adj[cur]) {
        const d = dist[cur] + w;
        if (!(n in dist) || d < dist[n]) { dist[n] = d; country[n] = country[cur]; }
      }
    }
    for (const [id, c] of Object.entries(fixed || {})) if (adj[id] && !isCity.has(id) && isCity.has(c)) country[id] = c;
    return country;
  };

  // A short fingerprint of the grid and the fixes: the game uses it to tell
  // whether js/data/grid-roads.js was made from the files it has.
  S.gridStamp = function (G, fix) {
    let h = 2166136261;
    const eat = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } };
    eat(JSON.stringify(fix || {}));
    eat(String(G.cost || ""));
    eat(String(G.flags || ""));
    return (h >>> 0).toString(36);
  };

  // What the game needs from the roads: the new places, and each road's
  // length (km), roughness (plain-cell cost per km of road) and line
  // (latitude and longitude, thinned to the bends).
  S.gridRoadData = function (g, placed, edges) {
    const sites = {};
    for (const n of placed) if (n.extra) sites[n.id] = [n.name, n.kind, n.lat, n.lon];
    // Douglas-Peucker on cell coordinates.
    const thin = (pts, tol) => {
      if (pts.length < 3) return pts;
      const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      let far = 0, at = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.abs((x1 - x0) * (y0 - pts[i][1]) - (x0 - pts[i][0]) * (y1 - y0)) / len;
        if (d > far) { far = d; at = i; }
      }
      if (far <= tol) return [pts[0], pts[pts.length - 1]];
      return thin(pts.slice(0, at + 1), tol).slice(0, -1).concat(thin(pts.slice(at), tol));
    };
    const roads = [];
    for (const e of edges.values()) {
      const pts = thin(e.cells.map((i) => [i % g.cols, (i / g.cols) | 0]), 0.75)
        .flatMap(([c, r]) => g.cellLL(c, r).map((v) => Math.round(v * 100) / 100));
      roads.push([e.a, e.b, e.km, Math.round((e.cost * g.km / Math.max(1, e.km)) * 100) / 100, pts]);
    }
    return { sites, roads };
  };

  // Where each place is drawn on the paintings of true latitude and
  // longitude (4안 and 5안): the centre of its grid cell, so the map shows a
  // place where its roads start. Ports are not grid places: one moved by hand
  // (fix.at) is drawn on that cell, the others where they truly are.
  // Returns { id: [lat, lon] }, to three decimals.
  S.gridPlaceLL = function (g, placed, fix, sites) {
    const r3 = (v) => Math.round(v * 1000) / 1000;
    const out = {};
    for (const n of placed) out[n.id] = g.cellLL(n.c, n.r).map(r3);
    for (const [id, s] of Object.entries(sites || {})) {
      const at = s[1] === "port" && fix && fix.at && fix.at[id];
      if (at) out[id] = g.cellLL(at[0], at[1]).map(r3);
    }
    return out;
  };
})();
