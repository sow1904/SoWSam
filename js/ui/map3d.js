// The 3D map: the painting laid over the real heights of the land, with the
// castles, strongholds, armies and arrows standing on it. It takes over from
// the flat SVG map (js/ui/map.js) once three.js and the heights have loaded;
// the flat map stays as the choice in 시스템 and as the fallback.
// why: the user's choice (2026-12-05), from the test page tools/terrain3d.html.
//
// The world is the painting: x and z are the painting's pixels less 1024 (its
// centre at the origin, north = -z), so every place, road and army the game
// keeps in picture pixels stands where it is; y is the height.
// Heights: assets/terrain/heights.bin (NOAA ETOPO 2022, tools/terrain3d-data.js).
// three.js 0.160 is kept in vendor/three (MIT).
import * as THREE from "../../vendor/three/three.module.min.js";

const S = globalThis.SAM, UI = S.UI;
const M3 = (UI.map3d = { ready: false, error: null });

const PIC = 2048, HALF = PIC / 2;
const M_PER_UNIT = 1520; // a picture pixel is about 1.52 km (33° of longitude over 2048 at 32°N)
const EX = 25; // heights x25: the land is wide, at its true scale it is nearly flat (the user's pick)
const FOV = 40;
const BG = 0x1d4f7a; // as #mapWrap: the sea beyond the painting
// Light: a sun from the north-west, 35° up; ambient so flat land shows the
// painting's own colours (amb + sun * sin 35° = 1).
const SUN = { az: 315, el: 35, i: 0.9 };
// The finer painting (4096) over the 2048 once a 2048 pixel is this many
// screen pixels at the spot looked at; off a little below (as the flat map).
const HI = { on: 1.6, off: 1.4 };
const SEASON_FADE = 2; // seconds, as the flat map
// Building sizes on the ground: castles x3/4, strongholds, passes, ports,
// sites and camps x1/2 of the first 3D sizes (the user's pick, 2026-12-05).
// Flags, rings and labels follow; 거점 dots and armies keep their screen size.
const ICON = { city: 0.75, other: 0.5 };
const LOW_KEY = "sowsam.map3dLow"; // 저사양: half the mesh, no extra pixels
const lowWanted = () => { try { return localStorage.getItem(LOW_KEY) === "1"; } catch (e) { return false; } };

let state = null;
const wrap = document.getElementById("mapWrap");

