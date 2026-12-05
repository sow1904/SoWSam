// The map: seventeen provinces and seventy-seven cities. Not every
// commandery of the Later Han is here: the list keeps the ones that mattered
// in the Three Kingdoms, about four to a province, so that no province is
// won with two cities (docs/city-plan.md). 요동, 남중, 형북 and 형남 are this
// game's own divisions.
//
// A city has a short name for the map and the news, and a full one: its
// commandery and the county the city itself is, as in 남양군 완현. The short
// name is the commandery's, or the city's own where that is better known
// (낙양, 업) or where a commandery has more than one city (신야).
//
// Names and provinces are given as of 220. Where a place was called
// something else, or belonged to another commandery, in an earlier or later
// year, `names`, `juns` and `seats` below say so, and a scenario shows what
// was true in its own year. Provinces stay as of 220 in every scenario
// (the user's decision): 사례 without 장안, 옹주 as 관중 and 롱우, 량주 west
// of the river, 평원 in 기주.
//
// size (1-5) is a rough rank of registered population, raised a little where
// a city stands for neighbours that were left out.
// gentry (0-100) is this game's estimate of the local great families' hold.
(function (S) {
  S.MAPS = S.MAPS || {};

  S.PROVINCES = {
    sili: "사례", yu: "예주", yan: "연주", ji: "기주", you: "유주", liaodong: "요동", bing: "병주",
    xu: "서주", qing: "청주", yong: "옹주", liang: "량주", yi: "익주", nanzhong: "남중",
    jingbei: "형북", jingnan: "형남", yang: "양주", jiao: "교주",
  };

  // id: [name, province, seat, lat, lon, size, gentry]
  const cities = {
    // 사례
    henan:      ["낙양", "sili", "낙양", 34.68, 112.60, 4, 25],
    henei:      ["하내", "sili", "회", 35.15, 113.30, 4, 45],
    hedong:     ["하동", "sili", "안읍", 35.10, 111.25, 3, 45],
    hongnong:   ["홍농", "sili", "홍농", 34.62, 110.90, 2, 40],
    // 예주
    yingchuan:  ["허도", "yu", "허", 34.15, 113.50, 5, 65],
    runan:      ["여남", "yu", "평여", 33.00, 114.40, 5, 70],
    peiguo:     ["패국", "yu", "상", 33.85, 116.75, 3, 50],
    qiao:       ["초군", "yu", "초", 33.87, 115.77, 3, 55],
    // 연주
    chenliu:    ["진류", "yan", "진류", 34.65, 114.50, 4, 50],
    dongjun:    ["동군", "yan", "복양", 35.75, 115.00, 3, 45],
    shanyang:   ["산양", "yan", "창읍", 35.05, 116.10, 4, 55],
    taishan:    ["태산", "yan", "봉고", 36.20, 117.15, 4, 55],
    // 기주
    weijun:     ["업", "ji", "업", 36.30, 114.35, 4, 55],
    julu:       ["거록", "ji", "영도", 37.25, 114.85, 4, 50],
    changshan:  ["상산", "ji", "원씨", 37.95, 114.40, 4, 45],
    hejian:     ["하간", "ji", "낙성", 38.35, 116.10, 3, 50],
    bohai:      ["발해", "ji", "남피", 38.05, 116.75, 4, 55],
    pingyuan:   ["평원", "ji", "평원", 37.20, 116.40, 4, 45],
    // 유주
    zhuo:       ["탁군", "you", "탁", 39.45, 115.95, 3, 45],
    guangyang:  ["광양", "you", "계", 39.95, 116.45, 4, 40],
    daijun:     ["대군", "you", "고류", 40.05, 114.45, 2, 30],
    liaoxi:     ["요서", "you", "양락", 41.40, 120.90, 2, 30],
    // 요동
    liaodong:   ["요동", "liaodong", "양평", 41.25, 123.15, 3, 35],
    xuantu:     ["현도", "liaodong", "고구려", 41.90, 124.40, 1, 25],
    lelang:     ["낙랑", "liaodong", "조선", 39.00, 125.75, 2, 30],
    daifang:    ["대방", "liaodong", "대방", 38.50, 125.75, 1, 25],
    // 병주
    shangdang:  ["상당", "bing", "장자", 36.15, 113.00, 2, 40],
    taiyuan:    ["태원", "bing", "진양", 37.80, 112.50, 3, 55],
    yanmen:     ["안문", "bing", "음관", 39.15, 112.95, 2, 30],
    xihe:       ["서하", "bing", "이석", 37.50, 111.10, 1, 25],
    // 서주
    xiapi:      ["하비", "xu", "하비", 33.85, 118.25, 3, 55],
    pengcheng:  ["팽성", "xu", "팽성", 34.26, 117.18, 3, 45],
    guangling:  ["광릉", "xu", "광릉", 32.40, 119.42, 3, 55],
    donghai:    ["동해", "xu", "담", 34.75, 118.45, 4, 55],
    // 청주
    qiguo:      ["제국", "qing", "임치", 36.85, 118.30, 4, 50],
    beihai:     ["북해", "qing", "극", 36.70, 119.20, 4, 45],
    jinan:      ["제남", "qing", "동평릉", 36.80, 117.35, 3, 45],
    donglai:    ["동래", "qing", "황", 37.55, 120.45, 3, 40],
    // 옹주
    jingzhao:   ["장안", "yong", "장안", 34.28, 108.90, 4, 35],
    zuopingyi:  ["빙익", "yong", "고릉", 34.85, 109.70, 2, 35],
    youfufeng:  ["부풍", "yong", "괴리", 34.40, 107.80, 2, 40],
    hanyang:    ["천수", "yong", "기", 34.75, 105.50, 3, 45],
    longxi:     ["농서", "yong", "적도", 35.40, 103.90, 1, 40],
    // 량주
    wuwei:      ["무위", "liang", "고장", 37.93, 102.63, 2, 40],
    jincheng:   ["금성", "liang", "윤오", 36.25, 103.35, 1, 35],
    jiuquan:    ["주천", "liang", "녹복", 39.73, 98.50, 1, 35],
    zhangye:    ["장액", "liang", "득득", 38.93, 100.45, 1, 30],
    // 익주
    shujun:     ["성도", "yi", "성도", 30.66, 104.06, 5, 70],
    hanzhong:   ["한중", "yi", "남정", 33.10, 107.00, 3, 40],
    bajun:      ["파군", "yi", "강주", 29.56, 106.55, 4, 55],
    guanghan:   ["광한", "yi", "낙", 31.25, 104.50, 3, 60],
    badong:     ["파동", "yi", "어복", 31.05, 109.55, 2, 40],
    // 남중
    zangke:     ["장가", "nanzhong", "고란", 26.60, 106.70, 2, 50],
    yuexi:      ["월수", "nanzhong", "공도", 27.90, 102.25, 2, 40],
    yizhoujun:  ["익주군", "nanzhong", "전지", 24.90, 102.65, 2, 55],
    yongchang:  ["영창", "nanzhong", "불위", 25.10, 99.20, 2, 45],
    // 형북
    nanyang:    ["남양", "jingbei", "완", 33.00, 112.53, 5, 65],
    xinye:      ["신야", "jingbei", "신야", 32.52, 112.36, 2, 45],
    xiangyang:  ["양양", "jingbei", "양양", 32.01, 112.14, 4, 70],
    xincheng:   ["신성", "jingbei", "방릉", 32.06, 110.73, 1, 45],
    jiangxia:   ["강하", "jingbei", "안륙", 31.26, 113.68, 2, 50],
    // 형남
    nanjun:     ["강릉", "jingnan", "강릉", 30.35, 112.20, 4, 65],
    wuling:     ["무릉", "jingnan", "임원", 29.05, 111.70, 2, 40],
    lingling:   ["영릉", "jingnan", "천릉", 26.20, 111.60, 3, 45],
    changsha:   ["장사", "jingnan", "임상", 28.20, 112.95, 4, 50],
    guiyang:    ["계양", "jingnan", "침", 25.80, 113.00, 2, 40],
    wuchang:    ["무창", "jingnan", "악", 30.40, 114.88, 3, 45],
    // 양주
    jiujiang:   ["구강", "yang", "수춘", 32.55, 117.45, 3, 50],
    lujiang:    ["여강", "yang", "환", 31.15, 117.00, 3, 55],
    wujun:      ["오군", "yang", "오", 31.30, 120.60, 3, 80],
    kuaiji:     ["회계", "yang", "산음", 30.00, 120.58, 3, 75],
    danyang:    ["건업", "yang", "건업", 30.95, 118.75, 3, 55],
    yuzhang:    ["예장", "yang", "남창", 28.68, 115.90, 4, 50],
    // 교주
    nanhai:     ["남해", "jiao", "번우", 23.12, 113.28, 2, 35],
    cangwu:     ["창오", "jiao", "광신", 23.48, 111.30, 2, 35],
    jiaozhi:    ["교지", "jiao", "용편", 21.04, 106.00, 3, 45],
    rinan:      ["일남", "jiao", "서권", 16.80, 107.10, 1, 30],
  };

  // What a place was called from a given year on: [[year, name], ...],
  // earliest first. A place not listed kept one name throughout.
  const names = {
    yingchuan: [[0, "영천"], [196, "허도"], [221, "허창"]],
    zhuo:      [[0, "탁군"], [226, "범양"]],
    zuopingyi: [[0, "좌빙익"], [220, "빙익"]],
    youfufeng: [[0, "우부풍"], [220, "부풍"]],
    hanyang:   [[0, "한양"], [220, "천수"]],
    badong:    [[0, "어복"], [195, "고릉"], [201, "파동"]],
    xincheng:  [[0, "상용"], [220, "신성"]],
    wuchang:   [[0, "하구"], [214, "서릉"], [221, "무창"]],
    jiujiang:  [[0, "구강"], [197, "회남"], [199, "구강"], [221, "회남"]],
    danyang:   [[0, "단양"], [212, "건업"]],
    qiao:      [[0, "초"], [213, "초군"]],
  };
  // The commandery each city belongs to, where it is not simply the city's
  // name with 군 added, and how that changed. Kingdoms (국) are as the Later
  // Han lists have them; many were commanderies again by 220.
  const juns = {
    henan: [[0, "하남윤"]], yingchuan: [[0, "영천군"]], peiguo: [[0, "패국"]], qiao: [[0, "패국"], [213, "초군"]],
    dongjun: [[0, "동군"]], weijun: [[0, "위군"]], changshan: [[0, "상산국"]], hejian: [[0, "하간국"]],
    zhuo: [[0, "탁군"], [226, "범양군"]], daijun: [[0, "대군"]], daifang: [[0, "낙랑군"], [204, "대방군"]],
    xiapi: [[0, "하비국"]], pengcheng: [[0, "팽성국"]], donghai: [[0, "동해국"]],
    qiguo: [[0, "제국"]], beihai: [[0, "북해국"]], jinan: [[0, "제남국"]],
    jingzhao: [[0, "경조윤"], [220, "경조군"]], zuopingyi: [[0, "좌빙익"], [220, "빙익군"]], youfufeng: [[0, "우부풍"], [220, "부풍군"]],
    hanyang: [[0, "한양군"], [220, "천수군"]],
    shujun: [[0, "촉군"]], bajun: [[0, "파군"]], badong: [[0, "파군"], [195, "고릉군"], [201, "파동군"]], yizhoujun: [[0, "익주군"]],
    xinye: [[0, "남양군"]], xiangyang: [[0, "남군"], [208, "양양군"]], xincheng: [[0, "한중군"], [215, "상용군"], [220, "신성군"]],
    nanjun: [[0, "남군"]], wuchang: [[0, "강하군"], [214, "서릉군"], [221, "무창군"]],
    jiujiang: [[0, "구강군"], [197, "회남군"], [199, "구강군"], [221, "회남군"]],
    wujun: [[0, "오군"]], danyang: [[0, "단양군"]],
  };
  // The county the city is, where it changed (the third column of `cities`
  // gives it as of 220).
  const seats = {
    danyang: [[0, "말릉"], [212, "건업"]],
    wuchang: [[0, "악"], [221, "무창"]],
    xincheng: [[0, "상용"], [220, "방릉"]],
  };
  const inYear = (list, year, fallback) => {
    let v = fallback;
    for (const [from, x] of list || []) if (year >= from) v = x;
    return v;
  };
  S.cityName = (id, year) => inYear(S.MAP.names[id], year, S.MAP.cities[id][0]);
  S.cityJun = (id, year) => inYear(S.MAP.juns[id], year, S.MAP.cities[id][0] + "군");
  S.citySeat = (id, year) => inYear(S.MAP.seats[id], year, S.MAP.cities[id][2]);
  // 남양군 완현
  S.fullName = (c) => (c.jun ? `${c.jun} ${c.seat}${c.seat.endsWith("현") ? "" : "현"}` : c.name);
  S.cityProv = (id) => S.MAP.cities[id][1]; // fixed, as of 220

  // Where a city or stronghold is drawn (5안 and 6안 are the same land): on
  // its cell of the terrain grid, where its roads start (js/gridgame.js;
  // moved with tools/grid-editor.html), or at its true latitude and
  // longitude when the grid has no cell for it.
  S.gridAt = (id) => {
    const M = S.MAP || (S.MAPS && S.MAPS.main);
    return (id && ((M && M.grid && M.grid.at && M.grid.at[id]) || (S.GRID_ROADS && S.GRID_ROADS.at && S.GRID_ROADS.at[id]))) || null;
  };
  S.placeXY = (id, lat, lon) => {
    const at = S.gridAt(id);
    return at ? S.geoXY(at[0], at[1]) : S.geoXY(lat, lon);
  };
  // The paintings (5안 and 6안) are drawn over the plain latitude-longitude
  // sketch of tools/mapgen.js --geo: places are where they truly are.
  const GEO = { lon0: 96, lon1: 129, lat0: 16, lat1: 43.5 };
  S.geoXY = function (lat, lon) {
    const sx = 2048 / (GEO.lon1 - GEO.lon0), sy = sx / Math.cos((32 * Math.PI) / 180);
    const top = (2048 - (GEO.lat1 - GEO.lat0) * sy) / 2;
    return [Math.round((lon - GEO.lon0) * sx), Math.round(top + (GEO.lat1 - lat) * sy)];
  };

  // The fifth painting (map5), in the look of a classic strategy game, was
  // drawn over the same sketch (tools/mapgen.js --geo --real), so the land
  // lies where it does in 4안 and the places are 4안's (the grid's cells). Each season comes in
  // 2048 and 4096: the 2048 is shown (the user's choice: the larger loses the
  // classic grain at the usual zoom), the 4096 over it once the map is
  // zoomed in close (js/ui/map.js).
  const ART5 = {
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map5/terrain_${s}.jpg`),
    hi: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map5/terrain_${s}_4096.jpg`),
    mini: "assets/map5/mini.jpg",
  };
  // The sixth painting (map6): 5안's land drawn again by the author in a
  // painted look, so the places stand where 5안's do. It took the place of
  // the fourth (4안, ink and colour; in the repository's history) as the
  // default (the user's choice, 2026-12-06).
  const ART6 = {
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map6/terrain_${s}.jpg`),
    hi: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map6/terrain_${s}_4096.jpg`),
    mini: "assets/map6/mini.jpg",
  };
  // The paintings, for the tools: n -> { image, seasons, hi }.
  S.artInfo = (n) => (n === 5 ? ART5 : n === 6 || n === 4 ? ART6 : null);

  S.MAP_ART = 6; // the painting shown (S.setMapArt)

  // Show the map in painting n (5, or 6 for anything else; 4안 is gone, 6안 is in its place):
  // the pictures and every place. hi: the same seasons at twice the size, for a close zoom.
  S.setMapArt = function (n, state) {
    const t = (S.MAP || (S.MAPS && S.MAPS.main) || {}).terrain;
    if (!t) return;
    S.MAP_ART = n === 5 ? 5 : 6;
    const A = S.MAP_ART === 5 ? ART5 : ART6;
    Object.assign(t, { image: A.seasons[1], seasons: A.seasons, mini: A.mini, hi: A.hi });
    if (!state) return;
    for (const c of Object.values(state.cities)) { const m = S.MAP.cities[c.id]; [c.x, c.y] = S.placeXY(c.id, m[3], m[4]); }
    for (const f of Object.values(state.forts || {})) [f.x, f.y] = S.placeXY(f.id, f.lat, f.lon);
  };

  // Roads between neighbouring cities, including the main passes and river
  // routes. A road may stand for the way through a commandery that is not on
  // the map (하간-거록 runs through 안평, 광양-요서 through 어양 and 우북평).
  const roads = [
    // 사례, 옹주
    ["henan", "henei"], ["henan", "hedong"], ["henan", "hongnong"], ["henan", "chenliu"],
    ["henei", "weijun"], ["henei", "shangdang"],
    ["hedong", "hongnong"], ["hedong", "shangdang"], ["hedong", "xihe"], ["hedong", "taiyuan"], ["hedong", "zuopingyi"],
    ["hongnong", "nanyang"], ["hongnong", "jingzhao"],
    ["jingzhao", "youfufeng"], ["jingzhao", "zuopingyi"],
    ["youfufeng", "hanyang"], ["youfufeng", "hanzhong"],
    // 량주
    ["longxi", "hanyang"], ["longxi", "jincheng"], ["hanyang", "jincheng"], ["hanyang", "wuwei"],
    ["jincheng", "wuwei"], ["wuwei", "zhangye"], ["zhangye", "jiuquan"],
    ["hanyang", "hanzhong"], // 기산도, 양평관
    ["longxi", "guanghan"], // 음평도
    // 병주
    ["shangdang", "taiyuan"], ["taiyuan", "xihe"], ["taiyuan", "yanmen"], ["weijun", "shangdang"],
    ["changshan", "taiyuan"], // 정형
    ["daijun", "yanmen"],
    // 유주, 요동
    ["zhuo", "guangyang"], ["zhuo", "daijun"], ["guangyang", "daijun"],
    ["guangyang", "liaoxi"], // 노룡새
    ["liaoxi", "xuantu"], ["liaodong", "xuantu"], ["liaodong", "lelang"], ["lelang", "daifang"],
    // 기주
    ["weijun", "julu"], ["weijun", "dongjun"], ["weijun", "pingyuan"],
    ["julu", "changshan"], ["julu", "hejian"], ["julu", "pingyuan"],
    ["changshan", "hejian"], ["changshan", "zhuo"], ["hejian", "zhuo"], ["hejian", "bohai"],
    ["bohai", "pingyuan"], ["dongjun", "pingyuan"],
    // 연주, 예주
    ["chenliu", "dongjun"], ["chenliu", "shanyang"], ["chenliu", "yingchuan"], ["chenliu", "qiao"],
    ["dongjun", "shanyang"], ["dongjun", "taishan"], ["shanyang", "taishan"], ["shanyang", "peiguo"], ["shanyang", "pengcheng"],
    ["yingchuan", "runan"], ["yingchuan", "nanyang"], ["yingchuan", "qiao"],
    ["runan", "qiao"], ["runan", "nanyang"], ["runan", "jiujiang"],
    ["qiao", "peiguo"], ["peiguo", "pengcheng"], ["peiguo", "jiujiang"],
    // 서주, 청주
    ["pengcheng", "xiapi"], ["pengcheng", "donghai"], ["donghai", "xiapi"], ["donghai", "guangling"], ["donghai", "beihai"],
    ["xiapi", "guangling"], ["xiapi", "jiujiang"], ["guangling", "jiujiang"],
    ["taishan", "jinan"], ["jinan", "pingyuan"], ["jinan", "qiguo"], ["qiguo", "beihai"], ["qiguo", "bohai"], ["beihai", "donglai"],
    // 형북, 형남
    ["nanyang", "xinye"], ["xinye", "xiangyang"], ["xiangyang", "nanjun"], ["xiangyang", "xincheng"], ["xiangyang", "jiangxia"],
    ["xincheng", "hanzhong"],
    ["nanjun", "badong"],
    ["changsha", "wuling"], ["changsha", "lingling"], ["changsha", "guiyang"], ["changsha", "yuzhang"],
    ["wuling", "lingling"], ["lingling", "guiyang"], ["lingling", "cangwu"], ["guiyang", "nanhai"], ["guiyang", "cangwu"],
    // 양주
    ["jiujiang", "lujiang"], ["danyang", "wujun"],
    ["kuaiji", "wujun"],
    // 익주, 남중
    ["hanzhong", "guanghan"], // 금우도: 가맹관, 검각
    ["guanghan", "shujun"], ["bajun", "guanghan"], ["bajun", "shujun"], ["bajun", "badong"],
    ["bajun", "zangke"], ["shujun", "yuexi"], ["yuexi", "yizhoujun"], ["yuexi", "zangke"], ["zangke", "yizhoujun"],
    ["yizhoujun", "yongchang"], ["yizhoujun", "jiaozhi"], ["zangke", "cangwu"],
    // 교주
    ["nanhai", "cangwu"], ["cangwu", "jiaozhi"], ["jiaozhi", "rinan"],
    // Roads that end at a stronghold: the stronghold guards them as well.
    ["zuopingyi", "tongguan"], ["yingchuan", "hulao"], ["bajun", "jiameng"], ["hefei", "ruxu"], // 합비에서 유수구로
  ];

  // The painted terrain map: the picture, 2048 x 2048, one for each season
  // (mini is a plainer one for the small maps); S.setMapArt fills in the
  // pictures of the painting shown (6안 at first).
  const terrain = { w: 2048, h: 2048 };

  S.MAPS["main"] = {
    cities,
    names,
    juns,
    seats,
    roads,
    terrain,
  };
  S.setMapArt(S.MAP_ART);
})(globalThis.SAM = globalThis.SAM || {});
