// 거점 in the game (C안 step 3) and the price of passing enemy places by
// (step 5). The 거점 are the points of the terrain grid's roads that are not
// cities or strongholds (js/gridgame.js).
//
// Flags (깃발): a 거점 belongs to no one until an army marches through it in
// a foreign country (the country of a city, js/gridgame.js); it then carries
// that army's flag. A march through its own (or an ally's) country takes
// such flags down, and so does a change of hands of the country's city.
// The holder of a flag takes the 거점's yield (S.SITE_YIELD).
//
// Camps (진, 야전 주둔군): a temporary stronghold on a 거점, the only place
// one can be pitched. A convoy (수송) to an empty 거점 pitches one there; an
// army struck from the flank on its way pitches one where it stands. A camp
// blocks the road like a stronghold: an enemy must take it or go round. It
// has a low stockade, eats from the nearest own city within S.CAMP.reach
// days by road, and is gone once no soldier or officer is left in it.
// why: the user's design (2026-11-30): a camp at a chosen point that becomes
// a temporary blocking stronghold; no battles in the open field.
//
// Passing enemy places by (우회의 대가): a city or stronghold next to the
// road an army takes can strike it (S.BYPASS):
//  - 측면 출격: as the army passes a 거점 next to it, the place may sortie
//    onto it. The army entrenches there (a camp) and holds it as a siege; the
//    sortie goes home after S.CAMP.flankDays at most, and the army marches on.
//  - 보급로 습격: while the army besieges its target, the places it passed by
//    raid the road its food comes by (the merged design: sorties go for the
//    supply line).
//  - 퇴로: an army that fails falls back past them and loses more men.
// The computer pitches camps of its own on the open roads into its land
// (S.campAI).
// Each grows with the place's garrison against the army and falls off with
// its distance from the road. The computer weighs them before it marches
// (S.bypassRisk, js/war.js judgeWay), so it may still go round a weak place.
// why: the user's design (2026-11-28): all three, scaled by the garrison
// left behind and the distance, tuned so that going round still happens.
(function (S) {
  S.CAMP = {
    wall: 300, // the stockade (a city's wall is 1000 or more)
    reach: 15, // days by road from an own city that feeds a camp
    flankDays: 12, // the longest a flank sortie keeps at a camp
  };
  S.BYPASS = {
    near: 50, far: 200, // km from the road: full weight at near, none at far
    share: 0.3, // of its garrison a place sends out (S.SORTIE.share)
    flankMul: 4, // a passing army is a better mark than a siege camp: x the day's sortie chance
    flankMax: 60, // %, at most
    flankMin: 0.4, flankMinField: 0.25, // the sortie must be at least this share of the army (led by a 야전 officer: less)
    raid: 0.3, // x the raiders' chance to cut a line (S.raidChance) a day
    retreat: 0.15, // share of a retreating army lost to a place as strong as it
    retreatMax: 0.3,
    risk: 0.5, max: 0.6, // how the computer weighs it (S.bypassRisk)
  };
  const clamp = S.clamp;
  const gridOn = () => !!(S.MAP && S.MAP.grid);

  // ---------- who may strike whom ----------
  const hostile = (state, fid, owner) => !!owner && owner !== fid && !S.allied(state, fid, owner) && !(S.truceLeft && S.truceLeft(state, fid, owner));
  const weight = (km) => clamp((S.BYPASS.far - km) / (S.BYPASS.far - S.BYPASS.near), 0, 1);
  // The enemy cities and manned strongholds (camps among them) next to the
  // inner places of a path (one road away), with how near they come: [{id,
  // km, w, at}] (at: the first index of the path they lie next to). skip:
  // ids left out (the target).
  S.flankPlaces = function (state, path, fid, skip) {
    const out = new Map();
    if (!gridOn() || !path) return [];
    for (let i = 1; i < path.length - 1; i++) {
      for (const n of S.links(state, path[i])) {
        if (path.includes(n) || (skip && skip.includes(n))) continue;
        if (S.isPortLink(path[i], n)) continue; // over the water: the fleets' own rule (S.runIntercepts)
        const p = S.place(state, n);
        if (!p || !hostile(state, fid, p.owner) || !(p.troops > 0)) continue;
        if (!state.cities[n] && !state.forts[n]) continue;
        const km = S.legKm(state, path[i], n), w = weight(km);
        if (w <= 0) continue;
        const was = out.get(n);
        if (!was || w > was.w) out.set(n, { id: n, km, w, at: was ? was.at : i });
      }
    }
    return [...out.values()];
  };
  // What passing them by is likely to cost a march of men from fid (as the
  // computer sees their garrisons): a share of the army, 0 to S.BYPASS.max.
  S.bypassRisk = function (state, way, fid, men) {
    if (!way || !way.path || !(men > 0)) return 0;
    let r = 0;
    for (const P of S.flankPlaces(state, way.path, fid, [way.id])) {
      const p = S.place(state, P.id);
      const seen = S.seenTroops ? S.seenTroops(state, fid, p) : p.troops;
      r += P.w * Math.min(1, (seen * S.BYPASS.share) / men);
    }
    return Math.min(S.BYPASS.max, r * S.BYPASS.risk);
  };

  // ---------- flags ----------
  S.siteFlag = (state, id) => {
    const f = state.forts && state.forts[id];
    if (f && f.kind === "camp") return f.owner || null;
    return (state.siteFlags && state.siteFlags[id]) || null;
  };
  function flagPass(state, id, fid) {
    if (!S.isSite(id) || (state.forts && state.forts[id])) return;
    const flags = (state.siteFlags = state.siteFlags || {});
    const home = state.cities[S.countryOf(id)];
    if (home && (home.owner === fid || (home.owner && S.allied(state, fid, home.owner)))) delete flags[id];
    else flags[id] = fid;
  }
  // A city that changed hands takes down the flags in its country.
  function flagsFollowCities(state) {
    const seen = (state.siteSeen = state.siteSeen || {});
    const flags = state.siteFlags || {};
    let changed = null;
    for (const c of Object.values(state.cities)) {
      if (seen[c.id] === undefined) { seen[c.id] = c.owner; continue; }
      if (seen[c.id] !== c.owner) { seen[c.id] = c.owner; (changed = changed || new Set()).add(c.id); }
    }
    if (!changed) return;
    for (const id of Object.keys(flags)) if (changed.has(S.countryOf(id))) delete flags[id];
  }

  // ---------- pressure (압박) ----------
  // A hostile flag on a 거점 of a city's country squeezes that city: its
  // order sinks, its harvest shrinks, until the flag is taken down: by an own
  // army passing (flagPass) or by the garrison riding out now and then.
  // At most S.PRESSURE.max flags count for one city.
  // why: the user's design (2026-12-07): marching through leaves something
  // behind, the counterpart of the price of passing by (S.BYPASS).
  S.PRESSURE = { order: 0.2, orderMin: 35, harvest: 0.02, max: 3, sweep: 25, sweepTroops: 1500 };
  // Hostile flags standing in a city's country: {cityId: n}, worked out each month.
  S.runSitePressure = function (state) {
    const P = S.PRESSURE;
    const map = {};
    for (const id of Object.keys(state.siteFlags || {})) {
      const c = state.cities[S.countryOf(id)];
      if (!c || !c.owner || !hostile(state, state.siteFlags[id], c.owner)) continue;
      // The garrison rides out against it.
      if (c.troops >= P.sweepTroops && !(S.besieged && S.besieged(state, c.id)) && S.chance(state, P.sweep)) {
        const by = state.siteFlags[id];
        delete state.siteFlags[id];
        if (c.owner === state.playerForce) S.addLog(state, `${c.name} 수비대가 ${S.placeName(state, id)}에 선 ${S.forceName(state, by)}의 깃발을 걷어 냈습니다.`, "info");
        continue;
      }
      map[c.id] = (map[c.id] || 0) + 1;
    }
    for (const id of Object.keys(map)) {
      const c = state.cities[id];
      const n = Math.min(P.max, map[id]);
      if (c.order > P.orderMin) c.order = Math.max(P.orderMin, c.order - P.order * n);
      map[id] = n;
    }
    state.pressure = map;
  };
  // What the harvest keeps after pressure (1 with none).
  S.pressureMul = (state, c) => 1 - S.PRESSURE.harvest * ((state.pressure && state.pressure[c.id]) || 0);

  // ---------- supply link (보급선) ----------
  // A besieging army is fed from its base, the last own place on its road
  // (S.marchBase: a city taken, a stronghold or a camp of its own counts).
  // Between the base and the target the road must hold no place of the foe:
  // not an enemy city, stronghold or camp, and no 거점 under an enemy flag
  // or in an enemy country that has not our flag on it. While it does, the
  // link is broken: the depot is not refilled and morale ebbs a day
  // (S.SUPPLY.broken), once the depot is empty the hunger takes over
  // (js/battle.js feedBesiegers). Mend it by taking the place, or by
  // marching the road again to raise a flag or a camp.
  // why: the user's design (2026-12-09): the supply line is the road of
  // held places, not a die.
  S.SUPPLY = { broken: 1 }; // morale a day while the link is broken and the depot still holds
  // Does the place on the road stop fid's supply?
  const foeHolds = function (state, id, fid) {
    const p = S.place(state, id);
    if (!p) return false;
    if (!S.isSite(id) || state.forts[id]) return hostile(state, fid, p.owner);
    const flag = (state.siteFlags || {})[id];
    if (flag === fid) return false;
    if (flag && hostile(state, fid, flag)) return true;
    const home = state.cities[S.countryOf(id)];
    return !!home && hostile(state, fid, home.owner);
  };
  S.supplyBreak = function (state, path, fid) {
    if (!gridOn() || !path || path.length < 3) return null;
    const from = path.indexOf(S.marchBase(state, path, fid));
    for (let i = Math.max(0, from) + 1; i < path.length - 1; i++) if (foeHolds(state, path[i], fid)) return path[i];
    return null;
  };
  // How a siege army's supply stands, for the page to show (it changes nothing):
  // {state, path, base, stops} or null. path: its road from the base to the
  // target; stops: the foe's places on it that break the link, nearest the base first.
  //   "lost" the base has fallen, "blocked" a foe's place lies on the road,
  //   "raided" raiders cut the line (mended in time), "ok" fed.
  S.supplyView = function (state, b) {
    const A = b.att;
    if (b.kind !== "siege" || !A.supply || !A.path || A.path.length < 2) return null;
    const base = S.marchBase(state, A.path, A.force);
    const home = S.place(state, A.base || A.origin);
    const path = A.path.slice(Math.max(0, A.path.indexOf(base)));
    const stops = S.supplyBreak(state, A.path, A.force) ? path.slice(1, -1).filter((id) => foeHolds(state, id, A.force)) : [];
    const how = !home || home.owner !== A.force ? "lost" : stops.length ? "blocked" : !A.supply.line ? "raided" : "ok";
    return { state: how, path, base, stops };
  };

  // ---------- yield (산물) ----------
  // A 거점 gives its holder a little each month, by what the place was known
  // for: horses of the steppe seats, iron of the old smelting towns, timber
  // of the mountain commanderies, gold of the far south; a few plain seats
  // give gold from trade. Waypoints and battlefields (가정, 장판, 서향 ...)
  // give nothing. The holder is the owner of the country's city, unless a
  // hostile flag (or camp) stands there: then the flag's force holds it.
  // A foreign holder is paid at its nearest own city within S.SITE_YIELD.reach
  // days by road; the owner of the country gets nothing while it is held.
  // why: the user's design (2026-12-08): a held 거점 is a bonus resource
  // (the bonus of 보급·진 is for later).
  S.SITE_YIELD = {
    amount: { wood: 100, iron: 80, horse: 40, gold: 30 }, // a month; a city makes about 400 / 320 / 90 / 100
    reach: 20,
    kinds: {
      horse: ["sinheung", "seopyeong", "seogun", "sanggok", "eoyang", "ubukpyeong", "changryeo", "anjeong", "bukji", "naman", "gwangwi", "dapjung"],
      iron: ["mudo", "joguk", "jungsan", "nangya", "seongyang", "donggwan", "nakan", "anpyeong"],
      wood: ["gisan", "eumpyeong", "gangyu", "geonwi", "paseo", "jaedong", "bureung", "sangyong", "seoseong", "namhyang", "sindo", "payang", "yeoreung", "gichun"],
      gold: ["juje", "hanga", "happo", "gujin", "ulrim", "yangguk", "jinguk", "noguk", "dongpyeong", "imseong", "jebuk", "jeeum", "cheongha", "gangyang"],
    },
  };
  const YIELD_OF = {};
  for (const [k, ids] of Object.entries(S.SITE_YIELD.kinds)) for (const id of ids) YIELD_OF[id] = k;
  // What a 거점 yields: "wood" | "iron" | "horse" | "gold" | null.
  S.siteYieldKind = (id) => YIELD_OF[id] || null;
  S.siteYieldText = (id) => { const k = YIELD_OF[id]; return k ? `${k === "gold" ? "금" : S.RESOURCES[k]} 월 ${S.SITE_YIELD.amount[k]}` : ""; };
  // The force that holds a 거점 now (null: no one, the country is empty).
  S.siteHolder = function (state, id) {
    const home = state.cities[S.countryOf(id)];
    if (!home || !home.owner) return null;
    const flag = (state.siteFlags || {})[id];
    return flag && hostile(state, flag, home.owner) ? flag : home.owner;
  };
  S.runSiteYield = function (state) {
    if (!gridOn()) return;
    const Y = S.SITE_YIELD;
    for (const id of Object.keys(YIELD_OF)) {
      const fid = S.siteHolder(state, id);
      if (!fid || !state.forces[fid] || !state.forces[fid].alive) continue;
      const home = state.cities[S.countryOf(id)];
      let to = home.owner === fid ? home : null;
      if (!to) {
        let best = Infinity;
        for (const c of S.citiesOf(state, fid)) {
          const r = S.route(state, id, c.id, "cargo");
          if (r && r.days <= Y.reach && r.days < best) { best = r.days; to = c; }
        }
      }
      if (!to) continue;
      const k = YIELD_OF[id];
      if (k === "gold") to.gold += Y.amount.gold;
      else if (to.res) to.res[k] = Math.min(S.resCap(to, k), to.res[k] + Y.amount[k]);
    }
  };

  // ---------- camps ----------
  S.campsOf = (state, fid) => Object.values(state.forts || {}).filter((f) => f.kind === "camp" && f.owner === fid);
  // A new, empty camp of force fid on a 거점.
  S.makeCamp = function (state, id, fid) {
    const s = S.siteNode(id);
    if (!s || state.forts[id]) return state.forts[id] || null;
    const home = state.cities[S.countryOf(id)] || state.cities[Object.keys(state.cities)[0]];
    const f = state.forts[id] = {
      id, name: s.name, kind: "camp", road: [home.id], way: false, home: home.id, lat: s.lat, lon: s.lon, x: s.x, y: s.y,
      built: true, owner: fid, building: null, troops: 0, train: 40, food: 0, wall: S.CAMP.wall, wallMax: S.CAMP.wall,
      retainers: 0, gentry: 0, consent: 100, order: 100, gold: 0, pop: 0, manpower: 0, size: 1, prov: home.prov, posts: S.emptyPosts(),
      since: S.today(state),
    };
    state.fortVer = (state.fortVer || 0) + 1;
    (state.siteFlags = state.siteFlags || {})[id] = fid;
    return f;
  };
  function dropCamp(state, f) {
    delete state.forts[f.id];
    state.fortVer = (state.fortVer || 0) + 1;
    if (f.owner) (state.siteFlags = state.siteFlags || {})[f.id] = f.owner;
  }
  // The own city that feeds a camp: the nearest within S.CAMP.reach days by road.
  S.campSource = function (state, f) {
    let best = null;
    for (const c of S.citiesOf(state, f.owner)) {
      const r = S.route(state, f.id, c.id, "cargo");
      if (r && r.days <= S.CAMP.reach && (!best || r.days < best.days)) best = { c, days: r.days };
    }
    return best && best.c;
  };
  // 거점 a convoy from cid may pitch a camp on: empty ones within reach.
  S.campSites = function (state, cid) {
    const out = {};
    if (!gridOn()) return out;
    const from = S.place(state, cid);
    for (const id of S.siteIds()) {
      if (state.forts[id]) continue;
      const r = S.route(state, cid, id, "cargo");
      if (r && r.days <= S.CAMP.reach) out[id] = r.days;
    }
    return from ? out : {};
  };

  // An army struck on its way entrenches where it stands (path index i).
  function entrench(state, m, i) {
    const at = m.path[i];
    const f = S.makeCamp(state, at, m.force);
    const team = m.officers.map((id) => state.officers[id]).filter((o) => o && o.status === "serving" && o.force === m.force);
    S.releaseMarch(state, m);
    for (const o of team) o.city = at;
    S.officersMoved(state);
    S.addTroops(f, m.unit, m.troops);
    f.train = m.train;
    f.food = Math.floor(m.troops / 10); // the depot it carried
    if (m.wounded && m.wounded.n > 0) S.addWounded(f, "mid", m.wounded.n, m.wounded.unit);
    if (m.ships > 0 && m.shipPort) S.returnShips(state, m.force, m.shipPort, m.ships, m.shipMix);
    f.resume = { force: m.force, kind: m.kind, target: m.target, path: m.path.slice(i), origin: m.origin, base: m.base, campaign: m.campaign || null,
      corps: m.corps || 1, counter: !!m.counter, seen: m.seen, told: m.told };
    state.marches = state.marches.filter((x) => x !== m);
    return f;
  }
  // The place p sorties onto the camp: a siege of it by the sortie.
  function strike(state, p, leader, defs, men, campId) {
    const f = state.forts[campId];
    const counts = S.pickTroops(p, men, (k) => (S.unitOf(k).gear || S.unitOf(k).aid ? 0 : Math.pow(S.unitEdge(k, S.garrisonUnit(f), "field", 1), 2)));
    const n = S.countsTotal(counts);
    const unit = n > 0 ? S.takeTroops(p, counts) : null;
    if (!unit) return null;
    const fierce = (o) => o.war + o.cmd / 2;
    const team = [leader].concat(defs.filter((o) => o !== leader && (S.hasSkill(o, "야전") || o.war >= 70)).sort((x, y) => fierce(y) - fierce(x)).slice(0, 1));
    const b = S.startSiege(state, { force: p.owner, target: campId, origin: p.id, path: [p.id, campId], troops: n, unit, train: p.train,
      officers: team.map((o) => o.id), base: p.id, corps: S.placeCorps ? S.placeCorps(state, p) : 1 });
    b.flank = true;
    b.maxDays = S.CAMP.flankDays;
    return b;
  }
  // As an army reaches the 거점 at index i of its path: the places next to
  // it may sortie onto it. Returns true if one did.
  function flankCheck(state, m, i) {
    const at = m.path[i];
    if (m.kind !== "army" || m.navy || m.troops < S.SORTIE.min || !S.isSite(at) || state.forts[at]) return false;
    for (const P of S.flankPlaces(state, [m.path[i - 1], at, m.path[i + 1]], m.force, [m.target])) {
      const p = S.place(state, P.id);
      if (S.besieged(state, P.id)) continue;
      const defs = S.serving(state, P.id).filter((o) => o.force === p.owner);
      const leader = S.sortieLeader(defs);
      if (!leader) continue;
      const men = Math.floor(S.marchable(p) * S.BYPASS.share);
      if (men < S.SORTIE.min || men < m.troops * (S.hasSkill(leader, "야전") ? S.BYPASS.flankMinField : S.BYPASS.flankMin)) continue;
      const pct = Math.min(S.BYPASS.flankMax, S.sortieChance(state, p, leader) * S.BYPASS.flankMul) * P.w;
      if (!S.chance(state, pct)) continue;
      const f = entrench(state, m, i);
      const b = strike(state, p, leader, defs, men, at);
      const line = `${S.josa(leader.name, "이", "가")} ${p.name}에서 나와 ${f.name} 곁을 지나던 ${S.forceName(state, m.force)}을 들이쳤습니다. ${S.josa(S.forceName(state, m.force), "이", "가")} 그 자리에 진을 치고 막습니다.`;
      if (b) S.battleSay(b, line);
      if (m.force === state.playerForce || p.owner === state.playerForce) S.addLog(state, `측면 출격: ${line}`, m.force === state.playerForce ? "threat" : "war");
      return true;
    }
    return false;
  }

  // Where a march has got to: the index of the last place of its path it has reached.
  function reached(state, m) {
    const total = Math.max(1, m.arrive - m.start);
    const p = clamp((S.today(state) - m.start) / total, 0, 1);
    let want = (m.skip || 0) + p * m.km, i = 0;
    for (; i < m.path.length - 1; i++) {
      const leg = S.legKm(state, m.path[i], m.path[i + 1]);
      if (want < leg) break;
      want -= leg;
    }
    return i;
  }

  // Each day, before the marches arrive: what armies pass, and camps for
  // those that end on an empty 거점.
  function passDay(state) {
    const now = S.today(state);
    for (const m of (state.marches || []).slice()) {
      if (!state.marches.includes(m) || !m.path || m.path.length < 2) continue;
      if (["army", "relief", "return"].includes(m.kind) && m.troops > 0) {
        const to = Math.min(reached(state, m), m.path.length - 2);
        if (m.siteAt == null) m.siteAt = to; // a march from a save made before this: what it passed is past
        for (let i = (m.siteAt || 0) + 1; i <= to; i++) {
          m.siteAt = i;
          flagPass(state, m.path[i], m.force);
          if (flankCheck(state, m, i)) break;
        }
        if (!state.marches.includes(m)) continue;
      }
      // Ending on a 거점 with no camp: a convoy pitches one; an army whose
      // target is gone holds the spot (the marches then arrive as at a stronghold).
      if (m.arrive <= now && S.isSite(m.target) && !state.forts[m.target] && ["move", "army", "relief"].includes(m.kind) && (m.troops > 0 || m.officers.length)) {
        const f = S.makeCamp(state, m.target, m.force);
        if (f && m.holdCamp) f.hold = m.force; // the computer means to keep it (S.campAI)
        if (m.kind !== "move") m.kind = "move";
      }
    }
  }
  // After the marches: camps that are empty go, camps whose army was struck
  // on the way march on when the sortie has gone, and a computer force's
  // camp with nothing to do goes home.
  function campDay(state) {
    for (const f of Object.values(state.forts || {})) {
      if (f.kind !== "camp") continue;
      const staff = S.serving(state, f.id).filter((o) => o.force === f.owner);
      const besieged = S.besieged(state, f.id);
      if (!f.owner || !state.forces[f.owner] || !state.forces[f.owner].alive || (f.troops <= 0 && !staff.length && !besieged)) {
        // Captives held there go along with whoever still holds the area: free them to the nearest city.
        for (const o of S.officersIn(state, f.id)) o.city = S.countryOf(f.id) || f.home;
        S.officersMoved(state);
        dropCamp(state, f);
        continue;
      }
      if (besieged) continue;
      if (f.resume && f.resume.force !== f.owner) f.resume = null; // taken: the march it held is over
      if (f.resume) { marchOn(state, f, staff); continue; }
      const aiCamp = f.owner !== state.playerForce || S.spectating(state);
      if (aiCamp && f.hold !== f.owner && S.today(state) - (f.since || 0) >= 1) goHome(state, f, staff);
    }
  }
  function marchOn(state, f, staff) {
    const R = f.resume;
    const t = S.place(state, R.target);
    const path = R.path;
    const open = path.slice(1, -1).every((id) => S.passable(state, id, f.owner));
    const still = t && t.owner !== f.owner && !(t.owner && S.allied(state, f.owner, t.owner)) && !(t.owner && S.truceLeft && S.truceLeft(state, f.owner, t.owner));
    if (!open || !still || f.troops < S.SORTIE.min / 2) { f.resume = null; return goHome(state, f, staff); }
    const unit = S.garrisonUnit(f), troops = f.troops;
    f.troops = 0;
    const m = S.launch(state, { kind: R.kind, force: f.owner, path, speed: S.unitSpeed(unit), officers: staff.map((o) => o.id), troops, unit, train: f.train,
      origin: R.origin, target: R.target, base: R.base, campaign: R.campaign, corps: R.corps, counter: R.counter || undefined, seen: R.seen, told: R.told });
    if (f.wounded) { for (const w of Object.values(f.wounded)) if (w && w.n > 0) { m.wounded = { n: Math.round(w.n), unit: w.unit }; break; } f.wounded = null; }
    m.siteAt = 0;
    f.resume = null;
    dropCamp(state, f);
    if (f.owner === state.playerForce) S.addLog(state, `${f.name}에서 진을 거두고 ${S.ro(t.name)} 진군을 이어 갑니다. (${S.daysLeft(state, m)}일)`, "mine");
  }
  // The men of a camp go to the nearest own city.
  function goHome(state, f, staff) {
    let best = null;
    for (const c of S.citiesOf(state, f.owner)) {
      const r = S.route(state, f.id, c.id, "army");
      if (r && (!best || r.km < best.km)) best = Object.assign(r, { c });
    }
    if (!best) return;
    const unit = S.garrisonUnit(f), troops = f.troops;
    f.troops = 0;
    S.launch(state, { kind: "move", force: f.owner, path: best.path, km: best.km, speed: troops ? S.unitSpeed(unit) : "officer", officers: staff.map((o) => o.id),
      troops, unit: troops ? unit : undefined, train: f.train, food: Math.max(0, Math.floor(f.food)), origin: f.id, target: best.c.id });
    f.food = 0;
    dropCamp(state, f);
  }

  // ---------- the computer's camps ----------
  // A computer force at war camps on the open roads into its land: where a
  // foe's army could march from one of its cities, past empty 거점, to the
  // seat of a corps or round the border cities to one behind them, the first
  // 거점 of that road inside its own land (the country of one of its cities)
  // gets a camp. Each such road counts by the city it leads to (a seat
  // thrice), the men of the foe's city it starts from, and how short it is.
  // A camp no longer on such a road goes home.
  //   max: held camps per force; chance: % a month of pitching one; score:
  //   the least a road must count; men: [least, most] sent; share: of what
  //   the seat can spare; months: of food they carry; stay: days a camp
  //   stays at least (it goes after two months in a row off such a road).
  // why: the user asked that the computer pitch camps by itself (2026-12-04);
  // 관도 is the model: 조조 held the road to 허도 there against 원소.
  S.CAMP_AI = { max: 2, chance: 50, score: 1, men: [3000, 10000], share: 0.2, months: 3, stay: 90 };
  // The roads by which foe's armies could reach fid's cities: [{city, src,
  // km, path}]. fid's own camps are looked through: the roads they hold are
  // what they are there for.
  function approaches(state, fid, foe) {
    const ownCamp = (id) => state.forts[id] && state.forts[id].kind === "camp" && state.forts[id].owner === fid;
    const dist = {}, prev = {}, src = {}, done = new Set(), q = S.minHeap(), out = [];
    for (const c of S.citiesOf(state, foe)) if (c.troops > 0) { dist[c.id] = 0; src[c.id] = c.id; q.push(0, c.id); }
    while (q.size) {
      const [d, cur] = q.pop();
      if (done.has(cur) || d > dist[cur]) continue;
      done.add(cur);
      if (d > 0 && !ownCamp(cur) && !S.passable(state, cur, foe)) {
        if (state.cities[cur] && state.cities[cur].owner === fid) out.push(cur);
        continue;
      }
      for (const n of S.links(state, cur)) {
        if (done.has(n) || S.isPortLink(cur, n)) continue; // over the water: the fleets' rules
        const nd = d + S.legKm(state, cur, n);
        if (!(n in dist) || nd < dist[n]) { dist[n] = nd; prev[n] = cur; src[n] = src[cur]; q.push(nd, n); }
      }
    }
    return out.map((c) => {
      const path = [c];
      while (prev[path[0]] !== undefined) path.unshift(prev[path[0]]);
      return { city: c, src: src[c], km: dist[c], path };
    });
  }
  // The 거점 worth a camp of fid, by how much the roads through them count.
  S.campNeeds = function (state, fid) {
    const need = new Map();
    const foes = Object.values(state.forces).filter((f) => f.alive && f.id !== fid && hostile(state, fid, f.id) &&
      (S.atWarWith(state, fid, f.id) || S.atWarWith(state, f.id, fid))).map((f) => f.id);
    const seats = new Set(S.corpsList(state, fid).map((k) => k.seat));
    for (const foe of foes) {
      for (const a of approaches(state, fid, foe)) {
        const seat = seats.has(a.city);
        if (!seat && S.neighbors(a.src).includes(a.city)) continue; // a border city on its own front: its walls answer
        const at = a.path.find((id, i) => i > 0 && S.isSite(id) && (!state.forts[id] || state.forts[id].owner === fid) && state.cities[S.countryOf(id)] && state.cities[S.countryOf(id)].owner === fid);
        if (!at) continue;
        const w = (seat ? 3 : 1) * Math.min(3, state.cities[a.src].troops / 10000 + 0.5) / (1 + a.km / 500);
        need.set(at, (need.get(at) || 0) + w);
      }
    }
    return need;
  };
  S.campAI = function (state, fid) {
    if (!gridOn() || S.inTruce(state)) return;
    const need = S.campNeeds(state, fid);
    const C = S.CAMP_AI;
    // Camps no longer on an open road go home (the day's round sends them).
    const held = S.campsOf(state, fid).filter((f) => f.hold === fid);
    for (const f of held) {
      if (S.besieged(state, f.id) || (need.get(f.id) || 0) >= C.score / 2) { f.idle = 0; continue; }
      f.idle = (f.idle || 0) + 1;
      if (f.idle >= 2 && S.today(state) - (f.since || 0) >= C.stay) f.hold = null;
    }
    if (held.filter((f) => f.hold === fid).length >= C.max || !S.chance(state, C.chance)) return;
    const going = (state.marches || []).some((m) => m.force === fid && m.holdCamp);
    if (going) return;
    const best = [...need.entries()].filter(([id, v]) => v >= C.score && !state.forts[id]).sort((a, b) => b[1] - a[1])[0];
    if (!best) return;
    const [site] = best;
    // From the seat of the corps whose land it is.
    const home = state.cities[S.countryOf(site)];
    const seatId = S.corpsSeat(state, fid, S.cityCorps(state, home));
    const seat = state.cities[seatId];
    if (!seat || S.besieged(state, seatId)) return;
    const r = S.route(state, seatId, site, "cargo");
    if (!r || r.days > S.CAMP.reach) return;
    const E = S.WAR.expedition;
    const spare = S.marchable(seat) - Math.max(E.guardMin, Math.round(seat.troops * E.guard));
    const men = Math.min(C.men[1], Math.round(spare * C.share));
    if (men < C.men[0]) return;
    const o = S.idle(state, seatId).filter((x) => !S.isRuler(state, x) && !S.corpsOfHead(state, x)).sort((a, b) => b.cmd + b.war - (a.cmd + a.war))[0];
    if (!o) return;
    const food = Math.min(Math.max(0, seat.food - S.keepFood(state, seat)), S.foodUse(men) * C.months);
    const res = S.move(state, seatId, site, [o.id], men, 0, food);
    if (!res.ok) return;
    res.march.holdCamp = true;
    if (S.WARLOG) S.addLog(state, `[camp] ${S.forceName(state, fid)} → ${S.siteNode(site).name} ${men}`, "info");
  };

  // ---------- hooks into the day ----------
  const runAI = S.runAI;
  S.runAI = function (state, fid) {
    const out = runAI.apply(this, arguments);
    if (state.forces[fid] && state.forces[fid].alive && (fid !== state.playerForce || S.spectating(state))) S.campAI(state, fid);
    return out;
  };
  const launch = S.launch;
  S.launch = function () {
    const m = launch.apply(this, arguments);
    m.siteAt = 0;
    return m;
  };
  const runMarches = S.runMarches;
  S.runMarches = function (state, onEvent) {
    if (gridOn()) {
      flagsFollowCities(state);
      passDay(state);
    }
    runMarches.apply(this, arguments);
    if (gridOn()) campDay(state);
  };

  // While an army besieges its target, the places it passed by raid the
  // road its food comes by (js/battle.js calls this each day).
  S.flankRaidDay = function (state, b) {
    const A = b.att;
    if (b.flank || !gridOn() || !A.supply || !A.supply.line || !A.path) return;
    if (!b.flankAt || b.day - b.flankAt >= 5) {
      const from = Math.max(0, A.path.indexOf(A.base || A.origin));
      b.flankList = S.flankPlaces(state, A.path.slice(from), A.force, [b.place]).map((P) => [P.id, P.w]);
      b.flankAt = b.day;
    }
    const guards = A.officers.map((id) => state.officers[id]).filter((o) => o && o.status === "serving" && o.force === A.force);
    for (const [id, w] of b.flankList) {
      const p = S.place(state, id);
      if (!p || !hostile(state, A.force, p.owner) || S.besieged(state, id)) continue;
      const raiders = S.serving(state, id).filter((o) => o.force === p.owner);
      if (!raiders.length) continue;
      const pct = S.raidChance(raiders, guards, true).cut * S.BYPASS.raid * w * clamp((p.troops / Math.max(1, A.troops)) * 2, 0, 1);
      if (!S.chance(state, pct)) continue;
      A.supply.line = false;
      A.supply.cut = 0;
      A.morale -= 10;
      S.battleSay(b, `뒤에 남겨 둔 ${p.name}의 군사가 나와 ${S.forceName(state, A.force)}의 보급로를 끊었습니다.`);
      return;
    }
  };
  // Men an army loses falling back past the places it went round (js/battle.js).
  S.retreatLoss = function (state, b, troops, orderly) {
    const A = b.att;
    if (!gridOn() || !A.path || !(troops > 0)) return 0;
    let share = 0;
    const hit = [];
    for (const P of S.flankPlaces(state, A.path, A.force, [b.place])) {
      const p = S.place(state, P.id);
      const s = P.w * Math.min(1, p.troops / troops) * S.BYPASS.retreat;
      if (s > 0.005) { share += s; hit.push(p.name); }
    }
    share = Math.min(S.BYPASS.retreatMax, share) * (orderly ? 0.5 : 1);
    const lost = Math.floor(troops * share);
    if (lost > 0) S.battleSay(b, `물러나는 길에 ${hit.join(", ")}의 군사에게 쫓겨 ${lost}명을 더 잃었습니다.`);
    return lost;
  };

  // A convoy may go to an empty 거점 within reach (it pitches a camp there).
  const reachable = S.reachable;
  S.reachable = function (state, cid, kind, withForts) {
    const out = reachable.apply(this, arguments);
    if (withForts && kind === "cargo" && gridOn()) Object.assign(out, S.campSites(state, cid));
    return out;
  };
})(globalThis.SAM = globalThis.SAM || {});
