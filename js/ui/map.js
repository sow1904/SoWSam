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
  // How much of their on-screen size each kind keeps (keep 1: all of it,
  // 0: drawn to the map's scale): names, ports and armies most; passes and
  // forts less; castles least, so they grow as the map comes closer.
  const ICON = { keep: 0.8, ref: 1, min: 0.35, max: 1.15 };
  // At the closest zoom (3.5) forts stand about twice and ports one and a
  // half times as large on screen as they first did (the user's choice).
  const FORT = { keep: 0.05, min: 0.9, max: 1.15 };
  const PASS = { keep: 0.6, min: 0.45, max: 1.15 }; // passes are drawn twice as large already
  const PORT = { keep: 0.48, min: 0.5, max: 1.15 };
  const CITY = { keep: 0.3, min: 0.6, max: 1 };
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
    const k = r2(iconKOf(view.zoom)), kf = r2(kOf(view.zoom, FORT)), kc = r2(kOf(view.zoom, CITY)), kp = r2(kOf(view.zoom, PORT)), ka = r2(kOf(view.zoom, PASS));
    svg.style.setProperty("--k", k); // lines (css/style.css)
    if (k !== UI.iconK || kf !== UI.fortK || kc !== UI.cityK || kp !== UI.portK || ka !== UI.passK) {
      UI.iconK = k; UI.fortK = kf; UI.cityK = kc; UI.portK = kp; UI.passK = ka;
      if (state) requestAnimationFrame(() => UI.renderMap());
    }
  }

  // ---------- the finer picture for a close zoom ----------
  // A painting with a 4096 copy (T.hi, 5안) shows it over the 2048 once the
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
  // 4안 (ink and colour) by default; 5안 and 2안 (classic-game looks) are choices in 시스템.
  try { const n = +localStorage.getItem(ART_KEY); S.setMapArt(n === 2 || n === 5 ? n : 4); } catch (e) { S.setMapArt(4); }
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

  // ---------- the small map in the corner ----------
  // The whole land at a glance (assets/map/mini.jpg), the cities in their
  // owners' colours, and a box for what the big map shows. A press or drag
  // on it moves the big map there. It folds away; the choice is remembered.
  const MINI_KEY = "sowsam.minimap";
  const miniOpen = () => { try { return localStorage.getItem(MINI_KEY) !== "0"; } catch (e) { return true; } };
  function miniBox() {
    const box = $("#miniNav .view");
    if (!box) return;
    box.setAttribute("x", view.x); box.setAttribute("y", view.y);
    box.setAttribute("width", view.w); box.setAttribute("height", view.h);
  }
  function renderMini() {
    const T = S.MAP && S.MAP.terrain;
    let el = $("#miniNav");
    if (!T || !T.mini) { if (el) el.remove(); $("#mapWrap").classList.remove("has-mini"); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "miniNav";
      el.innerHTML = `<button class="fold" title="작은 지도 접기·펴기"></button>` +
        `<svg viewBox="0 0 ${T.w} ${T.h}" preserveAspectRatio="none"><image href="${T.mini}" x="0" y="0" width="${T.w}" height="${T.h}" preserveAspectRatio="none"/>` +
        `<g class="dots"></g><rect class="view"/></svg>`;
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
        view.x = x - view.w / 2;
        view.y = y - view.h / 2;
        previewView();
      };
      pic.addEventListener("pointerdown", (ev) => { held = ev.pointerId; try { pic.setPointerCapture(ev.pointerId); } catch (e) { /* not a live pointer */ } go(ev); ev.stopPropagation(); });
      pic.addEventListener("pointermove", (ev) => { if (held === ev.pointerId) go(ev); });
      pic.addEventListener("pointerup", (ev) => { if (held === ev.pointerId) { held = null; applyView(); } });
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
  UI.applyView = applyView;
  UI.centerOn = function (c) {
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
    window.addEventListener("resize", () => state && applyView());
  };

  // City icons by tier (1-5), each with a ruined form; the Han capital and an
  // emperor's court show the palace. Art: the author's sheet, see assets/CREDITS.md.
  // Icons cut from the sheet (tools/cut_assets.py): [width, height] in pixels.
  const CITY_ICONS = {
    c1: [150, 116], c2: [188, 155], c3: [186, 156], c4: [186, 169], c5: [187, 190], palace: [190, 188],
    c1_ruin: [163, 113], c2_ruin: [188, 160], c3_ruin: [185, 154], c4_ruin: [184, 137], c5_ruin: [184, 162], palace_ruin: [188, 165],
  };
  // The fourth painting has its own icons (tools/cut_assets4.py), drawn a
  // little smaller: its map is true to the land, the plain is crowded.
  const CITY_ICONS4 = {
    c1: [215, 157], c2: [215, 176], c3: [215, 176], c4: [215, 190], c5: [215, 189], palace: [220, 186],
    c1_ruin: [215, 157], c2_ruin: [215, 165], c3_ruin: [215, 164], c4_ruin: [215, 177], c5_ruin: [218, 189], palace_ruin: [215, 187],
  };
  const art4 = () => S.MAP_ART === 4 || S.MAP_ART === 5; // 5안 lies on 4안's land and takes its icons, flags and names
  // A glyph drawn about its place at the icons' scale (UI.iconK).
  const scaleAt = (p, k = UI.iconK) => (k === 1 ? "" : ` transform="translate(${p.x} ${p.y}) scale(${k}) translate(${-p.x} ${-p.y})"`);
  // 세력 깃발 (4안): a flag on a corner of the building, its cloth dyed the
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
      `<image class="flag" href="assets/map4/icons/ui/flag_cloth.png" x="${left}" y="${top}" width="${fw}" height="${fh}" filter="url(#${tintId(fid)})"/>` +
      `<image class="flag" href="assets/map4/icons/ui/flag_pole.png" x="${left}" y="${top}" width="${fw}" height="${fh}"/></g>`;
  };
  // Where each painting puts some province names (the user's choice): [city
  // a, city b (the midpoint; or a alone; or a list of cities, their centre),
  // then dx, dy from it or from the centre]. A name is about 50 wide.
  const PROV_AT2 = {
    liang: ["wuwei", null, 0, -70], // above 무위
    yong: ["youfufeng", null, 0, -70], // above 우부풍
    nanzhong: ["zangke", "yizhoujun"],
    jingnan: ["wuling", "lingling"],
    jingbei: ["nanyang", "xincheng"], // 남양 and 상용
    sili: ["hongnong", null, 0, 70], // below 홍농
    bing: ["xihe", "yanmen"],
    you: ["guangyang", "bohai"],
    ji: ["pingyuan", "weijun"], // 평원 and 업
    qing: ["qiguo", "donglai"],
    xu: ["donghai", "guangling"],
    yu: ["runan", "jiujiang"],
    yan: ["taishan", "shanyang"],
    yang: ["danyang", null, 0, 70], // below 단양
    jiao: [null, null, -40, 40], // a little down and to the left
  };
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
  const iconDir = () => (art4() ? "assets/map4/icons/" : "assets/");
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

  UI.SEASON_FADE_MS = 2000; // css .terrain-fade
  UI.renderMap = function () {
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
    // Province names at the centre of their cities; some where the user set
    // them for each painting: between cities, or moved from the centre.
    let svg = "";
    for (const [pid, pname] of Object.entries(S.PROVINCES)) {
      const cs = S.provinceCities(state, pid);
      if (!cs.length) continue;
      let x = cs.reduce((s, c) => s + c.x, 0) / cs.length, y = cs.reduce((s, c) => s + c.y, 0) / cs.length;
      const at = (art4() ? PROV_AT4 : PROV_AT2)[pid];
      if (at) {
        const [a, b, dx, dy] = at;
        const pts = (Array.isArray(a) ? a : [a, b]).map((id) => id && state.cities[id]).filter(Boolean);
        if (pts.length) { x = pts.reduce((s, c) => s + c.x, 0) / pts.length; y = pts.reduce((s, c) => s + c.y, 0) / pts.length; }
        x += dx || 0; y += dy || 0;
      }
      svg += `<text class="prov" x="${Math.round(x)}" y="${Math.round(y)}">${pname}</text>`;
    }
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
        `<circle class="site-hit" cx="${n.x}" cy="${n.y}" r="9"/><circle class="site-dot" cx="${n.x}" cy="${n.y}" r="3"/>` +
        (flag ? pennant(flag, n.x, n.y, 13 * UI.iconK) : "") + `</g>`;
    }
    UI.setHTML($("#roadLayer"), svg);

    if (art4()) {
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
      const icon = cityIcon(c), [iw, ih] = (art4() ? CITY_ICONS4 : CITY_ICONS)[icon];
      // The art already grows with the tier; bigger tiers are also drawn a little larger.
      const tier = icon.startsWith("palace") ? 5 : S.cityTier(c);
      const w = iw * 0.4 * (0.9 + tier * 0.04) * k * (art4() ? 0.78 : 1), h = w * ih / iw; // twice the first size (the user's choice)
      const cls = ["city", c.id === UI.selected ? "sel" : "", targets.has(c.id) ? "target" : "", UI.home(c) ? "mine" : "", c.id === S.playerCity(state) ? "seat" : ""].join(" ");
      // The castle (and its banner) is drawn to the map's scale; its name and
      // numbers keep their size on screen, as the strongholds do.
      const foot = { x: c.x, y: c.y + h * 0.4 * UI.cityK };
      return `<g class="${cls}" data-city="${c.id}"><g${scaleAt(c, UI.cityK)}>` +
        `<circle class="ring" cx="${c.x}" cy="${c.y}" r="${2 * r + 4}"/>` +
        // the owner: a flag in 4안 (below), a coloured ground under the castle otherwise
        (art4() ? "" : `<ellipse class="node" cx="${c.x}" cy="${c.y + h * 0.16}" rx="${w * 0.62}" ry="${w * 0.33}" fill="${UI.forceColor(c.owner)}"/>`) +
        // the banner behind the castle, its pole a little below the icon's topmost point
        (art4() && c.owner ? flagAt(c.owner, c.x, c.y - h * 0.48, h * FLAG.size) : "") +
        `<image class="icon" href="${iconDir()}cities/${icon}.png" x="${c.x - w / 2}" y="${c.y - h * 0.6}" width="${w}" height="${h}"/></g>` +
        // no numbers on the map: a place's troops are seen by opening it
        `<g${scaleAt(foot)}><text class="name" x="${c.x}" y="${foot.y + 9 * k}">${S.isCapital(state, c.id) ? "★" : ""}${c.name}</text></g></g>`;
    }));
    UI.renderMarches();
    if (!(drag && UI.dragged)) applyView();
  };

  // A small flag on a 거점 or camp, its foot at (x, y): the force's banner
  // in 4안, a pennant of its colour otherwise.
  function pennant(fid, x, y, h) {
    if (art4()) return flagAt(fid, x, y, h);
    const w = h * 0.7;
    return `<path class="pennant" d="M${r1(x)},${r1(y)} V${r1(y - h)} L${r1(x + w)},${r1(y - h * 0.75)} L${r1(x)},${r1(y - h * 0.5)}" fill="${UI.forceColor(fid)}"/>`;
  }
  // A camp (진, js/sites.js): a tent under its owner's flag.
  function campGlyph(f, targets) {
    const cls = ["fort camp", f.id === UI.selected ? "sel" : "", targets.has(f.id) ? "target" : "", UI.home(f) ? "mine" : ""].join(" ");
    const s = 8, x = f.x, y = f.y;
    const tent = `<path class="tent" d="M${x - s},${y + 5} L${x},${y - 7} L${x + s},${y + 5} Z"/><path class="tent-door" d="M${x - 2.5},${y + 5} L${x},${y - 1} L${x + 2.5},${y + 5} Z"/>`;
    const foot = { x, y: y + 8 * UI.fortK };
    return `<g class="${cls}" data-city="${f.id}"><g${scaleAt(f, UI.fortK)}><circle class="ring" cx="${x}" cy="${y}" r="12"/>${tent}${f.owner ? pennant(f.owner, x + 1, y - 6, 13) : ""}</g>` +
      `<g${scaleAt(foot)}><text class="name" x="${x}" y="${foot.y + 9}">${f.name} 진</text></g></g>`;
  }
  // How far from a place's centre an arrow starts or ends: clear of its icon.
  function clearance(id) {
    if (state.cities[id]) return 20 * UI.cityK;
    const f = state.forts && state.forts[id];
    if (f) return (f.kind === "pass" && f.built ? (art4() ? 18 : 15) * UI.passK : f.kind === "port" ? 13 * UI.portK : 11 * UI.fortK);
    return 6 * UI.iconK;
  }
  // The arrow from a place to one next to it: the road's line, its small
  // bends taken out and drawn as one smooth curve, kept clear of both ends.
  // A straight road gets a slight bow, so it reads as an arrow and two
  // arrows on one line part.
  function neighbourArrow(a, b) {
    const A = S.place(state, a), B = S.place(state, b);
    if (!A || !B) return null;
    const grid = S.MAP.grid && S.MAP.grid.links[S.roadKey(a, b)];
    let pts = grid ? S.roadLine(state, a, b) : [[A.x, A.y], [B.x, B.y]];
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    if (len < 1) return null;
    pts = simplify(pts, Math.max(4, len * 0.06));
    if (pts.length === 2) {
      const [x0, y0] = pts[0], [x1, y1] = pts[1], bow = 0.12;
      pts = [pts[0], [(x0 + x1) / 2 - (y1 - y0) * bow, (y0 + y1) / 2 + (x1 - x0) * bow], pts[1]];
    }
    pts = trim(pts, clearance(a), clearance(b) + 3 * UI.iconK);
    if (!pts) return null;
    // Catmull-Rom through the points, as cubic Béziers.
    const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      d += ` C${r1(p1[0] + (p2[0] - p0[0]) / 6)},${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)},${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])},${r1(p2[1])}`;
    }
    return d;
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  // Douglas-Peucker: drop the bends smaller than tol.
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
    const L = Math.hypot(x1 - x0, y1 - y0) || 1;
    let far = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((x1 - x0) * (y0 - pts[i][1]) - (x0 - pts[i][0]) * (y1 - y0)) / L;
      if (d > far) { far = d; at = i; }
    }
    if (far <= tol) return [pts[0], pts[pts.length - 1]];
    return simplify(pts.slice(0, at + 1), tol).slice(0, -1).concat(simplify(pts.slice(at), tol));
  }
  // The line with a length cut off each end (less when the line is short).
  function trim(pts, c0, c1) {
    const seg = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
    if (total < 1) return null;
    if (c0 + c1 > total * 0.7) { const f = (total * 0.7) / (c0 + c1); c0 *= f; c1 *= f; }
    const at = (want) => {
      for (let i = 1; i < pts.length; i++) {
        if (want <= seg[i - 1] || i === pts.length - 1) {
          const g = seg[i - 1] ? Math.min(1, want / seg[i - 1]) : 0;
          return { i, p: [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * g, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * g] };
        }
        want -= seg[i - 1];
      }
    };
    const s = at(c0), e = at(total - c1);
    return [s.p, ...pts.slice(s.i, e.i), e.p];
  }

  // A stronghold on the map: a gatehouse for a pass, a walled square for a
  // fort. Unbuilt sites are drawn faintly.
  const FORT_ICONS = { pass: [28, 26], fort: [30, 22], port: [30, 22], site: [26, 15], fort_ruin: [26, 24] }; // display sizes
  const FORT_ICONS4 = { pass: [24, 21], pass_ruin: [24, 20], fort: [24, 20], fort_ruin: [24, 22], port: [28, 20], site: [24, 17] };
  function fortGlyph(f, targets) {
    const cls = ["fort", f.built ? "" : "site", f.id === UI.selected ? "sel" : "", targets.has(f.id) ? "target" : "", UI.home(f) ? "mine" : ""].join(" ");
    const icon = !f.built ? "site" : S.ruined(f) ? (art4() && f.kind === "pass" ? "pass_ruin" : "fort_ruin") : f.kind;
    const big = f.kind === "pass" && f.built ? (art4() ? 2 : 1.5) : 1; // passes drawn larger (the user's choice: 2x in 4안, 1.5x in 2안)
    const [iw, ih] = (art4() ? FORT_ICONS4 : FORT_ICONS)[icon].map((v) => v * big);
    const shape = (f.built && !art4() ? `<ellipse class="fnode" cx="${f.x}" cy="${f.y + ih * 0.16}" rx="${iw * 0.6}" ry="${iw * 0.3}" fill="${UI.forceColor(f.owner)}"/>` : "") +
      (art4() && f.built && f.owner ? flagAt(f.owner, f.x, f.y - ih * 0.48, (ih / big) * FLAG.size * ({ fort: 1, port: 1.5 }[f.kind] || 2)) : "") +
      `<image class="ficon" href="${iconDir()}${icon === "port" ? "cities" : "forts"}/${icon}.png" x="${f.x - iw / 2}" y="${f.y - ih * 0.6}" width="${iw}" height="${ih}"/>`;
    const label = f.built ? `${f.name}` : f.building ? `${f.name} (공사 중)` : `${f.name} (터)`;
    const kf = f.kind === "port" ? UI.portK : f.kind === "pass" ? UI.passK : UI.fortK, foot = { x: f.x, y: f.y + ih * 0.42 * kf };
    return `<g class="${cls}" data-city="${f.id}"><g${scaleAt(f, kf)}><circle class="ring" cx="${f.x}" cy="${f.y}" r="${13 * big}"/>${shape}</g>` +
      `<g${scaleAt(foot)}><text class="name" x="${f.x}" y="${foot.y + 9}">${label}</text></g>` +
      `</g>`;
  }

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
