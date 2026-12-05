// The map: zooming and panning, cities, strongholds, roads, and whatever is
// on the road.
(function (S) {
  const UI = S.UI, $ = UI.$;
  let state = null;
  UI.bind((s) => { state = s; });

  // ---------- map view (zoom and pan on the SVG viewBox) ----------
  // While the wheel turns or the map is dragged, only the drawn picture moves
  // (a CSS transform the compositor handles without redrawing). The viewBox
  // is set, and the map redrawn sharp, once the wheel or drag rests: redrawing
  // the big terrain picture and every icon on each wheel tick was slow.
  const view = (UI.view = { x: 0, y: 0, w: 1000, h: 700, zoom: 1 });
  const shown = { x: 0, y: 0, w: 1000, h: 700 }; // the viewBox now on the SVG
  let shownRect = null; // the SVG's box when the viewBox was set
  let settleTimer = 0;
  const pts = (list) => list.map((p) => p.join(",")).join(" ");
  // The SVG's box on screen, untouched by a pending transform.
  const mapRect = () => ($("#map").style.transform && shownRect) || $("#map").getBoundingClientRect();
  // The still picture below and the live map above share one view.
  const both = () => [$("#mapBase"), $("#map")].filter(Boolean);

  // Zoom limits; with a painted map the view never goes past its edges, so
  // the farthest zoom out is the one at which the picture just fills the
  // screen (on a screen of another shape, part of the land is then off it).
  const ZOOM = { min: 0.35, max: 3.5 };
  const minZoom = (r) => {
    const T = S.MAP && S.MAP.terrain;
    return T && r.width && r.height ? Math.max(ZOOM.min, r.width / T.w, r.height / T.h) : ZOOM.min;
  };
  // 전도 감상 (panorama): one more turn of the wheel out from the farthest
  // zoom shows the whole painting, letterboxed, with no roads and no names.
  // why: the user's design, to look at the map itself.
  UI.panorama = false;
  const wholeZoom = (r) => { const T = S.MAP.terrain; return Math.min(r.width / T.w, r.height / T.h); };
  // Icons keep about their size on screen as the map zooms (they grow by
  // zoom^(1-ICON.keep) only), so crowded places come apart when zoomed in.
  // why: the user's design; the land is true to scale and 낙양's neighbours
  // sit close together.
  // Names, 거점 and armies keep most of their size on screen. Buildings
  // (castles, forts, passes, ports) are drawn to the map's scale: they no
  // longer change size with the zoom (the user's choice, 2026-12-05; the
  // sizes themselves wait for the user's look at the 3D map).
  const ICON = { keep: 0.8, ref: 1, min: 0.35, max: 1.15 };
  UI.iconK = 1; UI.fortK = 1; UI.cityK = 1; UI.portK = 1; UI.passK = 1;
  const kOf = (zoom, I) => (UI.panorama ? 1 : Math.min(I.max, Math.max(I.min, Math.pow(ICON.ref / zoom, I.keep))));
  const iconKOf = (zoom) => kOf(zoom, ICON);
  function fitView(r) {
    const T = r.width > 0 && r.height > 0 && S.MAP && S.MAP.terrain; // (a hidden map has no size)
    if (T && UI.panorama) {
      view.zoom = wholeZoom(r);
      view.w = r.width / view.zoom;
      view.h = r.height / view.zoom;
      view.x = (T.w - view.w) / 2;
      view.y = (T.h - view.h) / 2;
      return;
    }
    if (T) view.zoom = Math.min(Math.max(view.zoom, minZoom(r)), Math.max(ZOOM.max, minZoom(r)));
    view.w = T ? r.width / view.zoom : Math.max(200, r.width / view.zoom);
    view.h = T ? r.height / view.zoom : Math.max(200, r.height / view.zoom);
    if (T) {
      view.x = Math.min(Math.max(view.x, 0), T.w - view.w);
      view.y = Math.min(Math.max(view.y, 0), T.h - view.h);
      return;
    }
    const W = S.MAP_SIZE.w, H = S.MAP_SIZE.h;
    view.x = Math.min(Math.max(view.x, -view.w * 0.3), W - view.w * 0.7);
    view.y = Math.min(Math.max(view.y, -view.h * 0.3), H - view.h * 0.7);
  }
  // Show the new view at once by moving the old picture; settle it soon.
  function previewView() {
    const r = mapRect();
    fitView(r);
    const s = shown.w / view.w;
    const tx = ((shown.x - view.x) / view.w) * r.width, ty = ((shown.y - view.y) / view.h) * r.height;
    for (const svg of both()) {
      svg.classList.add("moving");
      svg.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    }
    miniBox();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(applyView, 150);
  }
  function applyView() {
    clearTimeout(settleTimer);
    const svg = $("#map");
    for (const x of both()) { x.style.transform = ""; x.classList.remove("moving"); }
    const r = svg.getBoundingClientRect();
    shownRect = r;
    fitView(r);
    Object.assign(shown, { x: view.x, y: view.y, w: view.w, h: view.h });
    for (const x of both()) x.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
    svg.classList.toggle("far", view.zoom < 0.75);
    for (const x of both()) x.classList.toggle("panorama", UI.panorama);
    miniBox();
    terrainDetail();
    // A new zoom: the icons are drawn again at their new scale.
    document.body.classList.toggle("panorama", UI.panorama); // the side panel and the small map step aside (css)
    const r2 = (x) => Math.round(x * 100) / 100;
    const k = r2(iconKOf(view.zoom));
    svg.style.setProperty("--k", k); // lines (css/style.css)
    if (k !== UI.iconK) {
      UI.iconK = k;
      if (state) requestAnimationFrame(() => UI.renderMap());
    }
  }

  // ---------- the finer picture for a close zoom ----------
  // A painting with a 4096 copy (T.hi: 5안 and 6안) shows it over the 2048 once the
  // map is zoomed in this close (screen pixels per map pixel), and lets it go
  // a little below, so it does not flicker at the edge. The 4096 is fetched
  // only when first wanted and shown, fading in, once it has come.
  // why: the user's choice; the 2048 keeps the classic grain, the 4096 is
  // sharper close up.
  const HI_ZOOM = { on: 1.6, off: 1.4 };
  function terrainDetail() {
    const T = S.MAP && S.MAP.terrain, base = $("#mapBase"), hi = base && base.querySelector(".terrain-hi");
    if (!hi || !T || !T.hi || !state) return;
    const want = T.hi[S.seasonOf ? S.seasonOf(state.month) : 1];
    hi.__on = !UI.panorama && view.zoom >= (hi.__on ? HI_ZOOM.off : HI_ZOOM.on);
    if (!hi.__on || hi.getAttribute("href") !== want) hi.style.opacity = "0";
    if (!hi.__on) return;
    if (hi.getAttribute("href") === want) { hi.style.opacity = "1"; return; }
    if (hi.__loading === want) return;
    hi.__loading = want;
    const im = new Image();
    im.onload = () => {
      if (hi.__loading !== want || !hi.isConnected) return;
      hi.__loading = null;
      // the old season fades out first, so the new one does not snap in under the eye
      const swap = () => { hi.setAttribute("href", want); terrainDetail(); };
      if (hi.getAttribute("href")) setTimeout(swap, 500); else swap();
    };
    im.src = want;
  }

  // ---------- which painting of the map (S.MAP_ART, js/data/map.js) ----------
  const ART_KEY = "sowsam.mapArt";
  // 6안 (painted; in 4안's place since 2026-12-06, a choice of 4안 kept
  // turns to it) by default; 5안 (the classic-game look) is a choice in 시스템.
  try { S.setMapArt(+localStorage.getItem(ART_KEY) === 5 ? 5 : 6); } catch (e) { S.setMapArt(6); }
  UI.setMapArt = function (n) {
    S.setMapArt(n, state);
    try { localStorage.setItem(ART_KEY, String(S.MAP_ART)); } catch (e) { /* not kept */ }
    UI.__seasonPics = null;
    const map = $("#map");
    if (map) map.dataset.base = "";
    const mini = $("#miniNav");
    if (mini) mini.remove();
    if (state) UI.renderAll();
  };

  // ---------- 3D or flat ----------
  // The 3D map (js/ui/map3d.js, a module that sets UI.map3d once three.js and
  // the heights have loaded) is the default; the flat SVG map below stays as
  // a choice in 시스템 and as the fallback when 3D cannot start (no WebGL).
  // why: the user's choice (2026-12-05).
  const MAP3D_KEY = "sowsam.map3d";
  UI.map3dWanted = () => { try { return localStorage.getItem(MAP3D_KEY) !== "0"; } catch (e) { return true; } };
  UI.map3dOn = () => !!(UI.map3d && UI.map3d.ready && UI.map3dWanted());
  // Opened as a file (file://), the browser runs no module and lets WebGL use
  // no picture from disk, so 3D cannot start: say so, and how to open it
  // (SoWSam.bat at the top of the game's folder serves it on localhost).
  if (location.protocol === "file:" && !UI.map3d) UI.map3d = { ready: false, error: "파일로 직접 열면 브라우저가 막습니다. SoWSam.bat로 여세요" };
  UI.setMap3d = function (on) {
    // The other map opens over the land this one shows (the user's wish, 2026-12-05).
    const was3d = UI.map3dOn(), keep = state && !UI.panorama
      ? (was3d ? UI.map3d.center() : { x: view.x + view.w / 2, y: view.y + view.h / 2 }) : null;
    try { localStorage.setItem(MAP3D_KEY, on ? "1" : "0"); } catch (e) { /* not kept */ }
    if (UI.panorama) { // each map comes back from 전도 감상 first
      if (UI.map3d && UI.map3d.panorama) UI.map3d.panorama(false);
      UI.panorama = false;
      document.body.classList.remove("panorama");
      for (const x of both()) x.classList.remove("panorama");
    }
    const mini = $("#miniNav");
    if (mini) mini.remove();
    const map = $("#map");
    if (map) map.dataset.base = "";
    if (state) UI.renderAll();
    if (keep && UI.map3dOn() !== was3d) {
      if (UI.map3dOn()) UI.map3d.lookAt(keep.x, keep.y, false);
      else UI.centerOn(keep);
    }
  };

  // ---------- the small map in the corner ----------
  // The whole land at a glance (assets/map/mini.jpg), the cities in their
  // owners' colours, and a box for what the big map shows. A press or drag
  // on it moves the big map there. It folds away; the choice is remembered.
  const MINI_KEY = "sowsam.minimap";
  const miniOpen = () => { try { return localStorage.getItem(MINI_KEY) !== "0"; } catch (e) { return true; } };
  // The land the big map shows: its four corners (the 3D map's view is a
  // trapezoid, wider at the far side).
  function miniBox() {
    const box = $("#miniNav .view");
    if (!box) return;
    const q = UI.map3dOn() ? UI.map3d.footprint() : [[view.x, view.y], [view.x + view.w, view.y], [view.x + view.w, view.y + view.h], [view.x, view.y + view.h]];
    if (q) box.setAttribute("points", q.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(" "));
  }
  UI.miniBox = miniBox;
  function renderMini() {
    const T = S.MAP && S.MAP.terrain;
    let el = $("#miniNav");
    if (!T || !T.mini) { if (el) el.remove(); $("#mapWrap").classList.remove("has-mini"); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "miniNav";
      el.innerHTML = `<button class="fold" title="작은 지도 접기·펴기"></button>` +
        `<svg viewBox="0 0 ${T.w} ${T.h}" preserveAspectRatio="none"><image href="${T.mini}" x="0" y="0" width="${T.w}" height="${T.h}" preserveAspectRatio="none"/>` +
        `<g class="dots"></g><polygon class="view"/></svg>`;
      $("#mapWrap").appendChild(el);
      el.querySelector(".fold").addEventListener("click", () => {
        const open = el.classList.contains("folded");
        try { localStorage.setItem(MINI_KEY, open ? "1" : "0"); } catch (e) { /* ignore */ }
        foldMini(open);
      });
      const pic = el.querySelector("svg");
      let held = null;
      const go = (ev) => {
        const r = pic.getBoundingClientRect();
        const x = ((ev.clientX - r.left) / r.width) * T.w, y = ((ev.clientY - r.top) / r.height) * T.h;
        if (UI.map3dOn()) { UI.map3d.lookAt(x, y, false); return; }
        view.x = x - view.w / 2;
        view.y = y - view.h / 2;
        previewView();
      };
      pic.addEventListener("pointerdown", (ev) => { held = ev.pointerId; try { pic.setPointerCapture(ev.pointerId); } catch (e) { /* not a live pointer */ } go(ev); ev.stopPropagation(); });
      pic.addEventListener("pointermove", (ev) => { if (held === ev.pointerId) go(ev); });
      pic.addEventListener("pointerup", (ev) => { if (held === ev.pointerId) { held = null; if (!UI.map3dOn()) applyView(); } });
      foldMini(miniOpen());
    }
    UI.setHTML(el.querySelector(".dots"), S.cityList(state).map((c) =>
      `<circle cx="${c.x}" cy="${c.y}" r="${18 + (c.size || 1) * 5}" fill="${UI.forceColor(c.owner)}"/>`).join(""));
    miniBox();
  }
  function foldMini(open) {
    const el = $("#miniNav");
    el.classList.toggle("folded", !open);
    el.querySelector(".fold").textContent = open ? "▾ 접기" : "▴ 작은 지도";
    $("#mapWrap").classList.toggle("has-mini", open);
  }
  UI.renderMini = renderMini;
  UI.applyView = () => { if (UI.map3dOn()) UI.map3d.resize(); else applyView(); };
  UI.centerOn = function (c) {
    if (UI.map3dOn()) { UI.map3d.lookAt(c.x, c.y, true); return; }
    const r = mapRect();
    view.x = c.x - r.width / view.zoom / 2;
    view.y = c.y - r.height / view.zoom / 2;
    applyView();
  };
  function zoomAt(factor, cx, cy) {
    const r = mapRect();
    const T = S.MAP && S.MAP.terrain;
    if (T && !UI.panorama && factor < 1 && view.zoom <= minZoom(r) + 1e-6) { UI.panorama = true; applyView(); return; }
    if (UI.panorama) {
      if (factor <= 1) return;
      UI.panorama = false; // back in at the farthest zoom, centred where the wheel was
      const px = view.x + ((cx - r.left) / r.width) * view.w, py = view.y + ((cy - r.top) / r.height) * view.h;
      view.zoom = minZoom(r);
      view.x = px - r.width / view.zoom / 2;
      view.y = py - r.height / view.zoom / 2;
      applyView();
      return;
    }
    const px = view.x + ((cx - r.left) / r.width) * view.w;
    const py = view.y + ((cy - r.top) / r.height) * view.h;
    view.zoom = Math.min(Math.max(ZOOM.max, minZoom(r)), Math.max(minZoom(r), view.zoom * factor));
    view.x = px - ((cx - r.left) / r.width) * (r.width / view.zoom);
    view.y = py - ((cy - r.top) / r.height) * (r.height / view.zoom);
    previewView();
  }
  let drag = null;
  UI.dragged = false; // a click that ends a drag selects nothing
  UI.setupMapControls = function () {
    const svg = $("#map");
    svg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      zoomAt(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY);
    }, { passive: false });
    svg.addEventListener("pointerdown", (ev) => {
      drag = { sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, id: ev.pointerId };
      UI.dragged = false;
    });
    window.addEventListener("pointermove", (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
      if (!UI.dragged && Math.hypot(dx, dy) < 5) return;
      UI.dragged = true;
      if (UI.panorama) return; // the whole map is shown: nothing to drag
      view.x = drag.vx - dx / view.zoom;
      view.y = drag.vy - dy / view.zoom;
      previewView();
    });
    window.addEventListener("pointerup", () => {
      if (drag && UI.dragged) applyView();
      drag = null;
    });
    window.addEventListener("resize", () => state && UI.applyView());
  };

  // City icons by tier (1-5), each with a ruined form; the Han capital and an
  // emperor's court show the palace. Art: the author's sheet, see assets/CREDITS.md.
  // Icons cut from the sheet (tools/cut_assets.py): [width, height] in pixels.
  const CITY_ICONS = {
    c1: [150, 116], c2: [188, 155], c3: [186, 156], c4: [186, 169], c5: [187, 190], palace: [190, 188],
    c1_ruin: [163, 113], c2_ruin: [188, 160], c3_ruin: [185, 154], c4_ruin: [184, 137], c5_ruin: [184, 162], palace_ruin: [188, 165],
  };
  // 5안 and 6안 each have their own icons, from the author's sheets
  // (tools/cut_assets45.py): the classic game look in assets/map5/icons,
  // 6안's painted look in assets/map6/icons (6안 took 4안's place, 2026-12-06). Drawn a little smaller than
  // the first ones: these maps are true to the land, the plain is crowded.
  // Sizes: [width, height] as a castle about 215 wide, kept to each
  // picture's own proportions.
  const CITY_GEO = {
    5: {
      c1: [216, 144], c2: [216, 145], c3: [213, 156], c4: [213, 138], c5: [216, 144], palace: [216, 145],
      c1_ruin: [216, 143], c2_ruin: [213, 142], c3_ruin: [212, 148], c4_ruin: [213, 138], c5_ruin: [216, 144], palace_ruin: [213, 142],
    },
    6: {
      c1: [214, 141], c2: [221, 150], c3: [213, 146], c4: [213, 134], c5: [213, 141], palace: [216, 148],
      c1_ruin: [214, 141], c2_ruin: [219, 147], c3_ruin: [212, 132], c4_ruin: [212, 127], c5_ruin: [213, 128], palace_ruin: [217, 138],
    },
  };
  // 5안 and 6안 lie on the same land (true latitude and longitude, as 4안 did).
  const geoArt = () => S.MAP_ART === 5 || S.MAP_ART === 6;
  const inkIcons = geoArt; // the icons of the geographic maps (not the first painting's)
  // Their castles at 3/4 of the earlier 0.78 (the user's choice, 2026-12-05,
  // with the second sheets), passes at 1/2 of the earlier 2x, and these
  // passes mirrored left to right (the user's pick).
  const GEO_CITY = 0.78 * 0.75, GEO_PASS = 1;
  const MIRRORED = new Set(["igwolgwan", "mugwan", "hogwan", "tongguan", "myeonjukgwan", "hulao"]); // 호로관 too (2026-12-06)
  const mirrored = (f) => inkIcons() && f.kind === "pass" && f.built && MIRRORED.has(f.id);
  const cityIcons = () => (inkIcons() ? CITY_GEO[S.MAP_ART] : CITY_ICONS);
  // A glyph drawn about its place at the icons' scale (UI.iconK).
  const scaleAt = (p, k = UI.iconK) => (k === 1 ? "" : ` transform="translate(${p.x} ${p.y}) scale(${k}) translate(${-p.x} ${-p.y})"`);
  // 세력 깃발 (5안, 6안): a flag on a corner of the building, its cloth dyed the
  // owner's colour (a filter per force over the white cloth; the pole and the
  // ink outline stay as drawn). The pole stands at 6/140 of the picture.
  // why: the user's design, the white flag of their icon sheet as the banner.
  // As in 삼국지4 (the user's reference): a banner on a short pole (the
  // picture's pole cut to a stub) standing on the top of the icon.
  const FLAG = { w: 140, h: 132, pole: 6 / 140, size: 0.5, lean: 0 }; // size: x the building's height
  const tintId = (fid) => "tint-" + (fid || "none");
  function flagDefs() {
    const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
    const ids = Object.values(state.forces).filter((f) => f.alive).map((f) => f.id);
    return ids.map((fid) => {
      const [r, g, b] = hex(UI.forceColor(fid));
      return `<filter id="${tintId(fid)}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/></filter>`;
    }).join("");
  }
  // A flag whose pole foot is at (x, y), fh tall.
  const flagAt = (fid, x, y, fh) => {
    const fw = fh * FLAG.w / FLAG.h, left = x - fw * FLAG.pole, top = y - fh;
    // leaning to the right about the foot of its pole
    return `<g transform="rotate(${FLAG.lean} ${x} ${y})">` +
      `<image class="flag" href="assets/ui/flag_cloth.png" x="${left}" y="${top}" width="${fw}" height="${fh}" filter="url(#${tintId(fid)})"/>` +
      `<image class="flag" href="assets/ui/flag_pole.png" x="${left}" y="${top}" width="${fw}" height="${fh}"/></g>`;
  };
  // Where each painting puts some province names (the user's choice): [city
  // a, city b (the midpoint; or a alone; or a list of cities, their centre),
  // then dx, dy from it or from the centre]. A name is about 50 wide.
  const PROV_AT4 = {
    yong: [null, null, 0, -70], // above 우부풍
    jingbei: ["xincheng", "nanyang"],
    yu: ["runan", "jiujiang"],
    xu: ["donghai", "guangling"],
    yan: ["shanyang", "taishan"],
    qing: ["qiguo", "donglai"],
    ji: [null, null, 0, -35],
    you: [null, null, 80, 0], // clear of 광양
    yang: ["danyang", null, 0, 70], // below 단양
    jingnan: ["wuling", "lingling"],
    liang: ["wuwei", "jincheng", 50, 0], // a name's width to the right
    bing: ["xihe", "shangdang"],
    nanzhong: [["yuexi", "zangke", "yizhoujun"]], // 월수, 장가, 익주군
  };
  const iconDir = () => (inkIcons() ? `assets/map${S.MAP_ART}/icons/` : "assets/");
  // Walls this low are a ruin: 낙양 in 191, or a city battered down in a siege.
  S.ruined = (p) => !!p && p.wallMax > 0 && p.wall < Math.max(150, p.wallMax * 0.2);
  // The tier a city is drawn at: its size, raised by growth. Each 40,000
  // people over what a city of its size starts with count one tier, and
  // farmland and trade developed past 40% count up to 1.2 tiers more when
  // fully developed. Growth reaches tier 4 at most; tier 5 is for the great
  // cities from the start, and a city never falls below its size.
  S.cityGrowth = (c) => {
    const dev = (c.farm + c.trade) / (c.farmMax + c.tradeMax);
    return (c.pop - (40000 + c.size * 40000)) / 40000 + Math.max(0, dev - 0.4) / 0.6 * 1.2;
  };
  S.cityTier = (c) => (c.size >= 5 ? 5 : Math.max(c.size, Math.min(4, c.size + Math.floor(S.cityGrowth(c)))));
  function palace(c) {
    if (c.id === state.emperor && !(state.han && state.han.ended)) return true;
    return !!(c.owner && state.forces[c.owner].emperor && S.isCapital(state, c.id));
  }
  // The palace where an emperor sits, else the castle of the city's tier; in
  // ruins while the walls are down. 낙양, the Han capital burnt in 190, lies as
  // a ruined palace until its walls are rebuilt.
  function cityIcon(c) {
    const pal = palace(c);
    if (S.ruined(c)) return pal || c.id === "henan" ? "palace_ruin" : `c${S.cityTier(c)}_ruin`;
    return pal ? "palace" : `c${S.cityTier(c)}`;
  }

  // The layers of the map, bottom to top. Each is redrawn only when what it
  // shows has changed; cities and strongholds one at a time.
  const LAYERS = ["provLayer", "roadLayer", "fortLayer", "cityLayer", "marchLayer"];
  // Replace only the children of a layer whose markup changed.
  function setGlyphs(layer, list) {
    const old = layer.__list;
    if (!old || old.length !== list.length || layer.children.length !== list.length) {
      layer.innerHTML = list.join("");
    } else {
      for (let i = 0; i < list.length; i++) if (old[i] !== list[i]) layer.children[i].outerHTML = list[i];
    }
    layer.__list = list;
  }

  // Province names at the centre of their cities; some where the user set
  // them for each painting: between cities, or moved from the centre.
  UI.provinceNames = function (state) {
    const out = [];
    for (const [pid, pname] of Object.entries(S.PROVINCES)) {
      const cs = S.provinceCities(state, pid);
      if (!cs.length) continue;
      let x = cs.reduce((s, c) => s + c.x, 0) / cs.length, y = cs.reduce((s, c) => s + c.y, 0) / cs.length;
      const at = geoArt() && PROV_AT4[pid];
      if (at) {
        const [a, b, dx, dy] = at;
        const pts = (Array.isArray(a) ? a : [a, b]).map((id) => id && state.cities[id]).filter(Boolean);
        if (pts.length) { x = pts.reduce((s, c) => s + c.x, 0) / pts.length; y = pts.reduce((s, c) => s + c.y, 0) / pts.length; }
        x += dx || 0; y += dy || 0;
      }
      out.push({ id: pid, name: pname, x: Math.round(x), y: Math.round(y) });
    }
    return out;
  };

  UI.SEASON_FADE_MS = 2000; // css .terrain-fade
  UI.renderMap = function () {
    const on3d = UI.map3dOn();
    document.body.classList.toggle("map3d", on3d);
    if (on3d) { UI.map3d.renderMap(state); renderMini(); return; }
    const sel = UI.selected && S.place(state, UI.selected);
    const targets = new Set(sel && UI.mine(sel) ? S.attackTargets(state, sel.id).map((t) => t.id) : []);
    const M = S.MAP;
    // The painted terrain map when the map has one, else the drawn outline.
    const T = M.terrain;
    const map = $("#map"), baseSvg = $("#mapBase");
    map.classList.toggle("terrain", !!T);
    baseSvg.classList.toggle("terrain", !!T);
    // The sea and terrain picture are drawn once; only what changes is redrawn.
    // The picture follows the season (js/seasons.js S.seasonOf).
    const img = T && T.seasons && S.seasonOf ? T.seasons[S.seasonOf(state.month)] : T && T.image;
    if (T && T.seasons && !UI.__seasonPics) UI.__seasonPics = T.seasons.map((src) => { const i = new Image(); i.src = src; return i; }); // fetch all, so a change does not flash
    const baseKey = T ? "terrain" : "outline";
    if (map.dataset.base !== baseKey || !$("#cityLayer")) {
      const base = T
        ? `<rect class="sea" x="-2000" y="-2000" width="${T.w + 4000}" height="${T.h + 4000}"/>` +
          `<image class="terrain-img" href="${img}" x="0" y="0" width="${T.w}" height="${T.h}" preserveAspectRatio="none"/>` +
          (T.hi ? `<image class="terrain-hi" x="0" y="0" width="${T.w}" height="${T.h}" preserveAspectRatio="none" style="opacity:0"/>` : "")
        : `<rect class="sea" x="-2000" y="-2000" width="${S.MAP_SIZE.w + 4000}" height="${S.MAP_SIZE.h + 4000}"/>` +
          `<polygon class="land" points="${pts(M.land)}"/>` +
          M.islands.map((i) => `<polygon class="land" points="${pts(i)}"/>`).join("") +
          M.rivers.map((r) => `<polyline class="river" points="${pts(r)}"/>`).join("");
      baseSvg.innerHTML = base;
      baseSvg.__fadeTo = null;
      map.innerHTML = LAYERS.map((id) => `<g id="${id}"></g>`).join("");
      map.dataset.base = baseKey;
    }
    // A new season dissolves in: the new picture fades in over the old one,
    // which then takes its place.
    const pic = T && baseSvg.querySelector(".terrain-img");
    const want = pic && (baseSvg.__fadeTo || pic.getAttribute("href"));
    if (pic && want !== img) {
      const old = baseSvg.querySelector(".terrain-fade");
      if (old) { pic.setAttribute("href", old.getAttribute("href")); old.remove(); }
      const fade = pic.cloneNode();
      fade.setAttribute("class", "terrain-fade");
      fade.setAttribute("href", img);
      fade.style.opacity = "0";
      pic.after(fade);
      baseSvg.__fadeTo = img;
      const done = () => {
        if (!fade.isConnected) return;
        pic.setAttribute("href", img);
        fade.remove();
        baseSvg.__fadeTo = null;
      };
      getComputedStyle(fade).opacity; // take the 0 first, so the change to 1 is a transition
      fade.style.opacity = "1";
      fade.addEventListener("transitionend", done);
      setTimeout(done, UI.SEASON_FADE_MS + 500); // in case the transition never ends (hidden tab)
    }
    terrainDetail(); // the finer picture follows the season too
    let svg = UI.provinceNames(state).map((p) => `<text class="prov" x="${p.x}" y="${p.y}">${p.name}</text>`).join("");
    UI.setHTML($("#provLayer"), svg);
    renderMini();

    // The roads are not drawn (the user's choice): the place picked shows
    // arrows to the places next to it on the roads.
    svg = `<defs>` + ["", "-target", "-sea"].map((v) => `<marker id="nbHead${v}" class="nb-head${v}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 L2.5,5 Z"/></marker>`).join("") + `</defs>`;
    if (sel) {
      for (const b of S.links(state, sel.id)) {
        if (S.isPortLink(sel.id, b)) continue; // the waters between ports (the user's choice)
        const d = neighbourArrow(sel.id, b);
        if (!d) continue;
        const v = targets.has(b) ? "-target" : S.isSea(sel.id, b) ? "-sea" : "";
        svg += `<path class="nb-arrow${v}" d="${d}" marker-end="url(#nbHead${v})"/>`;
      }
    }
    // 거점: small points on the roads, named on hover; picking one shows its
    // roads. One an army last marched through in a foreign country carries
    // its flag; a camp on one is drawn with the strongholds (js/sites.js).
    for (const id of S.siteIds ? S.siteIds() : []) {
      if (state.forts && state.forts[id]) continue;
      const n = S.siteNode(id), flag = S.siteFlag && S.siteFlag(state, id);
      svg += `<g class="site-pt${id === UI.selected ? " sel" : ""}" data-city="${id}"><title>${n.name}${flag ? " · " + S.forceName(state, flag) : ""}</title>` +
        `<circle class="site-hit" cx="${n.x}" cy="${n.y}" r="9"/>` +
        (inkIcons() ? siteBuilding("village", n.x, n.y, flag)
          : `<circle class="site-dot" cx="${n.x}" cy="${n.y}" r="3"/>` + (flag ? pennant(flag, n.x, n.y, 13 * UI.iconK) : "")) + `</g>`;
    }
    UI.setHTML($("#roadLayer"), svg);

    if (geoArt()) {
      let defs = $("#flagDefs");
      if (!defs) { defs = document.createElementNS("http://www.w3.org/2000/svg", "defs"); defs.id = "flagDefs"; $("#map").prepend(defs); }
      const html = flagDefs();
      if (defs.__html !== html) { defs.innerHTML = html; defs.__html = html; }
    }
    setGlyphs($("#fortLayer"), Object.values(state.forts || {}).map((f) => (f.kind === "camp" ? campGlyph(f, targets) : fortGlyph(f, targets))));
    // The terrain picture packs the north China plain tightly, so icons shrink there.
    const k = T ? 0.72 : 1;
    setGlyphs($("#cityLayer"), S.cityList(state).map((c) => {
      const r = (6 + c.size * 1.5) * k;
      const icon = cityIcon(c), [iw, ih] = cityIcons()[icon];
      // The art already grows with the tier; bigger tiers are also drawn a little larger.
      const tier = icon.startsWith("palace") ? 5 : S.cityTier(c);
      const w = iw * 0.4 * (0.9 + tier * 0.04) * k * (inkIcons() ? GEO_CITY : 1), h = w * ih / iw; // twice the first size (the user's choice)
      const cls = ["city", c.id === UI.selected ? "sel" : "", targets.has(c.id) ? "target" : "", UI.home(c) ? "mine" : "", c.id === S.playerCity(state) ? "seat" : ""].join(" ");
      // The castle (and its banner) is drawn to the map's scale; its name and
      // numbers keep their size on screen, as the strongholds do.
      const foot = { x: c.x, y: c.y + h * 0.4 * UI.cityK };
      return `<g class="${cls}" data-city="${c.id}"><g${scaleAt(c, UI.cityK)}>` +
        `<circle class="ring" cx="${c.x}" cy="${c.y}" r="${2 * r + 4}"/>` +
        // the owner: a flag in 5안 and 6안 (below), a coloured ground under the castle otherwise
        (geoArt() ? "" : `<ellipse class="node" cx="${c.x}" cy="${c.y + h * 0.16}" rx="${w * 0.62}" ry="${w * 0.33}" fill="${UI.forceColor(c.owner)}"/>`) +
        // the banner behind the castle, its pole a little below the icon's topmost point
        (geoArt() && c.owner ? flagAt(c.owner, c.x, c.y - h * 0.48, h * FLAG.size) : "") +
        `<image class="icon" href="${iconDir()}cities/${icon}.png" x="${c.x - w / 2}" y="${c.y - h * 0.6}" width="${w}" height="${h}"/></g>` +
        // no numbers on the map: a place's troops are seen by opening it
        `<g${scaleAt(foot)}><text class="name" x="${c.x}" y="${foot.y + 9 * k}">${S.isCapital(state, c.id) ? "★" : ""}${c.name}</text></g></g>`;
    }));
    UI.renderMarches();
    if (!(drag && UI.dragged)) applyView();
  };

  // A small flag on a 거점 or camp, its foot at (x, y): the force's banner
  // in 5안 and 6안, a pennant of its colour otherwise.
  function pennant(fid, x, y, h) {
    if (geoArt()) return flagAt(fid, x, y, h);
    const w = h * 0.7;
    return `<path class="pennant" d="M${r1(x)},${r1(y)} V${r1(y - h)} L${r1(x + w)},${r1(y - h * 0.75)} L${r1(x)},${r1(y - h * 0.5)}" fill="${UI.forceColor(fid)}"/>`;
  }
  // A camp (진, js/sites.js): the camp picture in the village's place (5안
  // and 6안), else a tent; under its owner's flag.
  function campGlyph(f, targets) {
    const cls = ["fort camp", f.id === UI.selected ? "sel" : "", targets.has(f.id) ? "target" : "", UI.home(f) ? "mine" : ""].join(" ");
    const s = 8, x = f.x, y = f.y;
    if (inkIcons()) {
      const h = villageW() * UI.cityK * SITE_ICONS[S.MAP_ART].camp[1], foot = { x, y: y + h * 0.45 };
      return `<g class="${cls}" data-city="${f.id}"><circle class="site-hit" cx="${x}" cy="${y}" r="9"/>${siteBuilding("camp", x, y, f.owner)}` +
        `<g${scaleAt(foot)}><text class="name" x="${x}" y="${foot.y + 9}">${f.name} 진</text></g></g>`;
    }
    const tent = `<path class="tent" d="M${x - s},${y + 5} L${x},${y - 7} L${x + s},${y + 5} Z"/><path class="tent-door" d="M${x - 2.5},${y + 5} L${x},${y - 1} L${x + 2.5},${y + 5} Z"/>`;
    const foot = { x, y: y + 8 * UI.fortK };
    return `<g class="${cls}" data-city="${f.id}"><g${scaleAt(f, UI.fortK)}><circle class="ring" cx="${x}" cy="${y}" r="12"/>${tent}${f.owner ? pennant(f.owner, x + 1, y - 6, 13) : ""}</g>` +
      `<g${scaleAt(foot)}><text class="name" x="${x}" y="${foot.y + 9}">${f.name} 진</text></g></g>`;
  }
  // How far from a place's centre an arrow starts or ends: clear of its icon.
  function clearance(id) {
    if (state.cities[id]) return (inkIcons() ? 15 : 20) * UI.cityK;
    const f = state.forts && state.forts[id];
    if (f) return (f.kind === "pass" && f.built ? (inkIcons() ? 10 : 15) * UI.passK : f.kind === "port" ? 13 * UI.portK : 11 * UI.fortK);
    return 6 * UI.iconK;
  }
  // The arrow from a place to one next to it: a plain bow on the straight
  // line between them, as if thrown a little into the air, kept clear of
  // both ends. It bows to the north side of the line (the side a 3D arc
  // rises to), so arrows from one place fan out and do not cross.
  // why: the user's choice (2026-12-05); arrows along the road lines tangled.
  UI.ARROW_BOW = 0.22; // the control point's lift, of the length (a parabola's top is half that)
  function neighbourArrow(a, b) {
    const A = S.place(state, a), B = S.place(state, b);
    if (!A || !B) return null;
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy);
    if (len < 1) return null;
    let c0 = clearance(a), c1 = clearance(b) + 3 * UI.iconK;
    if (c0 + c1 > len * 0.7) { const f = (len * 0.7) / (c0 + c1); c0 *= f; c1 *= f; }
    const ux = dx / len, uy = dy / len;
    const x0 = A.x + ux * c0, y0 = A.y + uy * c0, x1 = B.x - ux * c1, y1 = B.y - uy * c1;
    let nx = uy, ny = -ux; // a normal; the one pointing north (up the screen)
    if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    const L = Math.hypot(x1 - x0, y1 - y0) * UI.ARROW_BOW;
    const cx = (x0 + x1) / 2 + nx * L, cy = (y0 + y1) / 2 + ny * L;
    return `M${r1(x0)},${r1(y0)} Q${r1(cx)},${r1(cy)} ${r1(x1)},${r1(y1)}`;
  }
  const r1 = (v) => Math.round(v * 10) / 10;

  // A stronghold on the map: a gatehouse for a pass, a walled square for a
  // fort. Unbuilt sites are drawn faintly.
  const FORT_ICONS = { pass: [28, 26], fort: [30, 22], port: [30, 22], site: [26, 15], fort_ruin: [26, 24] }; // display sizes
  const FORT_GEO = {
    5: { pass: [20.9, 15.8], pass_ruin: [23.7, 14.7], fort: [24, 17.5], fort_ruin: [23.7, 16.6], port: [28, 16.4], site: [24.5, 16.7] },
    6: { pass: [20.3, 17.3], pass_ruin: [20.1, 16.5], fort: [24, 16.7], fort_ruin: [23.6, 15.8], port: [21, 16.6], site: [23, 16.9] }, // passes as 4안's were; the port at 3/4 (the user's choice, 2026-12-06)
  };
  const fortIcons = () => (inkIcons() ? FORT_GEO[S.MAP_ART] : FORT_ICONS);
  // 마을 and 진 (5안 and 6안): every 거점 shows a village about a fifth of a
  // castle's width; a camp pitched there shows the camp picture at the same
  // size, in its place. why: the user's design (2026-12-05), with the
  // village and camp of their second icon sheets.
  // [width, height]: the pictures' proportions, for a width of 1.
  const SITE_ICONS = { 5: { village: [1, 0.63], camp: [1, 0.639] }, 6: { village: [1, 0.749], camp: [1, 0.781] } };
  const SITE_SHARE = 2 / 5; // first a fifth; twice that (the user's choice, 2026-12-05)
  // The width of a village or camp on the flat map, before UI.cityK: a share
  // of a tier-3 castle as first drawn (before GEO_CITY's 3/4; map3d.js x ICON.city).
  const villageW = () => 215 * 0.4 * (0.9 + 3 * 0.04) * 0.72 * 0.78 * SITE_SHARE;
  // The village (or camp) at (x, y): its picture, a ring for the pick, and
  // the flag over it.
  function siteBuilding(kind, x, y, fid) {
    const w = villageW() * UI.cityK, h = w * SITE_ICONS[S.MAP_ART][kind][1];
    return `<circle class="vring" cx="${x}" cy="${y}" r="${r1(w * 0.7)}"/>` +
      (fid ? flagAt(fid, x, y - h * 0.45, w * 0.9) : "") +
      `<image class="vicon" href="${iconDir()}sites/${kind}.png" x="${r1(x - w / 2)}" y="${r1(y - h * 0.6)}" width="${r1(w)}" height="${r1(h)}"/>`;
  }
  function fortGlyph(f, targets) {
    const cls = ["fort", f.built ? "" : "site", f.id === UI.selected ? "sel" : "", targets.has(f.id) ? "target" : "", UI.home(f) ? "mine" : ""].join(" ");
    const icon = !f.built ? "site" : S.ruined(f) ? (inkIcons() && f.kind === "pass" ? "pass_ruin" : "fort_ruin") : f.kind;
    const big = f.kind === "pass" && f.built ? (inkIcons() ? GEO_PASS : 1.5) : 1; // passes drawn larger with the classic icons (the user's choice: 1.5x)
    const [iw, ih] = fortIcons()[icon].map((v) => v * big);
    const shape = (f.built && !geoArt() ? `<ellipse class="fnode" cx="${f.x}" cy="${f.y + ih * 0.16}" rx="${iw * 0.6}" ry="${iw * 0.3}" fill="${UI.forceColor(f.owner)}"/>` : "") +
      (geoArt() && f.built && f.owner ? flagAt(f.owner, f.x, f.y - ih * 0.48, (ih / big) * FLAG.size * ({ fort: 1, port: 1.5 }[f.kind] || 2)) : "") +
      `<image class="ficon" href="${iconDir()}${icon === "port" ? "cities" : "forts"}/${icon}.png"${mirrored(f) ? ` transform="translate(${2 * f.x} 0) scale(-1 1)"` : ""} x="${f.x - iw / 2}" y="${f.y - ih * 0.6}" width="${iw}" height="${ih}"/>`;
    const label = f.built ? `${f.name}` : f.building ? `${f.name} (공사 중)` : `${f.name} (터)`;
    const kf = f.kind === "port" ? UI.portK : f.kind === "pass" ? UI.passK : UI.fortK, foot = { x: f.x, y: f.y + ih * 0.42 * kf };
    return `<g class="${cls}" data-city="${f.id}"><g${scaleAt(f, kf)}><circle class="ring" cx="${f.x}" cy="${f.y}" r="${13 * big}"/>${shape}</g>` +
      `<g${scaleAt(foot)}><text class="name" x="${f.x}" y="${foot.y + 9}">${label}</text></g>` +
      `</g>`;
  }

  // What the 3D map (js/ui/map3d.js) draws the same way as this one.
  UI.mapLook = {
    geoArt, inkIcons, iconDir, cityIcon, cityIcons, FLAG, palace, SITE_ICONS, villageW, GEO_CITY, GEO_PASS, mirrored,
    fortIcon: (f) => (!f.built ? "site" : S.ruined(f) ? (inkIcons() && f.kind === "pass" ? "pass_ruin" : "fort_ruin") : f.kind),
    fortIcons,
    fortLabel: (f) => (f.built ? `${f.name}` : f.building ? `${f.name} (공사 중)` : `${f.name} (터)`),
    seasonPic: () => { const T = S.MAP && S.MAP.terrain; return T && T.seasons && S.seasonOf && state ? T.seasons[S.seasonOf(state.month)] : T && T.image; },
    seasonHi: () => { const T = S.MAP && S.MAP.terrain; return T && T.hi && state ? T.hi[S.seasonOf ? S.seasonOf(state.month) : 1] : null; },
    // What the loading window fetches before the title (js/ui/menu.js): the
    // painting of every season (the close 4096 ones come when first wanted)
    // and every building and flag picture of the chosen look.
    seasonPics: () => { const T = (S.MAP || S.MAPS.main).terrain; return T ? T.seasons || [T.image] : []; },
    icons: () => {
      const d = iconDir(), ink = inkIcons();
      return [
        ...Object.keys(cityIcons()).map((k) => `${d}cities/${k}.png`), `${d}cities/port.png`,
        ...Object.keys(fortIcons()).filter((k) => k !== "port").map((k) => `${d}forts/${k}.png`),
        ...(ink ? Object.keys(SITE_ICONS[S.MAP_ART]).map((k) => `${d}sites/${k}.png`) : []),
        "assets/ui/flag_cloth.png", "assets/ui/flag_pole.png",
      ];
    },
  };
  // The loading window's pictures, kept so the flat map's season change does not flash.
  UI.keepSeasonPics = (imgs) => { UI.__seasonPics = imgs; };

  UI.battleTitle = function (b) {
    const where = S.placeName(state, b.place);
    if (b.kind === "siege") return `${where} ${b.landing ? "상륙전" : "공방전"}`;
    return `${where} 앞 야전`;
  };

  // Armies, convoys and travelling officers on the roads. Our own marches and
  // enemy armies heading for our cities show their route ahead.
  const TOKEN = {
    foot: "M-11 8h22v-10h-6v-7h-10v7h-6z", footLit: "M-4 -8h8M-10 -1h4M6 -1h4",
    engine: "M-13 8h26v-8h-4v-5h-5v-4h-8v4h-5v5h-4z", engineLit: "M-3 -8h6M-8 -4h3M5 -4h3M-12 1h3M9 1h3",
    horse: "M12 0l-19 -9l5 9l-5 9z",
  };
  UI.renderMarches = function (frac) {
    if (UI.map3dOn()) { UI.map3d.renderMarches(state, frac); return; }
    const layer = $("#marchLayer");
    if (!layer || !state) return;
    const me = state.playerForce;
    const at = (n) => Math.round(n * 10) / 10;
    let svg = "";
    for (const m of state.marches || []) {
      if (m.kind === "build") continue;
      if (me && !S.seenBy(state, m, me)) continue; // not yet heard of (js/war.js)
      const p = S.marchPos(state, m, frac);
      const x = at(p.x), y = at(p.y);
      const dest = S.place(state, m.target);
      const threat = !!me && m.kind === "army" && dest.owner === me && m.force !== me;
      const color = UI.forceColor(m.force);
      if (m.force === me || threat) {
        svg += `<line class="mroute${threat ? " threat" : ""}" x1="${x}" y1="${y}" x2="${dest.x}" y2="${dest.y}"/>`;
      }
      const left = S.daysLeft(state, m);
      const tip = `${S.forceName(state, m.force)} ${m.kind === "army" ? "군단" : m.kind === "sortie" ? "요격" : m.kind === "return" ? "귀환" : m.kind === "wounded" ? "부상병" : "이동"} → ${dest.name}` +
        `${m.troops ? ` · ${m.unit ? S.unitName(m.unit) : "병사"} ${m.troops}` : ""}${m.wounded && m.wounded.n ? ` · 부상병 ${m.wounded.n}` : ""} · ${left}일 남음`;
      if (m.kind === "army" || m.kind === "sortie" || (m.kind === "return" && m.troops)) {
        // A token in the force's colour: 凸 for an army on foot, an arrowhead
        // pointing down the road for horsemen, a broad block for one hauling
        // siege engines. The number of men rides below it.
        const kind = m.speed === "cavalry" ? "horse" : m.speed === "siege" ? "engine" : "foot";
        const deg = Math.round(Math.atan2(dest.y - y, dest.x - x) * 180 / Math.PI);
        svg += `<g class="march army ${kind}${threat ? " threat" : ""}" transform="translate(${x} ${y}) scale(${UI.iconK})"><title>${tip}</title>` +
          `<ellipse class="shade" cx="1" cy="9" rx="13" ry="4"/>` +
          (kind === "horse" ? `<path class="tok" transform="rotate(${deg})" d="${TOKEN.horse}" fill="${color}"/>`
            : `<path class="tok" d="${TOKEN[kind]}" fill="${color}"/><path class="lit" d="${TOKEN[kind + "Lit"]}"/>`) +
          `<text y="19">${UI.fmt(m.troops)}</text></g>`;
      } else {
        svg += `<g class="march"><title>${tip}</title><path class="tok" d="M${x} ${at(y - 6)}l6 6l-6 6l-6-6z" fill="${color}"/></g>`;
      }
    }
    for (const b of state.battles || []) {
      const mineB = b.att.force === me || b.def.force === me;
      svg += `<g class="battle${mineB ? " mineb" : ""}"><title>${UI.battleTitle(b)} · ${b.day}일째</title>` +
        `<circle cx="${b.x}" cy="${b.y - 14}" r="11"/><text x="${b.x}" y="${b.y - 10}">⚔</text></g>`;
    }
    UI.setHTML(layer, svg);
  };
})(globalThis.SAM = globalThis.SAM || {});
