// 격문 and 선동: the word before the sword.
//
// 격문: before a war a lord has the foe's crimes written up and sent through
//   the land (진림 for 원소 against 조조). Whether it finds an ear hangs on
//   the pen that wrote it and on the cause (명분): the two lords' names, who
//   keeps the emperor, whether the foe has taken the throne under the Han,
//   the bad blood between them. If it does, the foe's cities within reach
//   cool toward him, those of his men little bound to him waver, lords who
//   dislike him like him less, and for a year the writer's side has a cause:
//   its court speaks for the war more readily, its lord's will rises, and
//   the foe's malcontents may be stirred (선동). Sent by a far stronger lord
//   it also frightens (조조's letter to 손권): the foe's court leans more to
//   giving up. If it finds no ear, only the bad blood is left.
// 선동: with the cause won, an agent carries seals and promises to those in
//   the foe's land who would rise (조조 to 비잔 of the 산월, 관우 to 손랑 of
//   육혼). Unlike 유언비어 it reaches any city of the foe but his capital,
//   and it feeds on disorder: where order is good hardly anyone stirs, where
//   it is poor a rising (봉기) costs the garrison men, gold and grain.
// why: the user's design (docs/redesign.md): schemes that belong to the
// preparation of a war, as the histories tell it.
(function (S) {
  const clamp = S.clamp;
  const fail = (msg) => ({ ok: false, msg });
  const M = S.MANIFESTO = {
    gold: 300,
    base: 30, pen: 0.8, // % it finds an ear: base + pen x (the writer's 문장 - 50) + the cause
    cause: { fame: 0.3, fameMax: 15, usurper: 20, keep: 10, feud: 5, feudRel: 30 },
    min: 5, max: 85,
    rel: -10, // standing lost with the foe, heard or not
    hit: { consent: 6, loyalty: 4, bond: 40, others: -3, othersRel: 50 },
    months: 12, // how long the cause lasts
    stance: 0.12, // the court's leaning to that war while it does
    will: 10,
    awe: { might: 2, yield: 0.15 }, // from a lord this many times as strong: the foe's will to yield
    wait: { won: 36, lost: 12 }, // months before another against the same foe
    ai: { gold: 1000, chance: 45, cities: 3, might: 0.7 }, // a computer lord writes only against a foe of this many cities, and not one he could not fight
  };
  const I = S.INCITE = {
    gold: 400,
    base: 20, plot: 0.5, wit: 0.4, order: 0.6, orderAt: 60, consent: 0.2, consentAt: 50, min: 3, max: 75,
    loss: { base: 0.04, order: 0.12, max: 2000 }, // share of the garrison lost: base + order x (100 - 치안) / 100
    order: 8, store: 0.1, // 치안 lost; share of the city's gold and grain lost
    wait: 6, // months before the same city can be stirred again
    rel: -3, // when the agent is seen through
    ai: { gold: 1000, chance: 40, go: 40 }, // the odds a computer lord asks; % a month he tries
  };
  const now = (state) => S.monthsElapsed(state);
  const alive = (state, f) => !!(f && state.forces[f] && state.forces[f].alive);
  const rulerOf = (state, fid) => (fid && state.forces[fid] ? state.officers[state.forces[fid].ruler] : null);
  const tone = (state, by, foe) => (foe === state.playerForce ? "warn" : by === state.playerForce ? "mine" : "info");

  // Those at the capital with a free hand (the lord does not write or go himself).
  S.manifestoMen = (state, fid) => S.envoyCandidates(state, fid);
  S.penOf = (o) => Math.round(o.speech * 0.5 + o.wit * 0.5);

  // ---------- 격문 ----------
  // Months the cause fid has won against foe still lasts (0: none).
  S.causeLeft = function (state, fid, foe) {
    const f = state.forces[fid];
    return f && f.causes && f.causes[foe] ? Math.max(0, f.causes[foe].until - now(state)) : 0;
  };
  // What fid can say against foe: [{label, v}] in % points.
  S.causeParts = function (state, fid, foe) {
    const C = M.cause, out = [];
    const me = rulerOf(state, fid), him = rulerOf(state, foe);
    const add = (label, v) => { v = Math.round(v); if (v) out.push({ label, v }); };
    add("두 군주의 명성", clamp(((me && me.fame) || 0) * C.fame - ((him && him.fame) || 0) * C.fame, -C.fameMax, C.fameMax));
    const han = state.han && !state.han.ended ? state.han : null;
    if (han) {
      if (state.forces[foe].emperor) add("한 왕조를 두고 칭제한 역적", C.usurper);
      if (han.holder === fid) add("헌제를 모심", C.keep);
      if (han.holder === foe) add("상대가 헌제를 모심", -C.keep);
    }
    if (S.rel(state, fid, foe) < C.feudRel || (S.provoked && S.provoked(state, fid, foe))) add("깊은 원한", C.feud);
    return out;
  };
  S.manifestoChance = (state, fid, foe, o) =>
    clamp(Math.round(M.base + (S.penOf(o) - 50) * M.pen + S.causeParts(state, fid, foe).reduce((s, x) => s + x.v, 0)), M.min, M.max);
  // Why fid cannot send one against foe, or "".
  S.manifestoBar = function (state, fid, foe) {
    if (!alive(state, fid) || !alive(state, foe) || fid === foe) return "격문을 띄울 수 없는 세력입니다.";
    if (S.allied(state, fid, foe)) return "동맹 중";
    if (S.truceLeft(state, fid, foe)) return `휴전 ${S.truceLeft(state, fid, foe)}개월 남음`;
    const at = state.forces[fid].manifestos && state.forces[fid].manifestos[foe];
    if (at != null && at > now(state)) return `${at - now(state)}개월 뒤`;
    return "";
  };
  // The foe's cities the words reach: those his enemy could march on.
  function heardIn(state, fid, foe) {
    return S.citiesOf(state, foe).filter((c) => S.links(state, c.id).some((n) => { const p = S.place(state, n); return p && p.owner === fid; }));
  }
  // Those of the foe's men it may shake: not his kin nor the faithful, and little bound to him.
  function waverers(state, foe) {
    const lord = rulerOf(state, foe);
    const kin = (o) => S.CLAN[o.name] && lord && S.CLAN[lord.name] && S.CLAN[o.name].clan === S.CLAN[lord.name].clan;
    return S.officersOf(state, foe).filter((o) => o !== lord && !kin(o) && !S.hasTrait(o, "의리") && (o.bond || 0) < M.hit.bond && !(S.isPlayer && S.isPlayer(state, o)));
  }
  S.sendManifesto = function (state, fid, foe, oid) {
    const bar = S.manifestoBar(state, fid, foe);
    if (bar) return fail(`지금은 격문을 띄울 수 없습니다. (${bar})`);
    const o = S.manifestoMen(state, fid).find((x) => x.id === oid);
    if (!o) return fail("격문은 세력 수도에서 쉬고 있는 무장이 씁니다.");
    const cap = state.cities[S.capitalOf(state, fid)];
    if (S.besieged(state, cap.id)) return fail("포위당한 수도에서는 격문을 띄울 수 없습니다.");
    if (cap.gold < M.gold) return fail(`${cap.name}의 금이 부족합니다. (필요 ${M.gold})`);
    const f = state.forces[fid];
    const heard = S.chance(state, S.manifestoChance(state, fid, foe, o));
    cap.gold -= M.gold;
    o.done = true;
    f.manifestos = f.manifestos || {};
    f.manifestos[foe] = now(state) + (heard ? M.wait.won : M.wait.lost);
    S.relAdd(state, fid, foe, M.rel);
    const me = S.forceName(state, fid), him = S.forceName(state, foe);
    const head = `${S.josa(me, "이", "가")} ${o.name}의 붓으로 ${S.josa(him, "을", "를")} 성토하는 격문을 띄웠습니다.`;
    if (!heard) {
      const msg = `${head} 귀 기울이는 이가 없었습니다.`;
      S.addLog(state, msg, tone(state, fid, foe));
      return { ok: true, success: false, logged: true, msg };
    }
    const H = M.hit;
    const cities = heardIn(state, fid, foe), men = waverers(state, foe);
    for (const c of cities) c.consent = Math.max(0, c.consent - H.consent);
    for (const x of men) x.loyalty = Math.max(0, x.loyalty - H.loyalty);
    for (const x of Object.keys(state.forces)) {
      if (x !== fid && x !== foe && alive(state, x) && !S.allied(state, x, foe) && S.rel(state, x, foe) < H.othersRel) S.relAdd(state, x, foe, H.others);
    }
    const awe = S.might(state, fid) >= S.might(state, foe) * M.awe.might;
    f.causes = f.causes || {};
    f.causes[foe] = { until: now(state) + M.months, awe };
    if (S.willRise) S.willRise(state, fid, foe, M.will);
    S.addMerit(o, 5);
    const what = [cities.length && `도시 ${cities.length}곳의 호족`, men.length && `무장 ${men.length}명`].filter(Boolean).join("과 ");
    const msg = `${head} 격문에 ${what ? S.josa(what, "이", "가") : "민심이"} 흔들렸습니다.${awe ? " 압도하는 군세에 상대 조정이 술렁입니다." : ""}`;
    S.addLog(state, msg, tone(state, fid, foe));
    return { ok: true, success: true, logged: true, msg };
  };
  // The court's leaning to a war it has a cause for (js/council.js).
  S.causeStance = (state, fid, foe) => (S.causeLeft(state, fid, foe) ? M.stance : 0);
  // How much more readily fid gives itself up to a far stronger lord (js/surrender.js).
  S.aweOf = (state, fid, to) => (S.causeLeft(state, to, fid) && state.forces[to].causes[fid].awe ? M.awe.yield : 0);

  // ---------- 선동 ----------
  // Why fid cannot stir foe's people at all, or "".
  S.inciteBar = function (state, fid, foe) {
    if (!alive(state, fid) || !alive(state, foe) || fid === foe) return "선동할 수 없는 세력입니다.";
    if (S.allied(state, fid, foe)) return "동맹 중";
    if (S.truceLeft(state, fid, foe)) return `휴전 ${S.truceLeft(state, fid, foe)}개월 남음`;
    if (!S.causeLeft(state, fid, foe)) return "격문으로 명분을 얻은 뒤";
    return "";
  };
  S.inciteTargets = function (state, fid, foe) {
    const capId = S.capitalOf(state, foe);
    return S.citiesOf(state, foe).filter((c) => c.id !== capId && !S.besieged(state, c.id) && !((c.stirred || 0) > now(state)));
  };
  S.inciteChance = function (state, o, c) {
    const g = S.cityWit(state, c.id);
    const sec = S.officeKind(state, o.force, "secret") - S.officeKind(state, c.owner, "secret"); // 기밀 seats
    return clamp(Math.round(I.base + o.plot * I.plot - (g ? g.wit : 30) * I.wit + (I.orderAt - c.order) * I.order + (I.consentAt - c.consent) * I.consent + sec), I.min, I.max);
  };
  S.inciteLoss = (c) => Math.min(I.loss.max, Math.round(c.troops * (I.loss.base + I.loss.order * (100 - c.order) / 100)));
  S.incite = function (state, fid, oid, cid) {
    const c = state.cities[cid];
    if (!c || !c.owner) return fail("선동할 수 없는 도시입니다.");
    const foe = c.owner;
    const bar = S.inciteBar(state, fid, foe);
    if (bar) return fail(`지금은 선동할 수 없습니다. (${bar})`);
    if (!S.inciteTargets(state, fid, foe).includes(c)) return fail("수도와 포위된 도시, 얼마 전에 봉기를 부추긴 도시는 선동할 수 없습니다.");
    const o = S.manifestoMen(state, fid).find((x) => x.id === oid);
    if (!o) return fail("선동은 세력 수도에서 쉬고 있는 무장이 맡습니다.");
    const cap = state.cities[S.capitalOf(state, fid)];
    if (S.besieged(state, cap.id)) return fail("포위당한 수도에서는 사람을 보낼 수 없습니다.");
    if (cap.gold < I.gold) return fail(`${cap.name}의 금이 부족합니다. (필요 ${I.gold})`);
    const worked = S.chance(state, S.inciteChance(state, o, c));
    cap.gold -= I.gold;
    o.done = true;
    c.stirred = now(state) + I.wait;
    if (!worked) {
      const g = S.cityWit(state, c.id);
      if (g && S.chance(state, g.wit / 2)) {
        S.relAdd(state, fid, foe, I.rel);
        const msg = `${S.josa(g.name, "이", "가")} ${c.name}에서 ${S.forceName(state, fid)} ${o.name}의 선동을 간파했습니다.`;
        if (foe === state.playerForce) S.addLog(state, msg, "warn");
        return { ok: true, success: false, msg };
      }
      return { ok: true, success: false, msg: `${c.name}에서 ${o.name}의 선동에 호응하는 이가 없었습니다.` };
    }
    const lost = S.loseTroops(c, S.inciteLoss(c));
    const gold = Math.round(c.gold * I.store), food = Math.round(c.food * I.store);
    c.gold -= gold;
    c.food -= food;
    c.order = Math.max(0, c.order - I.order);
    S.addMerit(o, 5);
    const msg = `${S.forceName(state, fid)} ${o.name}의 선동으로 ${S.forceName(state, foe)}의 ${c.name}에서 봉기가 일어났습니다. 수비대가 병사 ${lost}명을 잃고 진압했습니다.`;
    S.addLog(state, msg, tone(state, fid, foe));
    return { ok: true, success: true, logged: true, msg };
  };

  // ---------- the computer ----------
  // A lord preparing a campaign (js/will.js) or waging more than a border war
  // has the foe written up, then stirs the foe's people while the cause lasts.
  const greatWar = (state, fid, foe) => { const w = S.warOf(state, fid); return !!(w && w.foe === foe && w.aim !== "border"); };
  S.manifestoAI = function (state, fid) {
    const f = state.forces[fid];
    const cap = state.cities[S.capitalOf(state, fid)];
    if (!cap || cap.gold < Math.min(M.ai.gold, I.ai.gold) || S.besieged(state, cap.id)) return;
    const foes = Object.keys(state.forces).filter((x) => x !== fid && alive(state, x) &&
      S.citiesOf(state, x).length >= M.ai.cities && (greatWar(state, fid, x) || (f.will && f.will[x] >= S.WILL.prep)));
    if (!foes.length) return;
    const men = S.manifestoMen(state, fid);
    if (!men.length) return;
    // One great quarrel at a time: no new 격문 while a cause still lasts.
    // why: with one against every neighbour (some four a year in 191) it was no event, and wore every realm down.
    const free = !foes.some((x) => S.causeLeft(state, fid, x));
    const best = (key) => men.reduce((a, b) => (key(b) > key(a) ? b : a));
    for (const foe of foes.sort((a, b) => S.willOf(state, fid, b) - S.willOf(state, fid, a))) {
      if (!S.inciteBar(state, fid, foe)) {
        if (cap.gold < I.ai.gold || !S.chance(state, I.ai.go)) continue;
        const o = best((x) => x.plot);
        let t = null;
        for (const c of S.inciteTargets(state, fid, foe)) {
          const p = S.inciteChance(state, o, c);
          const v = p * S.inciteLoss(c);
          if (p >= I.ai.chance && (!t || v > t.v)) t = { c, v };
        }
        if (t) { S.incite(state, fid, o.id, t.c.id); return; }
      } else if (free && cap.gold >= M.ai.gold && !S.manifestoBar(state, fid, foe) && S.might(state, fid) >= S.might(state, foe) * M.ai.might) {
        const o = best(S.penOf);
        if (S.manifestoChance(state, fid, foe, o) >= M.ai.chance) { S.sendManifesto(state, fid, foe, o.id); return; }
      }
    }
  };
})(globalThis.SAM = globalThis.SAM || {});
