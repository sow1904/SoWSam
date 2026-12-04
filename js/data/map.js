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

  // Map projection. The far west and the far south are squeezed so the
  // contested heartland gets most of the space. Used for the drawn outline;
  // a map with a terrain picture is warped to fit the picture instead.
  S.MAP_SIZE = { w: 2060, h: 1840 };
  S.projectPlain = function (lat, lon) {
    const lo = lon >= 103 ? lon : 103 - (103 - lon) * 0.45;
    const la = lat >= 25 ? lat : 25 - (25 - lat) * 0.5;
    return [Math.round((lo - 98.5) * 72 + 40), Math.round((42.8 - la) * 80 + 40)];
  };
  S.project = function (lat, lon) {
    const t = S.MAP && S.MAP.terrain;
    if (!t) return S.projectPlain(lat, lon);
    if (!t.warp) t.warp = S.makeWarp(t.anchors);
    const [x, y] = t.warp(lat, lon);
    const sp = t.spread;
    const d = sp ? Math.hypot(x - sp.x, y - sp.y) : Infinity;
    if (d >= (sp ? sp.r : 0)) return [x, y];
    const f = 1 + (sp.k - 1) * (1 - d / sp.r);
    return [Math.round(sp.x + (x - sp.x) * f), Math.round(sp.y + (y - sp.y) * f)];
  };
  // Where a city or stronghold is drawn: set by hand, or projected; then,
  // with the second painting (S.MAP_ART 2), carried over onto it.
  // Each painting keeps its own places, set by hand in tools/map-editor.html
  // (?art=2, ?art=4); a place not set there is carried over (2안) or put at
  // its true latitude and longitude (4안).
  S.placeXY = (id, lat, lon) => S.MAP_ART === 4 || S.MAP_ART === 5 ? (ART4.pos[id] || S.geoXY(lat, lon))
    : S.MAP_ART === 2 ? (ART2.pos[id] || S.artXY((S.MAP && S.MAP.terrain && S.MAP.terrain.pos[id]) || S.project(lat, lon)))
    : (S.MAP && S.MAP.terrain && S.MAP.terrain.pos[id]) || S.project(lat, lon);
  // The fourth painting (map4) was drawn over the plain latitude-longitude
  // sketch of tools/mapgen.js --geo: places are where they truly are.
  const GEO = { lon0: 96, lon1: 129, lat0: 16, lat1: 43.5 };
  S.geoXY = function (lat, lon) {
    const sx = 2048 / (GEO.lon1 - GEO.lon0), sy = sx / Math.cos((32 * Math.PI) / 180);
    const top = (2048 - (GEO.lat1 - GEO.lat0) * sy) / 2;
    return [Math.round((lon - GEO.lon0) * sx), Math.round(top + (GEO.lat1 - lat) * sy)];
  };
  const ART4 = {
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map4/terrain_${s}.jpg`),
    mini: "assets/map4/mini.jpg",
    // places moved by hand from their true latitude and longitude (tools/map-editor.html?art=4)
    pos: {
      henei: [1071, 620], hedong: [935, 627], dongjun: [1216, 595], taishan: [1330, 570], weijun: [1141, 560],
      julu: [1180, 473], bohai: [1331, 417], lelang: [1844, 318], pengcheng: [1340, 668], guangling: [1482, 796],
      donghai: [1428, 653], qiguo: [1397, 481], beihai: [1446, 535], donglai: [1542, 475], youfufeng: [729, 666],
      jiuquan: [171, 266], zhangye: [319, 328], nanyang: [1025, 772], xinye: [1033, 834], xiangyang: [1001, 864],
      nanjun: [1024, 979], changsha: [1069, 1136], wuchang: [1165, 995], hulao: [1077, 661], hangu: [979, 662],
      tongguan: [883, 680], chencang: [701, 690], hefei: [1318, 877], wuzhang: [733, 699], luogu: [762, 709],
      wulin: [1093, 1013], chanling: [1022, 1028], baqiu: [1068, 1065], shiyang: [1139, 961], chaisang: [1242, 1030],
      chibi: [1119, 1007], wankou: [1306, 973], ruxu: [1371, 915], niuzhu: [1396, 890], guabu: [1433, 847],
      louxian: [1562, 883], shangyu: [1576, 992], changyang: [1559, 439], liekou: [1805, 381],
    },
  };
  // The fifth painting (map5), in the look of a classic strategy game, was
  // drawn over the same sketch (tools/mapgen.js --geo --real), so the land
  // lies where it does in 4안 and the places are 4안's. Each season comes in
  // 2048 and 4096: the 2048 is shown (the user's choice: the larger loses the
  // classic grain at the usual zoom), the 4096 over it once the map is
  // zoomed in close (js/ui/map.js).
  const ART5 = {
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map5/terrain_${s}.jpg`),
    hi: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map5/terrain_${s}_4096.jpg`),
    mini: "assets/map5/mini.jpg",
  };
  // The paintings, for the map editor: n -> { image, pos }.
  S.artInfo = (n) => (n === 4 ? { image: ART4.seasons[1], pos: ART4.pos } : n === 5 ? { image: ART5.seasons[1], pos: ART4.pos }
    : n === 2 ? { image: ART2.seasons[1], pos: ART2.pos } : null);

  // ---------- the second painting (map2) ----------
  // The user is choosing between two paintings of the map. Places are set on
  // the first; the second is the same land drawn a little differently (in a
  // frame, the north pressed down), so a place on the first is carried over
  // by the landmarks found on both: each moves as the landmarks near it
  // moved (weighted by 1/d^2).
  S.MAP_ART = 1;
  const ART2 = {
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map2/terrain_${s}.jpg`),
    mini: "assets/map2/mini.jpg",
    // Where every place is drawn on it: carried over from the first painting
    // by the landmarks below, then set by hand (tools/map-editor.html?art=2).
    pos: {
      henan: [1101, 687], henei: [1159, 646], hedong: [1007, 643], hongnong: [1017, 701], yingchuan: [1167, 779],
      runan: [1287, 844], peiguo: [1435, 747], qiao: [1352, 753], chenliu: [1263, 706], dongjun: [1352, 619],
      shanyang: [1394, 679], taishan: [1467, 572], weijun: [1233, 557], julu: [1244, 476], changshan: [1202, 420],
      hejian: [1325, 417], bohai: [1409, 416], pingyuan: [1385, 475], zhuo: [1318, 342], guangyang: [1377, 304],
      daijun: [1228, 255], liaoxi: [1569, 250], liaodong: [1717, 190], xuantu: [1739, 125], lelang: [1933, 305],
      daifang: [1939, 363], shangdang: [1144, 562], taiyuan: [1107, 464], yanmen: [1102, 338], xihe: [987, 503],
      xiapi: [1524, 732], pengcheng: [1488, 672], guangling: [1635, 771], donghai: [1580, 661], qiguo: [1514, 488],
      beihai: [1584, 522], jinan: [1458, 516], donglai: [1686, 455], jingzhao: [880, 734], zuopingyi: [934, 675],
      youfufeng: [794, 696], hanyang: [676, 673], longxi: [589, 683], wuwei: [509, 503], jincheng: [521, 612],
      jiuquan: [160, 318], zhangye: [316, 384], shujun: [549, 1014], hanzhong: [802, 822], bajun: [756, 1068],
      guanghan: [619, 940], badong: [928, 964], zangke: [731, 1360], yuexi: [406, 1290], yizhoujun: [462, 1481],
      yongchang: [166, 1454], nanyang: [1103, 823], xinye: [1163, 890], xiangyang: [1157, 946], xincheng: [982, 886],
      jiangxia: [1292, 941], nanjun: [1196, 1040], wuling: [1132, 1147], lingling: [1125, 1343],
      changsha: [1257, 1209], guiyang: [1221, 1373], wuchang: [1327, 1031], jiujiang: [1461, 838],
      lujiang: [1472, 977], wujun: [1743, 916], kuaiji: [1774, 1028], danyang: [1636, 895], yuzhang: [1416, 1137],
      nanhai: [1349, 1599], cangwu: [1119, 1575], jiaozhi: [732, 1784], rinan: [737, 1949], hulao: [1148, 691],
      hangu: [1055, 694], tongguan: [967, 710], chencang: [778, 733], yangping: [722, 815], jiameng: [753, 871],
      jiange: [704, 895], yiling: [1104, 1005], yijing: [1321, 374], hefei: [1471, 894], wuzhang: [812, 744],
      luogu: [839, 755], ziwu: [879, 760], wulin: [1244, 1060], chanling: [1185, 1113], baqiu: [1218, 1142],
      shiyang: [1315, 988], chaisang: [1438, 1071], chibi: [1287, 1048], wankou: [1476, 1021], ruxu: [1564, 926],
      niuzhu: [1588, 891], guabu: [1622, 851], louxian: [1772, 886], shangyu: [1827, 1006], changyang: [1657, 426],
      tajin: [1664, 342], liekou: [1896, 370],
    },
    // [x, y on the first, x, y on the second]
    pairs: [
      [1090, 180, 1000, 285], // 하투의 북동쪽 굽이
      [860, 140, 745, 235], // 하투의 북서쪽 굽이
      [578, 500, 500, 600], // 금성 부근의 황하
      [1022, 628, 975, 695], // 동관
      [1150, 612, 1100, 685], // 호로관 북쪽의 황하
      [1290, 598, 1290, 615], // 복양 부근의 황하
      [1406, 500, 1400, 525], // 제남 북쪽의 황하
      [1528, 388, 1544, 440], // 황하 하구
      [1418, 215, 1440, 355], // 발해 서쪽 해안
      [1805, 410, 1784, 460], // 산동반도 끝
      [1804, 126, 1760, 190], // 요동
      [1993, 272, 1945, 330], // 낙랑
      [1975, 342, 1915, 405], // 대방
      [1555, 760, 1554, 770], // 홍택호
      [1840, 895, 1830, 895], // 장강 하구
      [1690, 930, 1714, 930], // 태호
      [1300, 1010, 1300, 1000], // 한수가 장강에 드는 곳
      [1190, 1150, 1200, 1120], // 동정호
      [1450, 1130, 1460, 1100], // 파양호
      [740, 1090, 745, 1085], // 강주
      [580, 980, 585, 985], // 성도 평원
      [1385, 1585, 1300, 1620], // 주강 하구
      [1080, 1790, 1054, 1764], // 뇌주반도 끝
      [1060, 1890, 1070, 1880], // 해남도
      [1860, 1580, 1864, 1524], // 대만
      [660, 1800, 730, 1800], // 홍하 삼각주
      [0, 0, 62, 62], [2048, 0, 1986, 62], [0, 2048, 62, 1986], [2048, 2048, 1986, 1986], // the frame
    ],
  };
  S.artXY = function ([x, y]) {
    if (S.MAP_ART !== 2) return [x, y];
    let wx = 0, wy = 0, w = 0;
    for (const [ox, oy, nx, ny] of ART2.pairs) {
      const d2 = (x - ox) ** 2 + (y - oy) ** 2;
      if (d2 < 1) return [nx, ny];
      const k = 1 / d2;
      wx += k * (nx - ox); wy += k * (ny - oy); w += k;
    }
    return [Math.round(x + wx / w), Math.round(y + wy / w)];
  };
  // Show the map in painting n (1, 2, 4 or 5): the pictures and every place.
  // hi: the same seasons at twice the size, for a close zoom (or null).
  S.setMapArt = function (n, state) {
    const t = (S.MAP || (S.MAPS && S.MAPS.main) || {}).terrain;
    if (!t) return;
    if (!t.art1) t.art1 = { image: t.image, seasons: t.seasons, mini: t.mini, hi: null };
    S.MAP_ART = n === 2 || n === 4 || n === 5 ? n : 1;
    Object.assign(t, S.MAP_ART === 2 ? { image: ART2.seasons[1], seasons: ART2.seasons, mini: ART2.mini, hi: null }
      : S.MAP_ART === 4 ? { image: ART4.seasons[1], seasons: ART4.seasons, mini: ART4.mini, hi: null }
      : S.MAP_ART === 5 ? { image: ART5.seasons[1], seasons: ART5.seasons, mini: ART5.mini, hi: ART5.hi } : t.art1);
    if (!state) return;
    for (const c of Object.values(state.cities)) { const m = S.MAP.cities[c.id]; [c.x, c.y] = S.placeXY(c.id, m[3], m[4]); }
    for (const f of Object.values(state.forts || {})) [f.x, f.y] = S.placeXY(f.id, f.lat, f.lon);
  };

  // A thin-plate spline through anchor points, from (lat, lon) to picture
  // pixels. A little smoothing keeps a misplaced anchor from twisting the map.
  S.makeWarp = function (anchors, smooth = 0.3) {
    const pts = anchors.map((a) => [a[3], a[2]]);
    const n = pts.length;
    const U = (r2) => (r2 > 0 ? r2 * Math.log(r2) : 0);
    const solve = (M, b) => {
      const m = M.map((row, i) => [...row, b[i]]);
      for (let c = 0; c < m.length; c++) {
        let p = c;
        for (let r = c + 1; r < m.length; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
        [m[c], m[p]] = [m[p], m[c]];
        for (let r = 0; r < m.length; r++) {
          if (r === c) continue;
          const f = m[r][c] / m[c][c];
          for (let k = c; k <= m.length; k++) m[r][k] -= f * m[c][k];
        }
      }
      return m.map((row, i) => row[m.length] / row[i]);
    };
    const M = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < n; j++) {
        const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
        row.push(U(dx * dx + dy * dy) + (i === j ? smooth : 0));
      }
      M.push([...row, 1, pts[i][0], pts[i][1]]);
    }
    for (let k = 0; k < 3; k++) M.push([...pts.map((p) => (k === 0 ? 1 : p[k - 1])), 0, 0, 0]);
    const wx = solve(M, [...anchors.map((a) => a[0]), 0, 0, 0]);
    const wy = solve(M, [...anchors.map((a) => a[1]), 0, 0, 0]);
    const at = (w, u, v) => {
      let s = w[n] + w[n + 1] * u + w[n + 2] * v;
      for (let i = 0; i < n; i++) { const dx = u - pts[i][0], dy = v - pts[i][1]; s += w[i] * U(dx * dx + dy * dy); }
      return s;
    };
    return (lat, lon) => [Math.round(at(wx, lon, lat)), Math.round(at(wy, lon, lat))];
  };

  // Rough land outline and islands, as [lat, lon] points.
  const land = [
    [45, 90], [45, 130], [34.3, 130], [34.4, 126.6], [35.0, 126.3], [36.0, 126.5], [37.6, 126.6], [37.9, 125.3],
    [38.7, 125.0], [39.6, 124.6], [39.85, 124.3], [39.9, 124.1], [39.3, 122.9], [38.8, 121.3], [39.5, 121.5],
    [40.6, 122.2], [40.9, 121.8], [40.9, 121.1], [40.0, 119.8], [39.9, 119.6], [39.0, 117.7], [38.4, 117.6],
    [37.7, 118.9], [37.2, 119.0], [37.6, 120.3], [37.8, 120.8], [37.5, 121.4], [37.5, 122.4], [37.1, 122.6],
    [36.1, 120.4], [35.4, 119.5], [34.7, 119.4], [33.8, 120.3], [31.9, 121.8], [31.2, 121.8], [30.7, 121.0],
    [30.0, 121.6], [29.9, 121.9], [28.6, 121.5], [28.0, 120.9], [26.1, 119.6], [24.5, 118.1], [23.4, 116.7],
    [22.8, 115.4], [22.3, 114.2], [22.2, 113.6], [21.2, 110.4], [20.3, 110.2], [21.5, 109.6], [21.5, 109.1],
    [21.6, 108.3], [21.0, 107.2], [20.8, 106.7], [20.0, 106.2], [19.8, 105.9], [18.7, 105.7], [17.5, 106.6],
    [16.5, 107.6], [15.5, 108.6], [13.0, 109.5], [13.0, 90],
  ];
  const islands = [
    [[20.1, 110.6], [20.0, 111.0], [19.2, 110.6], [18.3, 109.6], [18.6, 108.7], [19.6, 108.7], [20.1, 109.6]],
    [[25.3, 121.5], [24.0, 121.7], [22.0, 120.8], [23.0, 120.1], [24.6, 120.7]],
  ];
  // Yellow River (Later Han course), Wei, Han, Yangtze, Huai, Xiang, Gan, Min, Xi, Red, Liao.
  const rivers = [
    [[35.5, 102.5], [36.1, 103.8], [37.5, 105.2], [38.5, 106.3], [39.7, 106.8], [40.3, 107.0], [40.8, 108.5],
      [40.55, 110.0], [40.25, 111.2], [39.4, 111.2], [37.5, 110.6], [35.6, 110.4], [34.6, 110.3], [34.85, 111.5],
      [34.9, 112.9], [34.9, 113.6], [35.4, 114.6], [35.8, 115.1], [36.5, 115.9], [37.2, 117.0], [37.6, 118.2], [37.7, 118.9]],
    [[34.6, 105.7], [34.4, 107.2], [34.3, 108.9], [34.55, 110.2]],
    [[33.1, 106.7], [32.7, 109.0], [32.6, 110.8], [32.0, 112.1], [31.2, 112.6], [30.6, 114.3]],
    [[28.8, 104.6], [28.9, 105.4], [29.6, 106.6], [30.8, 108.4], [31.0, 109.5], [30.7, 111.3], [30.3, 112.2],
      [29.4, 113.1], [30.6, 114.3], [29.7, 116.0], [30.5, 117.0], [31.3, 118.4], [32.0, 118.8], [32.2, 119.4], [31.4, 121.6]],
    [[32.5, 113.5], [32.4, 115.0], [32.6, 116.5], [33.0, 117.5], [33.5, 118.7], [34.0, 119.8]],
    [[25.6, 111.0], [26.4, 111.6], [27.3, 112.7], [28.2, 112.9], [29.0, 112.9], [29.4, 113.1]],
    [[25.9, 114.9], [27.1, 115.0], [28.7, 115.9], [29.7, 116.0]],
    [[31.0, 103.6], [30.0, 103.9], [28.8, 104.6]],
    [[23.5, 109.0], [23.5, 111.3], [23.1, 112.5], [22.8, 113.5]],
    [[22.5, 103.9], [21.3, 105.4], [21.0, 105.9], [20.3, 106.5]],
    [[42.5, 123.5], [41.5, 122.8], [40.8, 122.2]],
  ];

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

  // The painted terrain map (assets/map/terrain_*.jpg, 2048 x 2048, one for
  // each season; mini.jpg is a plainer one for the small maps). It is a
  // picture, not a survey, so places are fitted to it: these anchors tie
  // landmarks on the picture to their real latitude and longitude, and a
  // smooth warp through them places everything else. [x, y, lat, lon]
  const terrain = {
    image: "assets/map/terrain_summer.jpg", w: 2048, h: 2048,
    seasons: ["spring", "summer", "autumn", "winter"].map((s) => `assets/map/terrain_${s}.jpg`), // S.seasonOf order
    mini: "assets/map/mini.jpg",
    anchors: [
      [1090, 180, 40.2, 111.2], // 황하 하투의 북동쪽 굽이
      [860, 140, 40.3, 107.0], // 하투의 북서쪽 굽이
      [1022, 628, 34.6, 110.3], // 동관, 위수가 황하에 드는 곳
      [1528, 388, 37.7, 118.9], // 황하 하구
      [1406, 500, 36.75, 117.0], // 황하 하류, 제남 북쪽
      [1290, 598, 35.75, 115.0], // 황하가 북동으로 꺾이는 곳 (복양 부근)
      [1150, 612, 34.9, 113.2], // 황하, 호로관 북쪽
      [1418, 215, 39.1, 117.7], // 발해 서쪽 해안
      [1805, 410, 37.4, 122.7], // 산동반도 끝
      [1840, 895, 31.4, 121.8], // 장강 하구
      [1690, 930, 31.2, 120.2], // 태호
      [1555, 760, 33.3, 118.7], // 홍택호
      [1300, 1010, 30.58, 114.28], // 한수가 장강에 드는 곳
      [1190, 1150, 29.3, 112.9], // 동정호
      [1450, 1130, 29.1, 116.3], // 파양호
      [740, 1090, 29.56, 106.55], // 가릉강이 장강에 드는 곳 (강주)
      [580, 980, 30.66, 104.06], // 성도 평원
      [780, 775, 33.07, 107.03], // 한중 분지
      [1385, 1585, 23.13, 113.26], // 주강 삼각주 머리 (번우)
      [1060, 1890, 19.2, 109.7], // 해남도
      [1080, 1790, 20.3, 110.2], // 뇌주반도 끝
      [1860, 1580, 23.7, 121.0], // 대만
      [660, 1800, 21.03, 105.85], // 홍하 삼각주
      [578, 500, 36.06, 103.83], // 금성 부근의 황하
    ],
    // The picture packs the north China plain tightly; spread places out
    // from its middle, most at the centre and not at all at the rim.
    spread: { x: 1300, y: 520, r: 380, k: 1.2 },
    // Where every city and stronghold is drawn, set by hand with tools/map-editor.html.
    // A place missing here falls back to the warp above.
    pos: {
      henan: [1136, 624], henei: [1200, 592], hedong: [1048, 590], hongnong: [1065, 638],
      yingchuan: [1244, 709], runan: [1290, 804], peiguo: [1442, 725], qiao: [1363, 727],
      chenliu: [1289, 652], dongjun: [1324, 570], shanyang: [1403, 619], taishan: [1442, 538],
      weijun: [1275, 504], julu: [1277, 425], changshan: [1227, 359], hejian: [1330, 350],
      bohai: [1412, 356], pingyuan: [1392, 439], zhuo: [1305, 264], guangyang: [1385, 240],
      daijun: [1240, 188], liaoxi: [1548, 187], liaodong: [1804, 126], xuantu: [1780, 63],
      lelang: [1993, 272], daifang: [1975, 342], shangdang: [1156, 509], taiyuan: [1125, 377],
      yanmen: [1160, 254], xihe: [1026, 443], xiapi: [1527, 718], pengcheng: [1484, 630],
      guangling: [1634, 747], donghai: [1581, 625], qiguo: [1518, 431], beihai: [1589, 452],
      jinan: [1446, 480], donglai: [1712, 406], jingzhao: [914, 676], zuopingyi: [978, 611],
      youfufeng: [853, 647], hanyang: [734, 582], longxi: [643, 572], wuwei: [596, 354],
      jincheng: [588, 476], jiuquan: [230, 172], zhangye: [366, 243], shujun: [546, 999],
      hanzhong: [792, 776], bajun: [740, 1090], guanghan: [618, 932],
      badong: [948, 968], zangke: [742, 1343], yuexi: [425, 1224], yizhoujun: [423, 1489],
      yongchang: [177, 1471], nanyang: [1164, 780], xinye: [1181, 858], xiangyang: [1165, 937], xincheng: [989, 874],
      jiangxia: [1289, 919], nanjun: [1196, 1050], wuling: [1128, 1160], lingling: [1145, 1342],
      changsha: [1237, 1223], guiyang: [1260, 1387], wuchang: [1327, 1040], jiujiang: [1466, 823],
      lujiang: [1473, 976], wujun: [1725, 914], kuaiji: [1798, 980], danyang: [1615, 882],
      yuzhang: [1429, 1160], nanhai: [1418, 1610], cangwu: [1161, 1568], jiaozhi: [712, 1813],
      rinan: [774, 1997], hulao: [1175, 630], hangu: [1101, 627], tongguan: [1021, 642],
      chencang: [844, 675], yangping: [711, 761], jiameng: [703, 833], jiange: [673, 868],
      yiling: [1115, 1015], yijing: [1317, 306], hefei: [1475, 883],
      // Ports, as the user placed them (tools/map-editor.html).
      chibi: [1288, 1058], wulin: [1249, 1075], chanling: [1185, 1139], baqiu: [1222, 1174],
      niuzhu: [1578, 882], louxian: [1772, 874], shangyu: [1852, 961],
      changyang: [1670, 375], tajin: [1731, 292], liekou: [1923, 372],
      ruxu: [1559, 914], guabu: [1609, 843],
      wankou: [1472, 1008],
      chaisang: [1427, 1075],
      shiyang: [1315, 997],
    },
  };

  const proj = (pts) => pts.map(([la, lo]) => S.project(la, lo));
  S.MAPS["main"] = {
    cities,
    names,
    juns,
    seats,
    land: proj(land),
    islands: islands.map(proj),
    rivers: rivers.map(proj),
    roads,
    terrain,
  };
})(globalThis.SAM = globalThis.SAM || {});
