// Work out the roads of the terrain grid for the game and save them as
// js/data/grid-roads.js, so the game need not search the grid when it starts.
// Run it after saving fixes in the grid editor:   node tools/grid-roads.js
// (The game still works without it: if the file is missing or was made from
// other fixes, it works the roads out itself, which takes about half a second.)
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "js");
for (const f of ["data/map.js", "forts.js", "data/grid.js", "data/grid-fix.js", "gridroads.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), "utf8"), { filename: f });
}
const S = globalThis.SAM;
const fix = S.GRID_FIX || {};
const t0 = Date.now();
const stamp = S.gridStamp(S.GRID, fix); // before the search, which must not change fix
const g = S.gridOpen(S.GRID, fix);
const res = S.gridRoads(g, S.gridPlaces(S.MAPS.main, S.FORT_SITES.main, fix), fix, { log: () => {} });
const data = S.gridRoadData(g, res.placed, res.edges);
data.stamp = stamp;
data.at = S.gridPlaceLL(g, res.placed, fix, S.FORT_SITES.main); // where each place is drawn
data.country = fix.country || {}; // 거점 whose city the user named
if (S.gridStamp(S.GRID, fix) !== stamp) throw new Error("the road search changed the fixes");

const out = path.join(root, "data", "grid-roads.js");
const lines = [
  "// Roads of the terrain grid (C안), worked out by tools/grid-roads.js from js/data/grid.js",
  "// and js/data/grid-fix.js. Do not edit by hand: fix the grid in tools/grid-editor.html and",
  "// run the tool again. sites: new places [name, kind, lat, lon]. roads: [a, b, km,",
  "// roughness (plain-cell cost per km), line as lat, lon, lat, lon, ...]. country: places",
  "// whose city the user named (else the nearest city by road). at: where each place is drawn",
  "// on 4안 and 5안, the centre of its grid cell [lat, lon].",
  "(function () {",
  "  const S = (globalThis.SAM = globalThis.SAM || {});",
  "  S.GRID_ROADS = {",
  `    stamp: ${JSON.stringify(data.stamp)},`,
  "    sites: {",
  ...Object.entries(data.sites).map(([id, s]) => `      ${JSON.stringify(id)}: ${JSON.stringify(s)},`),
  "    },",
  `    country: ${JSON.stringify(data.country)},`,
  "    at: {",
  ...Object.entries(data.at).map(([id, ll]) => `      ${JSON.stringify(id)}: ${JSON.stringify(ll)},`),
  "    },",
  "    roads: [",
  ...data.roads.map((r) => `      ${JSON.stringify(r)},`),
  "    ],",
  "  };",
  "})();",
  "",
];
fs.writeFileSync(out, lines.join("\r\n"));
console.log(`${res.placed.length} places, ${data.roads.length} roads (${Object.keys(data.sites).length} new places), ${Date.now() - t0} ms`);
console.log("wrote", path.relative(process.cwd(), out), (fs.statSync(out).size / 1024).toFixed(0) + " KB");
