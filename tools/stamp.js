// Puts a new version on every script and style index.html loads
// (js/x.js?v=STAMP), so that after the game is put up on GitHub Pages a
// browser fetches all of them anew instead of mixing new files with old ones
// it kept (Pages lets a browser keep each file for 10 minutes).
// Run it before the game goes to main:
//   node tools/stamp.js [STAMP]   (default: today's date and time, YYYYMMDDHHmm)
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "index.html");
const pad = (n) => String(n).padStart(2, "0");
const d = new Date();
const stamp = process.argv[2] || `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;
const html = fs.readFileSync(file, "utf8");
let n = 0;
const out = html.replace(/((?:src|href)="(?:js|css)\/[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"/g, (_, url) => { n++; return `${url}?v=${stamp}"`; });
fs.writeFileSync(file, out);
console.log(`index.html: ${n} files now ?v=${stamp}`);
