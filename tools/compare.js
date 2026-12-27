// Paired balance runs: the same seeds through several versions of the game.
//   node tools/compare.js run <out dir> <workers> <191 games> <219 games> <years> name=root [name=root ...]
//   node tools/compare.js report <out dir> name [name ...]
// Seeds already in the out dir are skipped, so a stopped run goes on where it was.
const fs = require("fs"), path = require("path"), { fork } = require("child_process");
const [mode, out, ...rest] = process.argv.slice(2);
const file = (arm, sc) => path.join(out, `${arm}_${sc}.jsonl`);
const read = (arm, sc) => (fs.existsSync(file(arm, sc)) ? fs.readFileSync(file(arm, sc), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

function play(root, SC, g, y) {
  const S = require(path.join(root, "tools", "game.js"))();
  const count = { quarrel: /알력을 다투어/, slander: /참소했습니다/, rebel: /반기를 들어/, split: /갈라져 나갔/, surrender: /항복했습니다|귀순했습니다/,
    war: /(결전|섬멸전)을 벌입니다/, manifesto: /격문을 띄웠습니다/, heard: /격문에 .*흔들렸습니다/, incite: /봉기가 일어났습니다/ };
  const R = { sc: SC, seed: g, captures: 0, tops: [] };
  for (const k in count) R[k] = 0;
  const addLog = S.addLog;
  S.addLog = function (st, t) { for (const k in count) if (count[k].test(t)) R[k]++; return addLog.apply(this, arguments); };
  const st = S.newGame(S.scenarioOf(SC), null, 1000 + g, { lifespan: "real" });
  const y0 = st.year, total = Object.keys(st.cities).length, own = {};
  for (const c of Object.values(st.cities)) own[c.id] = c.owner;
  for (let m = 0; m < y * 12 && !st.over; m++) {
    S.advanceTurn(st, () => {});
    for (const c of Object.values(st.cities)) if (own[c.id] !== c.owner) { R.captures++; own[c.id] = c.owner; }
    const top = Math.max(...Object.keys(st.forces).map((f) => S.citiesOf(st, f).length));
    if (!R.half && top >= total / 2) R.half = (m + 1) / 12;
    if (!R.q3 && top >= total * 0.75) R.q3 = (m + 1) / 12;
    if ((m + 1) % 60 === 0) R.tops.push(top);
    for (const o of Object.values(st.officers)) if (o.status === "serving" && !o.transit && S.place(st, o.city).owner !== o.force) R.bad = (R.bad || 0) + 1;
  }
  R.unified = !!st.over; R.years = st.year - y0;
  R.top = Object.values(st.forces).filter((f) => f.alive).map((f) => S.citiesOf(st, f.id).length).sort((p, q) => q - p).slice(0, 3);
  return R;
}

if (mode === "one") {
  const [root, sc, g, y] = rest;
  process.send(play(path.resolve(root), sc, +g, +y), () => process.exit(0));
} else if (mode === "run") {
  const [workers, n191, n219, years, ...arms] = rest;
  const jobs = [], N = { 191: +n191, 219: +n219 };
  fs.mkdirSync(out, { recursive: true });
  for (const sc of ["191", "219"]) for (let g = 0; g < N[sc]; g++) for (const a of arms) {
    const [name, root] = a.split(/=(.*)/s);
    if (!read(name, sc).some((r) => r.seed === g)) jobs.push({ name, root, sc, g, at: g / N[sc] });
  }
  jobs.sort((a, b) => a.at - b.at); // every version keeps pace, so a run cut short still pairs up
  let left = jobs.length, bad = 0;
  console.log(`${left} games`);
  const next = () => {
    const j = jobs.shift();
    if (!j) return;
    let got = false;
    fork(__filename, ["one", out, j.root, j.sc, String(j.g), years])
      .on("message", (r) => { got = true; fs.appendFileSync(file(j.name, j.sc), JSON.stringify(r) + "\n"); })
      .on("exit", () => { if (!got) { bad++; console.log("FAILED", j.name, j.sc, j.g); } if (--left % 20 === 0) console.log(`${left} left, ${bad} failed`); next(); });
  };
  for (let i = 0; i < +workers; i++) next();
} else {
  const val = (r, k) => (k === "unified" ? 100 * r.unified : k === "big" ? 100 * !!r.q3 : k === "top" ? r.top[0] || 0 : k === "top20" ? (r.tops.length > 3 ? r.tops[3] : r.top[0]) : r[k] || 0);
  const K = ["unified", "big", "top20", "top", "rebel", "split", "surrender", "captures", "war", "quarrel", "slander", "manifesto", "heard", "incite", "bad"];
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  for (const sc of ["191", "219"]) {
    const D = rest.map((a) => new Map(read(a, sc).map((r) => [r.seed, r])));
    console.log(`== ${sc}`, rest.map((a, i) => `${a}:${D[i].size}`).join(" "));
    for (const k of K) console.log(k.padEnd(10), rest.map((a, i) => `${a} ${mean([...D[i].values()].map((r) => val(r, k))).toFixed(1)}`).join("  "));
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
      const seeds = [...D[i].keys()].filter((s) => D[j].has(s));
      if (seeds.length < 3) continue;
      console.log(`${rest[j]} - ${rest[i]} (${seeds.length} pairs, ±95%):`, K.slice(0, 11).map((k) => {
        const d = seeds.map((s) => val(D[j].get(s), k) - val(D[i].get(s), k)), m = mean(d);
        const sd = Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (d.length - 1));
        return `${k} ${m.toFixed(1)}±${(1.96 * sd / Math.sqrt(d.length)).toFixed(1)}`;
      }).join("  "));
    }
  }
}
