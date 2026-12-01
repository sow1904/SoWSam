// Hand fixes on the terrain grid (C안). Edited with tools/grid-editor.html
// (it saves this whole file), or by hand. Read by js/gridroads.js.
//   places: [id, name, lat, lon, kind, note?]  new places not in the game yet
//   at:     { id: [col, row] }  a place moved to another cell (e.g. the right bank)
//   cells:  [col, row, kind]  kind: plain hill rough mountain wall | ford | cost (1-255)
//   add:    [a, b, note?]  a road the grid must have, even through another place
//   block:  [a, b, note?]  a road the grid must not have
// The names after // are written by the editor from the ids.
(function () {
  const S = (globalThis.SAM = globalThis.SAM || {});
  S.GRID_FIX = {
    places: [
      ["guandu", "관도", 34.73, 114, "fort", "연진에서 허도로 가는 길목 (2026-11-28)"],
    ],
    at: {
      wuchang: [177, 150], // 무창
    },
    cells: [],
    add: [
      ["guanghan", "longxi", "음평도"], // 광한–농서
      ["jiaozhi", "yizhoujun", "남중 연결"], // 교지–익주군
      ["yuexi", "zangke", "남중 연결"], // 월수–장가
      ["jingzhao", "tongguan", "위수 남안, 화음을 지나는 길"], // 장안–동관
      ["chencang", "hanzhong", "진창도(고도): 한신의 암도진창"], // 진창–한중
      ["cangwu", "zangke", "남중 연결"], // 창오–장가
      ["qiao", "yingchuan", "진국을 지나는 길"], // 초군–허도
      ["hanzhong", "wuzhang", "포사도(사곡)"], // 한중–오장원
    ],
    block: [
      ["henan", "shangdang", "하내를 거침"], // 낙양–상당
      ["bohai", "liaoxi", "유주(광양)를 거침"], // 발해–요서
      ["shangdang", "zuopingyi", "하동을 거침"], // 상당–빙익
      ["lingling", "zangke", "길이 없음"], // 영릉–장가
      ["taiyuan", "zuopingyi", "하동을 거침"], // 태원–빙익
      ["bajun", "wuling", "길이 없음"], // 파군–무릉
      ["badong", "luogu", "대파산과 진령"], // 파동–낙곡
      ["badong", "ziwu", "대파산과 진령"], // 파동–자오곡
      ["badong", "hanzhong", "대파산"], // 파동–한중
      ["hongnong", "xincheng", "진령, 복우산"], // 홍농–신성
      ["kuaiji", "yuzhang", "길이 없음"], // 회계–예장
    ],
  };
})();