// ---------- start: WebGL, the heights ----------
let renderer;
try {
  const test = document.createElement("canvas");
  if (!(test.getContext("webgl2") || test.getContext("webgl"))) throw new Error("WebGL 없음");
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch (e) {
  M3.error = "WebGL을 쓸 수 없음";
}
let H = null, N = 0;
if (renderer) {
  try {
    const res = await fetch("assets/terrain/heights.bin");
    if (!res.ok) throw new Error("높이 자료 " + res.status);
    H = new Int16Array(await res.arrayBuffer());
    N = Math.round(Math.sqrt(H.length));
  } catch (e) {
    M3.error = "높이 자료를 받지 못함";
    renderer.dispose();
    renderer = null;
  }
}
if (renderer) {
  try { setup(); } catch (e) { // the flat map stays
    M3.ready = false;
    M3.error = "입체 지도를 준비하다 오류: " + e.message;
    console.error(e);
  }
}
// Ready or not: the loading window (js/ui/menu.js) waits for this.
document.dispatchEvent(new Event("sowsam:map3d"));

function setup() {
  const landH = (i) => Math.max(0, H[i]); // the sea stays flat, as painted
  // Height in world units under picture pixel (px, py), bilinear.
  const heightAt = (px, py) => {
    const x = Math.min(N - 1.001, Math.max(0, (px * N) / PIC - 0.5)), y = Math.min(N - 1.001, Math.max(0, (py * N) / PIC - 0.5));
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const at = (a, b) => landH(b * N + a);
    const m = (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
    return (m / M_PER_UNIT) * EX;
  };
  const W = (px, py, lift = 0) => new THREE.Vector3(px - HALF, heightAt(px, py) + lift, py - HALF);

  // ---------- the page ----------
  const box = document.createElement("div");
  box.id = "map3d";
  box.innerHTML = `<div class="m3-labels"></div><div class="m3-tip hidden"></div>`;
  wrap.prepend(box);
  const pixelRatio = () => (lowWanted() ? 1 : Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(BG);
  box.prepend(renderer.domElement);
  const labelBox = box.querySelector(".m3-labels"), tip = box.querySelector(".m3-tip");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 5, 10000);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // ---------- the land ----------
  // A mesh of the heights, every one of them, or every second one on 저사양
  // (a quarter of the triangles: about 0.5 million against 2).
  function landGeo(step) {
    const n = Math.floor((N - 1) / step) + 1;
    const g = new THREE.PlaneGeometry(PIC, PIC, n - 1, n - 1);
    g.rotateX(-Math.PI / 2); // rows run north (-z) to south (+z), as the picture
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setY(k, (landH(Math.min(N - 1, Math.floor(k / n) * step) * N + Math.min(N - 1, (k % n) * step)) / M_PER_UNIT) * EX);
    g.computeVertexNormals();
    return g;
  }
  let geo = landGeo(lowWanted() ? 2 : 1);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const sunDir = new THREE.Vector3();
  {
    const a = THREE.MathUtils.degToRad(SUN.az), e = THREE.MathUtils.degToRad(SUN.el);
    sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
  }
  const landMat = new THREE.ShaderMaterial({
    uniforms: {
      tA: { value: blank }, tB: { value: blank }, mixAB: { value: 0 },
      tHi: { value: blank }, hiMix: { value: 0 },
      tOver: { value: blank },
      sunDir: { value: sunDir }, sunI: { value: SUN.i }, ambI: { value: 1 - SUN.i * Math.sin(THREE.MathUtils.degToRad(SUN.el)) },
      fogColor: { value: new THREE.Color(BG) }, fogNear: { value: 2000 }, fogFar: { value: 5000 },
    },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying float vDepth;
      void main() {
        vUv = uv; vN = normal;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D tA, tB, tHi, tOver;
      uniform float mixAB, hiMix, sunI, ambI, fogNear, fogFar;
      uniform vec3 sunDir, fogColor;
      varying vec2 vUv; varying vec3 vN; varying float vDepth;
      void main() {
        vec3 c = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, mixAB);
        if (hiMix > 0.0) c = mix(c, texture2D(tHi, vUv).rgb, hiMix);
        vec4 o = texture2D(tOver, vUv);
        c = mix(c, o.rgb, o.a);
        c *= ambI + sunI * max(dot(normalize(vN), sunDir), 0.0);
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear, fogFar, vDepth)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const land = new THREE.Mesh(geo, landMat);
  scene.add(land);

  // ---------- pictures ----------
  const loader = new THREE.TextureLoader();
  const texCache = new Map();
  // opts.mirror: the picture turned left to right (some passes, js/ui/map.js MIRRORED).
  function tex(url, opts = {}) {
    const key = url + (opts.mirror ? "#mirror" : "");
    if (!texCache.has(key)) {
      const t = loader.load(url, () => redraw(), undefined, () => {});
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = opts.aniso ? maxAniso : 1;
      if (opts.mirror) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
      texCache.set(key, t);
    }
    return texCache.get(key);
  }
  // The painting: a promise of its texture (2048 seasons, 4096 close).
  const paint = new Map();
  function painting(url) {
    if (!paint.has(url)) paint.set(url, new Promise((ok, fail) => loader.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      ok(t);
    }, undefined, fail)));
    return paint.get(url);
  }
  // A picture the loading window already fetched and decoded (M3.preload).
  function imgTex(img, aniso) {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  }
  function dropPainting(url) {
    const p = paint.get(url);
    if (!p) return;
    paint.delete(url);
    p.then((t) => t.dispose(), () => {});
  }
  // Season: the shown picture (tA) and the one fading in over it (tB).
  const pic = { shown: null, coming: null, fade: 0 };
  function wantSeason(url) {
    if (!url || url === pic.coming || (url === pic.shown && !pic.coming)) return;
    pic.coming = url;
    painting(url).then((t) => {
      if (pic.coming !== url) return;
      if (!pic.shown) { // the first picture shows at once
        landMat.uniforms.tA.value = t;
        pic.shown = url; pic.coming = null;
      } else {
        landMat.uniforms.tB.value = t;
        landMat.uniforms.mixAB.value = 0;
        pic.fade = 0.0001;
      }
      redraw();
    }, () => { if (pic.coming === url) pic.coming = null; });
  }
  function seasonStep(dt) {
    if (!pic.fade) return false;
    pic.fade = Math.min(1, pic.fade + dt / SEASON_FADE);
    landMat.uniforms.mixAB.value = pic.fade;
    if (pic.fade >= 1) {
      const old = pic.shown;
      landMat.uniforms.tA.value = landMat.uniforms.tB.value;
      landMat.uniforms.mixAB.value = 0;
      landMat.uniforms.tB.value = blank;
      pic.shown = pic.coming; pic.coming = null; pic.fade = 0;
      if (old && old !== pic.shown) dropPainting(old); // keep two 2048s on the GPU at most
    }
    return true;
  }
  // The finer picture: loaded only when first wanted, one at a time.
  const hi = { url: null, ready: false, on: false };
  function hiStep(dt) {
    const want = UI.mapLook.seasonHi();
    const ppu = pxPerUnit();
    hi.on = !!want && ppu >= (hi.on ? HI.off : HI.on);
    const u = landMat.uniforms.hiMix;
    if (hi.url !== want && hi.on) {
      if (u.value > 0) { u.value = Math.max(0, u.value - dt * 2); return true; } // the old one fades out first
      const old = hi.url;
      hi.url = want; hi.ready = false;
      if (old) dropPainting(old);
      painting(want).then((t) => { if (hi.url !== want) return; landMat.uniforms.tHi.value = t; hi.ready = true; redraw(); }, () => {});
    }
    const goal = hi.on && hi.ready && hi.url === want ? 1 : 0;
    if (u.value === goal) return false;
    u.value = goal > u.value ? Math.min(1, u.value + dt * 2) : Math.max(0, u.value - dt * 2);
    return true;
  }

  // ---------- province names, written on the ground ----------
  const over = { key: null, tex: null };
  function provinceOverlay() {
    const key = S.MAP_ART + "|" + state.map;
    if (over.key === key) return;
    over.key = key;
    const c = document.createElement("canvas");
    c.width = c.height = PIC;
    const g = c.getContext("2d");
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--serif") || "serif";
    g.font = `800 46px ${serif}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if ("letterSpacing" in g) g.letterSpacing = "6px";
    g.fillStyle = "rgba(255, 251, 232, 0.24)";
    for (const p of UI.provinceNames(state)) g.fillText(p.name, p.x, p.y);
    if (over.tex) over.tex.dispose();
    over.tex = new THREE.CanvasTexture(c);
    over.tex.colorSpace = THREE.SRGBColorSpace;
    over.tex.anisotropy = maxAniso;
    landMat.uniforms.tOver.value = over.tex;
  }
  // The serif font may come after the first drawing: write the names again.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { over.key = null; if (state && M3.on) { provinceOverlay(); redraw(); } });

  // ---------- small pictures drawn here ----------
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const made = new Map();
  const once = (key, fn) => { if (!made.has(key)) made.set(key, fn()); return made.get(key); };
  const ringTex = (color, dashed) => once("ring" + color + dashed, () => canvasTex(128, 128, (g) => {
    g.strokeStyle = color; g.lineWidth = 9;
    if (dashed) g.setLineDash([16, 12]);
    g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
  }));
  // Army tokens as the flat map draws them (UI.renderMarches): 凸 on foot, an
  // arrowhead for horsemen, a block for siege engines, a diamond otherwise.
  const TOKEN = {
    foot: "M-11 8h22v-10h-6v-7h-10v7h-6z", footLit: "M-4 -8h8M-10 -1h4M6 -1h4",
    engine: "M-13 8h26v-8h-4v-5h-5v-4h-8v4h-5v5h-4z", engineLit: "M-3 -8h6M-8 -4h3M5 -4h3M-12 1h3M9 1h3",
    horse: "M12 0l-19 -9l5 9l-5 9z", small: "M0 -6l6 6l-6 6l-6 -6z",
  };
  const tokenTex = (kind, color, threat) => once(`tok${kind}${color}${threat}`, () => canvasTex(64, 64, (g) => {
    g.translate(32, 32); g.scale(2, 2);
    if (kind !== "small") { g.fillStyle = "rgba(0, 0, 0, 0.45)"; g.beginPath(); g.ellipse(1, 9, 13, 4, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = color; g.strokeStyle = threat ? "#e0281e" : "#15161f"; g.lineWidth = threat ? 2.6 : 1.8; g.lineJoin = "miter";
    const p = new Path2D(TOKEN[kind]);
    g.fill(p); g.stroke(p);
    if (TOKEN[kind + "Lit"]) { g.strokeStyle = "rgba(255, 255, 255, 0.5)"; g.lineWidth = 1.4; g.stroke(new Path2D(TOKEN[kind + "Lit"])); }
  }));
  const battleTex = (mine) => once("battle" + mine, () => canvasTex(64, 64, (g) => {
    g.fillStyle = mine ? "rgba(240, 179, 94, 0.95)" : "rgba(179, 27, 27, 0.85)";
    g.strokeStyle = mine ? "#b31b1b" : "#fff"; g.lineWidth = 3;
    g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.font = "30px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("⚔", 32, 34);
  }));

  const stopTex = () => once("supplyStop", () => canvasTex(64, 64, (g) => {
    g.fillStyle = "#e0281e"; g.strokeStyle = "#fff"; g.lineWidth = 5;
    g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill(); g.stroke();
    g.lineWidth = 8; g.lineCap = "round";
    g.beginPath(); g.moveTo(21, 21); g.lineTo(43, 43); g.moveTo(43, 21); g.lineTo(21, 43); g.stroke();
  }));

  // ---------- sprites ----------
  // Buildings are drawn to the land's scale (world units = picture pixels):
  // they grow as the camera comes down (the user's choice: no size change by
  // zoom). Dots, armies and battle marks keep their size on screen.
  const spriteMats = new Map();
  function spriteMat(map, color, screen, opacity = 1) {
    const key = map.uuid + (color || "") + (screen ? "s" : "") + opacity;
    if (!spriteMats.has(key)) {
      spriteMats.set(key, new THREE.SpriteMaterial({ map, color: color ? new THREE.Color(color) : 0xffffff, opacity, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: !screen }));
    }
    return spriteMats.get(key);
  }
  const groups = { rings: new THREE.Group(), build: new THREE.Group(), marks: new THREE.Group(), arrows: new THREE.Group(), march: new THREE.Group(), supply: new THREE.Group() };
  for (const g of Object.values(groups)) scene.add(g);
  const pools = {};
  // A pool of objects per kind: each render takes them in turn, hides the rest.
  function pool(name, make) {
    const p = pools[name] || (pools[name] = { list: [], used: 0, make });
    return {
      take() {
        if (p.used >= p.list.length) p.list.push(p.make());
        const o = p.list[p.used++];
        o.visible = true;
        return o;
      },
    };
  }
  function startPools() { for (const p of Object.values(pools)) p.used = 0; }
  function endPools() { for (const p of Object.values(pools)) for (let i = p.used; i < p.list.length; i++) p.list[i].visible = false; }
  const newSprite = (group, order) => () => { const s = new THREE.Sprite(); s.renderOrder = order; group.add(s); return s; };
  const pBuild = pool("build", newSprite(groups.build, 2));
  const pScreen = pool("screen", newSprite(groups.marks, 3));
  const pRing = pool("ring", () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = 1;
    groups.rings.add(m);
    return m;
  });
  // A screen-size sprite (px tall on screen) is scaled with the view height.
  let screenK = 1; // sprite scale for one screen pixel, sizeAttenuation off
  const screenScale = (px) => px * screenK;
  // A sprite whose (cx, cy) point of its picture stands at p.
  function putSprite(sp, mat, p, w, h, cx = 0.5, cy = 0.3) {
    sp.material = mat;
    sp.position.copy(p);
    sp.scale.set(w, h, 1);
    sp.center.set(cx, cy);
    return sp;
  }

  // ---------- labels (HTML, so the clicks and styles of the page apply) ----------
  const labels = new Map(); // key -> { el, p (world), up (px above the point), on }
  let labelGen = 0;
  function label(key, html, cls, p, below, dataCity, title) {
    let L = labels.get(key);
    if (!L) {
      L = { el: document.createElement("div"), html: null, cls: null };
      labelBox.appendChild(L.el);
      labels.set(key, L);
    }
    if (L.html !== html) { L.el.innerHTML = html; L.html = html; }
    const c = "m3-label " + cls;
    if (L.cls !== c) { L.el.className = c; L.cls = c; }
    if (dataCity) L.el.dataset.city = dataCity; else delete L.el.dataset.city;
    if (title) L.el.title = title; else L.el.removeAttribute("title");
    L.p = p; L.below = below; L.gen = labelGen;
    return L;
  }
  function endLabels(prefix) {
    for (const [k, L] of labels) if (k.startsWith(prefix) && L.gen !== labelGen) { L.el.remove(); labels.delete(k); }
  }
  const v3 = new THREE.Vector3();
  function placeLabels() {
    const w = box.clientWidth, h = box.clientHeight;
    for (const L of labels.values()) {
      v3.copy(L.p).applyMatrix4(camera.matrixWorldInverse);
      const depth = -v3.z;
      v3.applyMatrix4(camera.projectionMatrix);
      const x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h;
      const on = depth > 0 && x > -80 && x < w + 80 && y > -40 && y < h + 40;
      if (!on) { if (L.shown !== false) { L.el.style.display = "none"; L.shown = false; } continue; }
      if (L.shown !== true) { L.el.style.display = ""; L.shown = true; }
      // below: world units under the point (a building's foot), turned to pixels here
      const dy = L.below ? L.below * (h / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * depth)) : 0;
      L.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y + dy)}px)`;
    }
  }

  // ---------- what can be picked ----------
  const pickables = []; // sprites with userData.id (a place) or .tip (a tooltip)

  // ---------- the camera, as in a strategy game ----------
  // North stays up and the camera never turns. It slides over the land and
  // zooms; how steeply it looks down follows the zoom: from high up nearly
  // straight down, close in a low view from the south (the test page).
  const MIN_D = 120, MAX_D = 2900;
  const view = { x: 0, z: 0, y: 0, d: 1400, goal: 1400, anchor: null, fly: null, pano: false };
  const pitchOf = (d) => {
    const t = Math.min(1, Math.max(0, (d - MIN_D) / (MAX_D - MIN_D)));
    return THREE.MathUtils.degToRad(28 + 56 * Math.pow(t, 0.55));
  };
  const groundY = (x, z) => heightAt(x + HALF, z + HALF);
  const clampD = (d) => Math.min(MAX_D, Math.max(MIN_D, d));
  function placeCamera() {
    if (view.pano) { // 전도 감상: straight down on the whole painting
      const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2)), d = (HALF / t) * Math.max(1, 1 / camera.aspect) * 1.02;
      camera.position.set(0, d, 0.001);
      camera.lookAt(0, 0, 0);
      camera.near = d / 50; camera.far = d * 2;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      landMat.uniforms.fogNear.value = 1e6; landMat.uniforms.fogFar.value = 2e6;
      return;
    }
    view.x = Math.min(HALF, Math.max(-HALF, view.x));
    view.z = Math.min(HALF, Math.max(-HALF, view.z));
    const p = pitchOf(view.d);
    camera.position.set(view.x, view.y + view.d * Math.sin(p), view.z + view.d * Math.cos(p));
    camera.position.y = Math.max(camera.position.y, groundY(camera.position.x, camera.position.z) + 4); // never inside a hill
    camera.lookAt(view.x, view.y, view.z);
    camera.near = Math.max(1, view.d / 50);
    camera.far = view.d * 6 + 3000;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // close in, the far land fades into a haze
    landMat.uniforms.fogNear.value = view.d * 1.6 + 300;
    landMat.uniforms.fogFar.value = view.d * 4.5 + 1600;
  }
  // Screen pixels per world unit at the spot looked at.
  const pxPerUnit = () => box.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * view.d);
  // The point of the level ground (height y) under a spot of the screen.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), level = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function setRay(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function groundAt(cx, cy, y) {
    setRay(cx, cy);
    level.constant = -y;
    return ray.ray.intersectPlane(level, new THREE.Vector3());
  }

  // ---------- input ----------
  const el = box;
  el.style.touchAction = "none";
  const pointers = new Map();
  let grab = null, pinch = null, downAt = null;
  function startGesture() {
    const ps = [...pointers.values()];
    grab = pinch = null;
    if (ps.length === 1) grab = { y: view.y, at: groundAt(ps[0].x, ps[0].y, view.y) };
    else if (ps.length === 2) pinch = { gap: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), d: view.d };
  }
  el.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt = { x: e.clientX, y: e.clientY };
    UI.dragged = false;
    view.fly = null;
    startGesture();
  });
  window.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) { if (!pointers.size && e.target.closest && e.target.closest("#map3d")) hover(e); return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!UI.dragged && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5) return;
    if (!UI.dragged) { UI.dragged = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } hideTip(); }
    if (view.pano) return; // the whole map is shown: nothing to drag
    if (grab && grab.at) {
      const p = groundAt(e.clientX, e.clientY, grab.y);
      if (p) { view.x += grab.at.x - p.x; view.z += grab.at.z - p.z; placeCamera(); moved(); }
    } else if (pinch) {
      const [a, b] = [...pointers.values()];
      view.goal = view.d = clampD((pinch.d * pinch.gap) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)));
      view.anchor = null;
      placeCamera();
      moved();
    }
  });
  const lift = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    // A press that did not drag picks what is under it (a name label is a
    // [data-city] and is handled by the page's own click: js/ui/main.js).
    if (e.type === "pointerup" && !UI.dragged && !pointers.size && !(e.target.closest && e.target.closest("[data-city]"))) {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit && hit.userData.id && state) UI.openCity(hit.userData.id);
    }
    startGesture();
  };
  window.addEventListener("pointerup", lift);
  window.addEventListener("pointercancel", lift);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  // 전도 감상 (panorama): one more turn of the wheel out from the farthest
  // view shows the whole painting from straight above, with no names and no
  // arrows (as the flat map); a turn in comes back where the wheel was.
  function panorama(on, cx, cy) {
    if (view.pano === on) return;
    if (!on && cx != null) {
      const p = groundAt(cx, cy, 0);
      if (p) { view.x = p.x; view.z = p.z; view.y = groundY(view.x, view.z); }
    }
    view.pano = UI.panorama = on;
    document.body.classList.toggle("panorama", on);
    hideTip();
    for (const g of [groups.arrows, groups.rings, groups.march, groups.supply]) g.visible = !on;
    view.d = view.goal = MAX_D;
    placeCamera();
    redraw();
  }
  M3.panorama = panorama;
  // The wheel zooms in towards the pointer, and out from the middle.
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (view.pano) { if (e.deltaY < 0) panorama(false, e.clientX, e.clientY); return; }
    if (e.deltaY > 0 && view.goal >= MAX_D - 1 && Math.abs(view.d - MAX_D) < 1) { panorama(true); return; }
    view.goal = clampD(view.goal * Math.exp(Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)) * 0.0022));
    view.anchor = view.goal < view.d ? { x: e.clientX, y: e.clientY } : null;
    view.fly = null;
    redraw();
  }, { passive: false });
  // Arrow keys slide, + and - zoom (letters belong to the menus: js/ui/main.js).
  const keys = new Set();
  const KEYDIR = { ArrowUp: "n", ArrowDown: "s", ArrowLeft: "w", ArrowRight: "e" };
  window.addEventListener("keydown", (e) => {
    if (!M3.on || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || (UI.modalOpen && UI.modalOpen())) return;
    if (view.pano && (e.key === "+" || e.key === "=" || e.key === "PageUp")) { panorama(false); return; }
    if (e.key === "+" || e.key === "=" || e.key === "PageUp") { view.goal = clampD(view.goal / 1.4); view.anchor = null; redraw(); return; }
    if (e.key === "-" || e.key === "_" || e.key === "PageDown") { view.goal = clampD(view.goal * 1.4); view.anchor = null; redraw(); return; }
    if (KEYDIR[e.key] && !view.pano) { keys.add(KEYDIR[e.key]); view.fly = null; e.preventDefault(); redraw(); }
  });
  window.addEventListener("keyup", (e) => { if (KEYDIR[e.key]) keys.delete(KEYDIR[e.key]); });
  window.addEventListener("blur", () => keys.clear());

  function pickAt(cx, cy) {
    setRay(cx, cy);
    const hits = ray.intersectObjects(pickables.filter((o) => o.visible), false);
    // the nearest building whose picture is under the pointer; a place before a tooltip
    return (hits.find((h) => h.object.userData.id) || hits[0] || {}).object || null;
  }
  let hoverAt = 0;
  function hover(e) {
    const now = performance.now();
    if (now - hoverAt < 60) return;
    hoverAt = now;
    if (e.target.closest("[data-city]")) { hideTip(); return; }
    const o = pickAt(e.clientX, e.clientY);
    const t = o && o.userData.tip;
    el.style.cursor = o && o.userData.id ? "pointer" : "";
    if (!t) { hideTip(); return; }
    const r = box.getBoundingClientRect();
    tip.textContent = t;
    tip.style.transform = `translate(${Math.round(e.clientX - r.left + 14)}px, ${Math.round(e.clientY - r.top + 12)}px)`;
    tip.classList.remove("hidden");
  }
  const hideTip = () => tip.classList.add("hidden");

  // ---------- each frame ----------
  let dirty = true, last = performance.now(), lastDraw = 0, marchOnly = false;
  function redraw() { dirty = true; marchOnly = false; }
  const moved = redraw;
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    let move = false;
    if (keys.size) {
      const v = view.d * 0.9 * dt;
      view.x += ((keys.has("e") ? 1 : 0) - (keys.has("w") ? 1 : 0)) * v;
      view.z += ((keys.has("s") ? 1 : 0) - (keys.has("n") ? 1 : 0)) * v;
      move = true;
    }
    if (view.fly) { // a smooth slide to a place (UI.centerOn)
      const k = Math.min(1, dt * 5);
      view.x += (view.fly.x - view.x) * k;
      view.z += (view.fly.z - view.z) * k;
      if (Math.hypot(view.fly.x - view.x, view.fly.z - view.z) < 0.5) { view.x = view.fly.x; view.z = view.fly.z; view.fly = null; }
      move = true;
    }
    if (Math.abs(view.goal - view.d) > 0.05) {
      const a = view.anchor && groundAt(view.anchor.x, view.anchor.y, view.y);
      view.d += (view.goal - view.d) * Math.min(1, dt * 12);
      if (Math.abs(view.goal - view.d) <= 0.05) view.d = view.goal;
      placeCamera();
      const b = a && groundAt(view.anchor.x, view.anchor.y, view.y);
      if (a && b) { view.x += a.x - b.x; view.z += a.z - b.z; }
      move = true;
    }
    const gy = groundY(view.x, view.z);
    if (Math.abs(gy - view.y) > 0.05 && !grab && !view.pano) { view.y += (gy - view.y) * Math.min(1, dt * 6); move = true; }
    if (move) { placeCamera(); redraw(); }
    if (seasonStep(dt)) redraw();
    if (hiStep(dt)) redraw();
    if (move && arrowsAt && Math.abs(view.d / arrowsAt - 1) > 0.12) drawArrows(); // arrows keep their width on screen
    if (move && supplyAt && Math.abs(view.d / supplyAt - 1) > 0.12 && state) drawSupply(UI.supplyLines(state));
  }
  function frame(now) {
    if (!M3.on) { last = now; return; }
    tick(now);
    if (!dirty) return;
    if (marchOnly && now - lastDraw < 32) return; // armies alone move at 30 frames a second
    dirty = false; marchOnly = false; lastDraw = now;
    updateScreenSprites();
    renderer.render(scene, camera);
    placeLabels();
    UI.miniBox && UI.miniBox();
  }
  renderer.setAnimationLoop(frame);

  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + "px";
    renderer.domElement.style.height = h + "px";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    screenK = (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / h;
    placeCamera();
    redraw();
  }
  if (window.ResizeObserver) new ResizeObserver(() => M3.on && resize()).observe(box);
  // Screen-size sprites keep their pixels when the window changes height.
  const screenSprites = [];
  function updateScreenSprites() {
    for (const sp of screenSprites) if (sp.visible) sp.scale.set(screenScale(sp.userData.px[0]), screenScale(sp.userData.px[1]), 1);
  }

  // ---------- drawing the game ----------
  const L = () => UI.mapLook;
  const FLAG_CLOTH = "assets/ui/flag_cloth.png", FLAG_POLE = "assets/ui/flag_pole.png";
  // The owner's flag on a building: the white cloth dyed the force's colour
  // (as the flat map's filter), its pole foot `up` world units over the
  // place's point, fh tall. Both sprites stand with the building, the flag a
  // hair nearer the camera so it is drawn over it.
  function flagOn(fid, p, up, fh) {
    const fw = (fh * L().FLAG.w) / L().FLAG.h, cy = -up / fh, cx = L().FLAG.pole;
    const q = p.clone().add(new THREE.Vector3(0, 0.15, 0.15));
    putSprite(pBuild.take(), spriteMat(tex(FLAG_CLOTH), UI.forceColor(fid)), q, fw, fh, cx, cy);
    putSprite(pBuild.take(), spriteMat(tex(FLAG_POLE)), q, fw, fh, cx, cy);
  }
  function screenSprite(map, color, p, pxW, pxH, cx = 0.5, cy = 0.5) {
    const sp = pScreen.take();
    if (!sp.userData.px) screenSprites.push(sp);
    sp.userData.px = [pxW, pxH];
    putSprite(sp, spriteMat(map, color, true), p, screenScale(pxW), screenScale(pxH), cx, cy);
    sp.userData.id = null; sp.userData.tip = null;
    return sp;
  }
  function ringAt(p, r, color, dashed) {
    const m = pRing.take();
    const t = ringTex(color, dashed);
    if (m.material.map !== t) { m.material.map = t; m.material.needsUpdate = true; }
    m.position.copy(p).add(new THREE.Vector3(0, 0.3, 0));
    m.scale.set(r * 2, 1, r * 2);
  }
  // How far from a place an arrow starts or ends: clear of its building.
  function clearance(id) {
    if (state.cities[id]) return 13.5 * ICON.city;
    const f = state.forts && state.forts[id];
    if (f) return Math.max(6, (f.kind === "pass" && f.built ? 8 : 12) * ICON.other);
    return 6;
  }

  let sel = null, targets = new Set(), arrowsAt = 0;
  M3.renderMap = function (s) {
    state = s;
    if (!M3.on) { M3.on = true; resize(); }
    wantSeason(L().seasonPic());
    provinceOverlay();
    sel = UI.selected && S.place(state, UI.selected);
    targets = new Set(sel && UI.mine(sel) ? S.attackTargets(state, sel.id).map((t) => t.id) : []);
    startPools();
    pickables.length = 0;
    labelGen++;
    const look = L();
    // castles
    for (const c of S.cityList(state)) {
      const icon = look.cityIcon(c), [iw, ih] = look.cityIcons()[icon];
      const tier = icon.startsWith("palace") ? 5 : S.cityTier(c);
      const w = iw * 0.4 * (0.9 + tier * 0.04) * 0.72 * look.GEO_CITY * ICON.city, h = (w * ih) / iw;
      const p = W(c.x, c.y);
      const sp = putSprite(pBuild.take(), spriteMat(tex(`${look.iconDir()}cities/${icon}.png`, { aniso: true })), p, w, h, 0.5, 0.4);
      sp.userData.id = c.id; sp.userData.tip = null;
      pickables.push(sp);
      if (c.owner) flagOn(c.owner, p, h * 0.48, h * look.FLAG.size); // the pole a little below the icon's top, as the flat map
      if (c.id === UI.selected) ringAt(p, w * 0.62, "#ffd76a");
      else if (targets.has(c.id)) ringAt(p, w * 0.62, "#ff6a55", true);
      const cls = ["city", c.id === UI.selected ? "sel" : "", targets.has(c.id) ? "target" : "", UI.home(c) ? "mine" : ""].join(" ");
      label("p:" + c.id, `${S.isCapital(state, c.id) ? "★" : ""}${c.name}`, cls, p, h * 0.4 + 1, c.id);
    }
    // strongholds and camps
    for (const f of Object.values(state.forts || {})) {
      const p = W(f.x, f.y);
      let w, h, sp;
      if (f.kind === "camp") {
        // the camp picture in the village's place, at its size (as the flat map)
        w = look.villageW() * ICON.city; h = w * look.SITE_ICONS[S.MAP_ART].camp[1];
        sp = putSprite(pBuild.take(), spriteMat(tex(`${look.iconDir()}sites/camp.png`, { aniso: true })), p, w, h, 0.5, 0.4);
        if (f.owner) flagOn(f.owner, p, h * 0.45, w * 0.9);
      } else {
        const icon = look.fortIcon(f);
        const big = f.kind === "pass" && f.built ? look.GEO_PASS : 1;
        [w, h] = look.fortIcons()[icon].map((v) => v * big * ICON.other);
        sp = putSprite(pBuild.take(), spriteMat(tex(`${look.iconDir()}${icon === "port" ? "cities" : "forts"}/${icon}.png`, { aniso: true, mirror: look.mirrored(f) }), null, false, f.built ? 1 : 0.55), p, w, h, 0.5, 0.4);
        if (f.built && f.owner) flagOn(f.owner, p, h * 0.48, (h / big) * look.FLAG.size * ({ fort: 1, port: 1.5 }[f.kind] || 2));
      }
      sp.userData.id = f.id; sp.userData.tip = null;
      pickables.push(sp);
      const rr = f.kind === "camp" ? w * 0.7 : 13 * (w / 24);
      if (f.id === UI.selected) ringAt(p, rr, "#ffd76a");
      else if (targets.has(f.id)) ringAt(p, rr, "#ff6a55", true);
      const cls = ["fort", f.kind === "camp" ? "camp" : "", f.built || f.kind === "camp" ? "" : "site", f.id === UI.selected ? "sel" : "", targets.has(f.id) ? "target" : "", UI.home(f) ? "mine" : ""].join(" ");
      label("p:" + f.id, f.kind === "camp" ? `${f.name} 진` : look.fortLabel(f), cls, p, h * 0.4 + 1, f.id);
    }
    // 거점: a village a fifth of a castle's size, named on hover; a flag where an army last passed
    for (const id of S.siteIds ? S.siteIds() : []) {
      if (state.forts && state.forts[id]) continue;
      const n = S.siteNode(id), flag = S.siteFlag && S.siteFlag(state, id);
      const p = W(n.x, n.y);
      const on = id === UI.selected;
      const w = look.villageW() * ICON.city, h = w * look.SITE_ICONS[S.MAP_ART].village[1];
      const sp = putSprite(pBuild.take(), spriteMat(tex(`${look.iconDir()}sites/village.png`, { aniso: true })), p, w, h, 0.5, 0.4);
      sp.userData.id = id;
      sp.userData.tip = `${n.name}${flag ? " · " + S.forceName(state, flag) : ""}`;
      pickables.push(sp);
      if (flag) flagOn(flag, p, h * 0.45, w * 0.9);
      if (on) ringAt(p, w * 0.7, "#ffd76a");
    }
    endLabels("p:");
    // what the clock redraws alone (M3.renderMarches) comes after this
    for (const name of ["screen", "route"]) if (pools[name]) pools[name].keep = name === "screen" ? pools[name].used : 0;
    drawArrows();
    marches();
    endPools();
    redraw();
  };

  // The arrows from the place picked to the places next to it: a plain arc
  // on the straight line between them, lifted a little into the air (the
  // user's choice, 2026-12-05). Their width stays the same on screen.
  const ARROW = { lift: 0.16, base: 3, colors: { "": 0xffcf5a, target: 0xff6a4d, sea: 0x9fdcff } };
  const arrowMats = {};
  const arrowMat = (v) => arrowMats[v] || (arrowMats[v] = new THREE.MeshBasicMaterial({ color: ARROW.colors[v], depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }));
  function drawArrows() {
    for (const o of [...groups.arrows.children]) { o.geometry.dispose(); groups.arrows.remove(o); }
    arrowsAt = 0;
    if (!sel || !state) return;
    arrowsAt = view.d;
    const r = 1.6 / pxPerUnit(); // about 3 screen pixels wide where the camera looks
    for (const b of S.links(state, sel.id)) {
      if (S.isPortLink(sel.id, b)) continue; // the waters between ports (the user's choice)
      const B = S.place(state, b);
      if (!B) continue;
      const dx = B.x - sel.x, dy = B.y - sel.y, len = Math.hypot(dx, dy);
      if (len < 1) continue;
      let c0 = clearance(sel.id), c1 = clearance(b) + 3;
      if (c0 + c1 > len * 0.7) { const f = (len * 0.7) / (c0 + c1); c0 *= f; c1 *= f; }
      const ux = dx / len, uy = dy / len;
      const p0 = W(sel.x + ux * c0, sel.y + uy * c0, 2), p2 = W(B.x - ux * c1, B.y - uy * c1, 2);
      const top = Math.max(p0.y, p2.y) + len * ARROW.lift + 4;
      const p1 = new THREE.Vector3((p0.x + p2.x) / 2, 2 * top - (p0.y + p2.y) / 2, (p0.z + p2.z) / 2); // the curve's top = top
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const v = targets.has(b) ? "target" : S.isSea(sel.id, b) ? "sea" : "";
      const head = r * 5;
      // the tube stops short of the end; a cone makes the head
      const tLen = curve.getLength(), stop = Math.max(0.5, 1 - (head * 0.9) / tLen);
      const pts = [];
      for (let i = 0; i <= 24; i++) pts.push(curve.getPointAt((i / 24) * stop));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, r, 6), arrowMat(v));
      tube.renderOrder = 5; // over the buildings
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 2.4, head, 10), arrowMat(v));
      const end = curve.getPointAt(stop), dir = curve.getPointAt(1).sub(end).normalize();
      cone.position.copy(end).addScaledVector(dir, head / 2);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      cone.renderOrder = 5;
      groups.arrows.add(tube, cone);
    }
    redraw();
  }

  // ---------- supply lines (보급선) ----------
  // Dashes lying on the land along the roads (UI.supplyLines), gold while the
  // siege is fed and red past the break; their width stays the same on
  // screen. Built anew only when the lines or the zoom change.
  const SUPPLY = { px: 3, dash: 9, gap: 6, lift: 0.6 }; // screen pixels; the lift in map units
  const supplyMats = [[0x15161f, 0.6], [0xffe08a, 1], [0xe0281e, 1]].map(([color, opacity]) =>
    new THREE.MeshBasicMaterial({ color, opacity, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false }));
  let supplyKey = "", supplyAt = 0;
  function drawSupply(sup) {
    const key = JSON.stringify(sup.lines);
    if (key === supplyKey && (!supplyAt || Math.abs(view.d / supplyAt - 1) <= 0.12)) return;
    supplyKey = key;
    for (const o of [...groups.supply.children]) { o.geometry.dispose(); groups.supply.remove(o); }
    supplyAt = sup.lines.length ? view.d : 0;
    const u = 1 / pxPerUnit(), on = SUPPLY.dash * u, off = SUPPLY.gap * u;
    const flat = [[], [], []]; // the dark edge, gold, red
    const quad = (out, ax, ay, bx, by, r) => {
      const len = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / len) * r, ny = ((bx - ax) / len) * r;
      const [p, q, s, t] = [W(ax + nx, ay + ny, SUPPLY.lift), W(ax - nx, ay - ny, SUPPLY.lift), W(bx + nx, by + ny, SUPPLY.lift), W(bx - nx, by - ny, SUPPLY.lift)];
      for (const v of [p, q, s, s, q, t]) out.push(v.x, v.y, v.z);
    };
    for (const l of sup.lines) {
      let left = on, draw = true;
      for (let i = 1; i < l.pts.length; i++) {
        let [x, y] = l.pts[i - 1];
        const [bx, by] = l.pts[i];
        let len = Math.hypot(bx - x, by - y);
        while (len > 1e-6) {
          const d = Math.min(left, len), nx = x + ((bx - x) * d) / len, ny = y + ((by - y) * d) / len;
          if (draw) {
            quad(flat[0], x, y, nx, ny, SUPPLY.px * u);
            quad(flat[l.cut ? 2 : 1], x, y, nx, ny, (SUPPLY.px * u) / 2);
          }
          x = nx; y = ny; len -= d; left -= d;
          if (left <= 1e-6) { draw = !draw; left = draw ? on : off; }
        }
      }
    }
    flat.forEach((pos, i) => {
      if (!pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(g, supplyMats[i]);
      mesh.renderOrder = i ? 1.2 : 1.1; // over the land, under the buildings
      groups.supply.add(mesh);
    });
    redraw();
  }

  // ---------- armies, convoys, battles ----------
  const pRoute = pool("route", () => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0x2a2014, dashSize: 2, gapSize: 5, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false }));
    l.renderOrder = 1;
    groups.march.add(l);
    return l;
  });
  const routeMats = {};
  function route(a, b, threat) {
    const l = pRoute.take();
    const k = threat ? "t" : "n";
    l.material = routeMats[k] || (routeMats[k] = new THREE.LineDashedMaterial({ color: threat ? 0xd02a1e : 0x2a2014, dashSize: 4, gapSize: 6, transparent: true, opacity: threat ? 0.9 : 0.7, depthTest: false, depthWrite: false }));
    const pos = l.geometry.attributes.position;
    pos.setXYZ(0, a.x, a.y, a.z); pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
    l.geometry.computeBoundingSphere();
    l.computeLineDistances();
  }
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function marches(frac) {
    const me = state.playerForce;
    labelGen++;
    const supply = UI.supplyLines(state);
    drawSupply(supply);
    for (const q of supply.stops) {
      const sp = screenSprite(stopTex(), null, W(q.x, q.y, 1), 18, 18);
      sp.userData.tip = `${q.name}: 보급선이 끊긴 곳`;
      sp.renderOrder = 6; // over the arrows of the place picked
      pickables.push(sp);
    }
    for (const m of state.marches || []) {
      if (m.kind === "build") continue;
      if (me && !S.seenBy(state, m, me)) continue; // not yet heard of (js/war.js)
      const at = S.marchPos(state, m, frac);
      const dest = S.place(state, m.target);
      const p = W(at.x, at.y, 1);
      const threat = !!me && m.kind === "army" && dest.owner === me && m.force !== me;
      const color = UI.forceColor(m.force);
      if (m.force === me || threat) route(p, W(dest.x, dest.y, 1), threat);
      const left = S.daysLeft(state, m);
      const tipText = `${S.forceName(state, m.force)} ${m.kind === "army" ? "군단" : m.kind === "sortie" ? "요격" : m.kind === "return" ? "귀환" : m.kind === "wounded" ? "부상병" : "이동"} → ${dest.name}` +
        `${m.troops ? ` · ${m.unit ? S.unitName(m.unit) : "병사"} ${m.troops}` : ""}${m.wounded && m.wounded.n ? ` · 부상병 ${m.wounded.n}` : ""} · ${left}일 남음`;
      let sp;
      if (m.kind === "army" || m.kind === "sortie" || (m.kind === "return" && m.troops)) {
        const kind = m.speed === "cavalry" ? "horse" : m.speed === "siege" ? "engine" : "foot";
        sp = screenSprite(tokenTex(kind, color, threat), null, p, 30, 30, 0.5, 0.36);
        if (kind === "horse") { // the arrowhead points down the road, as seen on screen
          vA.copy(p).project(camera); vB.copy(W(dest.x, dest.y)).project(camera);
          const own = sp.userData.own || (sp.userData.own = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
          if (own.map !== sp.material.map) { own.map = sp.material.map; own.needsUpdate = true; }
          own.rotation = Math.atan2(vB.y - vA.y, (vB.x - vA.x) * camera.aspect);
          sp.material = own;
        }
        label("m:" + m.id, UI.fmt(m.troops), "troops", p, 0, null);
      } else {
        sp = screenSprite(tokenTex("small", color, false), null, p, 16, 16, 0.5, 0.5);
      }
      sp.userData.tip = tipText;
      sp.renderOrder = 3;
      pickables.push(sp);
    }
    for (const b of state.battles || []) {
      const mineB = b.att.force === me || b.def.force === me;
      const sp = screenSprite(battleTex(mineB), null, W(b.x, b.y, 1), 24, 24, 0.5, -0.1);
      sp.userData.tip = `${UI.battleTitle(b)} · ${b.day}일째`;
      sp.renderOrder = 4;
      pickables.push(sp);
    }
    endLabels("m:");
  }
  // Between redraws of the map, the clock moves only the armies.
  M3.renderMarches = function (s, frac) {
    if (!M3.on) return;
    state = s;
    // the march sprites and lines are the last taken from their pools: take them again
    for (const name of ["screen", "route"]) if (pools[name]) pools[name].used = pools[name].keep || 0;
    for (let i = pickables.length - 1; i >= 0; i--) if (!pickables[i].userData.id) pickables.splice(i, 1);
    marches(frac);
    for (const name of ["screen", "route"]) {
      const p = pools[name];
      if (p) for (let i = p.used; i < p.list.length; i++) p.list[i].visible = false;
    }
    const moving = (state.marches || []).length + (state.battles || []).length;
    if (!moving && !M3.moving) return; // nothing on the roads now, nor a moment ago
    M3.moving = moving;
    if (!dirty) marchOnly = true;
    dirty = true;
  };

  // ---------- for the rest of the page ----------
  M3.lookAt = function (x, y, smooth) {
    if (view.pano) panorama(false);
    const goal = { x: x - HALF, z: y - HALF };
    if (smooth && M3.on) view.fly = goal;
    else { view.fly = null; view.x = goal.x; view.z = goal.z; view.y = groundY(view.x, view.z); placeCamera(); }
    redraw();
  };
  M3.resize = () => { if (M3.on) resize(); };
  // The point of the land the camera looks at, in picture pixels.
  M3.center = () => ({ x: view.x + HALF, y: view.z + HALF });
  M3.low = lowWanted;
  M3.setLow = function (on) {
    try { localStorage.setItem(LOW_KEY, on ? "1" : "0"); } catch (e) { /* not kept */ }
    const old = geo;
    geo = land.geometry = landGeo(on ? 2 : 1);
    old.dispose();
    renderer.setPixelRatio(pixelRatio());
    resize();
  };
  // For checks from the console: the camera, the pictures, what is drawn.
  M3.debug = () => ({ view: { ...view }, hi: { ...hi, mix: landMat.uniforms.hiMix.value }, pic: { ...pic }, ppu: pxPerUnit(), arrows: groups.arrows.children.length / 2, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  M3.bench = (n = 20) => { // ms per drawn frame, waiting for the GPU
    const gl = renderer.getContext(), t0 = performance.now();
    for (let i = 0; i < n; i++) { renderer.render(scene, camera); placeLabels(); }
    gl.finish();
    return (performance.now() - t0) / n;
  };
  // The loading window's pictures ([url, decoded image] pairs, js/ui/menu.js)
  // made into textures and sent to the graphics card now, and the land drawn
  // once off screen (its 2 million triangles and its shader), so the first
  // look in the game does not wait. step() after each piece of work.
  M3.preload = async function (pics, icons, step) {
    const sent = [];
    for (const [url, img] of pics) {
      if (!img.naturalWidth || paint.has(url)) continue;
      const t = imgTex(img, maxAniso);
      paint.set(url, Promise.resolve(t));
      sent.push(t);
    }
    for (const [url, img] of icons) {
      if (!img.naturalWidth || texCache.has(url)) continue;
      const t = imgTex(img, /\/ui\//.test(url) ? 1 : maxAniso); // as tex(): flags plain, buildings sharp
      texCache.set(url, t);
      sent.push(t);
    }
    const breathe = () => new Promise((ok) => setTimeout(ok));
    for (const t of sent) {
      renderer.initTexture(t);
      if (step) step();
      await breathe();
    }
    const rt = new THREE.WebGLRenderTarget(8, 8);
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    rt.dispose();
    if (step) step();
  };
  M3.setDistance = (d) => { view.goal = clampD(d); view.anchor = null; redraw(); };
  // The land shown, as four corners in picture pixels (for the small map).
  M3.footprint = function () {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width) return null;
    const corner = (cx, cy) => {
      let p = groundAt(cx, cy, view.y);
      if (!p || p.distanceTo(camera.position) > view.d * 6) { setRay(cx, cy); p = ray.ray.at(view.d * 6, new THREE.Vector3()); } // over the horizon
      return [p.x + HALF, p.z + HALF];
    };
    return [corner(r.left, r.top), corner(r.right, r.top), corner(r.right, r.bottom), corner(r.left, r.bottom)];
  };
  // Leaving 3D for the flat map: stop drawing.
  const was = UI.renderMap;
  M3.off = () => { panorama(false); M3.on = false; };
  UI.renderMap = function () {
    if (!UI.map3dOn() && M3.on) M3.off();
    return was.apply(this, arguments);
  };

  // Start over 낙양 until the game says where.
  {
    const c = S.MAPS.main.cities.henan;
    const [px, py] = S.placeXY ? S.placeXY("henan", c[3], c[4]) : [1000, 900];
    view.x = px - HALF; view.z = py - HALF; view.y = groundY(view.x, view.z);
  }
  placeCamera();
  M3.ready = true;
  // A game already on screen moves over to 3D now.
  if (UI.state && UI.map3dWanted()) UI.renderAll();
}
