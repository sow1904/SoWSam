// Loads the game's engine for the node tools (sim.js, balance.js): the
// scripts index.html loads, in its order, without the page's own (js/ui/).
// Taking the list from index.html keeps the tools from falling behind it
// (balance.js once lacked ships.js and broke).
//   const S = require("./game.js")();
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

function engineFiles() {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const files = [...html.matchAll(/<script\s+src="(js\/[^"?]+\.js)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((f) => !f.startsWith("js/ui/"));
  if (!files.length) throw new Error("no scripts found in index.html");
  return files;
}

module.exports = function loadGame() {
  if (globalThis.SAM && globalThis.SAM.__loaded) return globalThis.SAM;
  for (const f of engineFiles()) vm.runInThisContext(fs.readFileSync(path.join(root, f), "utf8"), { filename: f });
  globalThis.SAM.__loaded = true;
  return globalThis.SAM;
};
module.exports.engineFiles = engineFiles;
