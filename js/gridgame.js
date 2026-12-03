// Roads from the terrain grid (C안) in the game. The roads, their lengths and
// how rough they are come from the hidden 10 km grid (js/data/grid.js) with
// the user's fixes (js/data/grid-fix.js), worked out ahead by
// tools/grid-roads.js into js/data/grid-roads.js; if that file is missing or
// was made from other fixes, they are worked out here (about half a second).
//
// The places of the grid: the cities, the land strongholds (js/forts.js), and
// 거점 (sites) the user added in the grid editor. A 거점 is for now an empty
// point on the roads that anyone may pass; it belongs to no one.
// TODO(거점): a flag when held, and camps (야전 주둔군) only at 거점.
// Ports are not grid places: their road to their city stays a hand road.
(function (S) {
  // Roads wind beyond the grid's 10 km cells: a flat grid road is about 1.07
  // times the straight line, the hand roads were 1.3 times, so flat roads
  // keep their old length.
  S.GRID_WIND = 1.2;
  // How much of the grid's roughness a march feels: 1 would be all of it (a
  // ×3 mountain road takes three times as long as the plain). At 1 the passes
  // were about twice as slow as the hand roads (정형 563 km against 283), so
  // half for now; the user may raise it after playtests.
  S.GRID_ROUGH_K = 0.5;
  S.gridRough = (r) => 1 + S.GRID_ROUGH_K * Math.max(0, (r || 1) - 1);

  function roadData() {
    let data = S.GRID_ROADS || null;
    if (S.GRID && S.GRID_FIX && S.gridStamp && S.gridRoads) {
      const stamp = S.gridStamp(S.GRID, S.GRID_FIX);
      if (!data || data.stamp !== stamp) {
        const t = Date.now();
        const g = S.gridOpen(S.GRID, S.GRID_FIX);
        const res = S.gridRoads(g, S.gridPlaces(S.MAPS.main, S.FORT_SITES.main, S.GRID_FIX), S.GRID_FIX, { log: () => {} });
        data = Object.assign(S.gridRoadData(g, res.placed, res.edges), { stamp });
        if (typeof console !== "undefined") console.warn(`grid-roads.js is out of date: roads worked out now (${Date.now() - t} ms). node tools/grid-roads.js saves them.`);
      }
    }
    return data;
  }

  const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const gc = (la1, lo1, la2, lo2) => {
    const r = Math.PI / 180;
    const h = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };

  S.useGridRoads = function (mapId) {
    const M = S.MAPS[mapId];
    const data = roadData();
    if (!M || !data) return;
    const sites = {};
    for (const [id, [name, kind, lat, lon]] of Object.entries(data.sites)) sites[id] = { name, kind, lat, lon };
    const links = {}, adj = {};
    for (const [a, b, km, rough, pts] of data.roads) {
      const r = S.gridRough(rough);
      links[key(a, b)] = { a, b, km, rough, r, gameKm: Math.max(1, Math.round(km * S.GRID_WIND * r)), pts };
      (adj[a] = adj[a] || []).push(b);
      (adj[b] = adj[b] || []).push(a);
    }
    // Each stronghold and 거점 lies in the country of the city nearest to it
    // by road (march days). Neighbouring cities are those whose countries a
    // road joins (as a road through a stronghold made its two ends
    // neighbours). Not every city a chain of 거점 reaches: they lie close
    // together, and such chains go everywhere.
    const country = {}, dist = {}, done = new Set();
    for (const c of Object.keys(M.cities)) if (adj[c]) { country[c] = c; dist[c] = 0; }
    for (;;) {
      let cur = null;
      for (const id in dist) if (!done.has(id) && (cur === null || dist[id] < dist[cur])) cur = id;
      if (cur === null) break;
      done.add(cur);
      for (const n of adj[cur]) {
        const L = links[key(cur, n)], d = dist[cur] + L.km * L.r;
        if (!(n in dist) || d < dist[n]) { dist[n] = d; country[n] = country[cur]; }
      }
    }
    const neighbors = {};
    const join = (a, b) => {
      if (!a || !b || a === b) return;
      if (!(neighbors[a] = neighbors[a] || []).includes(b)) neighbors[a].push(b);
      if (!(neighbors[b] = neighbors[b] || []).includes(a)) neighbors[b].push(a);
    };
    for (const L of Object.values(links)) join(country[L.a], country[L.b]);
    // A stronghold or pass is where roads meet: every country its roads
    // reach is a neighbour of every other (동관 joins 홍농 and 장안, though
    // it lies in 빙익's country).
    const forts = (S.FORT_SITES && S.FORT_SITES[mapId]) || {};
    for (const x of Object.keys(adj)) {
      const kind = forts[x] ? forts[x][1] : sites[x] && sites[x].kind;
      if (kind !== "fort" && kind !== "pass") continue;
      const cs = [...new Set([country[x], ...adj[x].map((n) => country[n])])];
      for (const a of cs) for (const b of cs) join(a, b);
    }
    // 수로 (S.WATER_ROADS): the grid road between the two cities, through no
    // other city, is the water road; each of its pieces carries the food by boat.
    const water = new Set(), lostWater = [];
    for (const [a, b] of S.WATER_ROADS || []) {
      if (!adj[a] || !adj[b]) continue; // a port: its hand road stays
      const dist = { [a]: 0 }, prev = {}, done = new Set();
      for (;;) {
        let cur = null;
        for (const id in dist) if (!done.has(id) && (cur === null || dist[id] < dist[cur])) cur = id;
        if (cur === null || cur === b) break;
        done.add(cur);
        if (cur !== a && M.cities[cur]) continue;
        for (const n of adj[cur]) {
          const d = dist[cur] + links[key(cur, n)].km;
          if (!(n in dist) || d < dist[n]) { dist[n] = d; prev[n] = cur; }
        }
      }
      if (!(b in dist)) { lostWater.push(a + "|" + b); continue; }
      for (let x = b; x !== a; x = prev[x]) water.add(key(x, prev[x]));
    }
    M.grid = { stamp: data.stamp, sites, links, adj, neighbors, country, water, lostWater };
  };
  // The city in whose country a place lies (a city: itself).
  S.countryOf = (id) => (S.MAP && S.MAP.grid && S.MAP.grid.country[id]) || (S.MAP && S.MAP.cities[id] ? id : null);

  // A 거점 as a place: an empty point on the road (S.place falls back to it).
  // Its position follows the painting in use.
  const nodes = {};
  S.siteNode = function (id) {
    const s = S.MAP && S.MAP.grid && S.MAP.grid.sites[id];
    if (!s) return null;
    let n = nodes[id];
    if (!n || n.site !== s) n = nodes[id] = { id, name: s.name, kind: "site", siteKind: s.kind, site: s, lat: s.lat, lon: s.lon, owner: null, troops: 0, built: false };
    if (n.art !== S.MAP_ART) { [n.x, n.y] = S.placeXY(id, s.lat, s.lon); n.art = S.MAP_ART; }
    return n;
  };
  S.isSite = (id) => !!(S.MAP && S.MAP.grid && S.MAP.grid.sites[id]);
  S.siteIds = () => Object.keys((S.MAP && S.MAP.grid && S.MAP.grid.sites) || {});

  // The drawn line of a road from a to b, in map coordinates: the grid's line
  // carried over onto the painting, bent so that it meets the places where
  // they are drawn (a place may be drawn away from its true spot).
  const lines = {};
  S.roadLine = function (state, a, b) {
    const L = S.MAP && S.MAP.grid && S.MAP.grid.links[key(a, b)];
    const A = S.place(state, a), B = S.place(state, b);
    if (!L || !A || !B) return A && B ? [[A.x, A.y], [B.x, B.y]] : [];
    const k = key(a, b) + "@" + S.MAP_ART + "@" + A.x + "," + A.y + "," + B.x + "," + B.y;
    let pts = lines[k];
    if (!pts) {
      const raw = [];
      for (let i = 0; i < L.pts.length; i += 2) raw.push(S.placeXY(null, L.pts[i], L.pts[i + 1]));
      if (L.a !== a) raw.reverse();
      const n = raw.length - 1;
      const [dx0, dy0] = [A.x - raw[0][0], A.y - raw[0][1]], [dx1, dy1] = [B.x - raw[n][0], B.y - raw[n][1]];
      pts = lines[k] = raw.map(([x, y], i) => {
        const f = n ? i / n : 0;
        return [Math.round(x + dx0 * (1 - f) + dx1 * f), Math.round(y + dy0 * (1 - f) + dy1 * f)];
      });
    }
    return pts;
  };
  // A point a share f (0..1) of the way along that line.
  S.roadPoint = function (state, a, b, f) {
    const pts = S.roadLine(state, a, b);
    if (pts.length < 2) return pts[0] ? { x: pts[0][0], y: pts[0][1] } : { x: 0, y: 0 };
    let total = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
    let want = Math.max(0, Math.min(1, f)) * total;
    for (let i = 1; i < pts.length; i++) {
      if (want <= seg[i - 1] || i === pts.length - 1) {
        const g = seg[i - 1] ? Math.min(1, want / seg[i - 1]) : 1;
        return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * g, y: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * g };
      }
      want -= seg[i - 1];
    }
    return { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] };
  };

  // Straight-line distance helper for reports (tools).
  S.gridGc = gc;

  // NO_GRID=1 in the tools keeps the old hand roads, to compare.
  if (!(typeof process !== "undefined" && process.env && process.env.NO_GRID)) S.useGridRoads("main");
})(globalThis.SAM);
