// Headless all-AI simulation for balance checks.
// usage: node tools/sim.js [games=20] [years=30]   (SCENARIO=200 or 219 for the others)
const S = require("./game.js")(); // the scripts of index.html, in its order
if (process.env.CHECK) S.CHECK_INDEX = true;

const games = +(process.argv[2] || 20);
const years = +(process.argv[3] || 30);
const winners = {};
const endYears = [];
let battles = 0;

for (let g = 0; g < games; g++) {
  const state = S.newGame(S.scenarioOf(process.env.SCENARIO || "191"), null, 1000 + g, { lifespan: process.env.LIFESPAN || "real" });
  for (let m = 0; m < years * 12 && !state.over; m++) {
    S.advanceTurn(state, () => battles++);
    validate(state);
    if (g === 0 && state.month === 1 && (state.year - 191) % 5 === 0) {
      const alive = Object.values(state.forces).filter((f) => f.alive)
        .map((f) => `${f.name}:${S.citiesOf(state, f.id).length}(${Math.round(f.weariness)})`).join(" ");
      console.log(`${state.year}: ${alive}`);
    }
  }
  const top = Object.values(state.forces).filter((f) => f.alive)
    .sort((a, b) => S.citiesOf(state, b.id).length - S.citiesOf(state, a.id).length)[0];
  const key = state.over ? `${top.name}(통일)` : `${top.name}(${S.citiesOf(state, top.id).length}성)`;
  winners[key] = (winners[key] || 0) + 1;
  if (state.over) endYears.push(state.year);
}

console.log("\nresults:", winners);
console.log("unified in:", endYears.sort((a, b) => a - b).join(", ") || "none");
console.log("battles per game:", Math.round(battles / games));

function validate(state) {
  for (const c of Object.values(state.cities)) {
    for (const k of ["gold", "food", "troops", "pop", "manpower"]) {
      if (!Number.isFinite(c[k]) || c[k] < 0) throw new Error(`${c.name}.${k} = ${c[k]}`);
    }
  }
  for (const o of Object.values(state.officers)) {
    if (o.status === "serving" && !o.transit && S.place(state, o.city).owner !== o.force) {
      throw new Error(`${o.name} serves ${o.force} but sits in ${o.city} owned by ${state.cities[o.city].owner}`);
    }
  }
}
