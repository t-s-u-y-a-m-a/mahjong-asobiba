// mahjong-kit エンジンのテスト
//   node scripts/test_engine.js                       … 組み込みテスト
//   node scripts/test_engine.js path/to/engine.js     … アプリに組み込んだ別のエンジン（同じ API）を試す
//   node scripts/test_engine.js --quiz path/to/役当てクイズ.html … クイズの QUESTIONS の想定役と照合
globalThis.MJ_TEST_RESULT = (function () {
const isNode = typeof require === "function" && typeof window === "undefined";
let MJ, quizHtml = null;
if (isNode) {
  const fs = require("fs"), path = require("path");
  const args = process.argv.slice(2);
  const qi = args.indexOf("--quiz");
  if (qi >= 0) quizHtml = fs.readFileSync(args.splice(qi, 2)[1], "utf8");
  MJ = require(path.resolve(args[0] || path.join(__dirname, "..", "assets", "engine.js")));
} else { MJ = globalThis.MJ; quizHtml = globalThis.MJ_QUIZ_HTML || null; }
const out = [];
const log = (...a) => { out.push(a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" ")); console.log(...a); };

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) log("NG", name, '\n   got ', JSON.stringify(got), '\n   want', JSON.stringify(want));
}
const C = s => MJ.toCounts(MJ.parse(s));
const names = ks => ks.map(MJ.tileName).join(' ');
const ids = r => r ? (r.isYakuman ? r.yakuman : r.yaku).map(y => y.id).sort() : null;

// ---- 文字列 ----
eq('parse', MJ.parse('123m9p1z7z'), [0, 1, 2, 17, 27, 33]);
eq('toStr', MJ.toStr(MJ.parse('11z123m9p')), '123m9p11z');
eq('ドラ表示 九萬→一萬', MJ.doraOf(8), 0);
eq('ドラ表示 北→東', MJ.doraOf(30), 27);
eq('ドラ表示 中→白', MJ.doraOf(33), 31);

// ---- 和了判定 ----
eq('通常の和了', MJ.isAgari(C('123m456p789s11122z')), true);
eq('七対子', MJ.isAgari(C('1133m2255p7799s11z')), true);
eq('同じ牌4枚は七対子にならない', MJ.isAgari(C('1111m2255p7799s11z')), false);
eq('国士無双', MJ.isAgari(C('19m19p19s12345677z')), true);
eq('和了ではない', MJ.isAgari(C('123m456p789s11123z')), false);
eq('13枚は和了でない', MJ.isAgari(C('123m456p789s1112z')), false);
eq('分解の重複なし（三連刻）', MJ.decompose(C('111222333m11z')).length, 2);

// ---- 待ち ----
eq('単騎とシャボ', names(MJ.waits(C('123456789m1112p'))), '二筒 三筒');
eq('両面', names(MJ.waits(C('123m456p789s23s11z'))), '一索 四索');
eq('嵌張', names(MJ.waits(C('123m456p789s13s11z'))), '二索');
eq('辺張', names(MJ.waits(C('123m456p789s12s11z'))), '三索');
eq('九蓮宝燈 9面待ち', MJ.waits(C('1112345678999m')).length, 9);
eq('国士13面待ち', MJ.waits(C('19m19p19s1234567z')).length, 13);
eq('七対子 単騎', names(MJ.waits(C('1133m2255p7799s1z'))), '東');
eq('純カラは待ちにしない', MJ.waits(C('123m456p789s1111z')).length, 0);
eq('ノーテン', MJ.waits(C('159m159p159s1234z')).length, 0);

// ---- シャンテン ----
eq('和了 = -1', MJ.shanten(C('123m456p789s11122z')), -1);
eq('テンパイ = 0', MJ.shanten(C('123m456p789s1112z')), 0);
eq('1シャンテン', MJ.shanten(C('123m456p78s11z579p')), 1);
eq('2シャンテン', MJ.shanten(C('123m456p78s11z59p3s')), 2);
eq('七対子', MJ.shanten(C('1133m2255p7799s12z')), 0);
eq('国士', MJ.shanten(C('19m19p19s1234567z')), 0);
eq('副露1つ', MJ.shanten(C('456p789s1112z'), 1) , 0);

// ---- 役・符・点数 ----
const A = o => MJ.analyze(MJ.makeHand(o));
let r;
r = A({ hand: '234m567p55p789s23s', win: '1s', riichi: 1, round: 0, seat: 1 });
eq('リーチ平和 ロン 30符', [ids(r), r.fu, r.han, r.pay.text], [['pinfu', 'riichi'], 30, 2, '2000点']);
r = A({ hand: '234m567p55p789s23s', win: '1s', tsumo: 1, round: 0, seat: 1 });
eq('平和ツモ 20符', [ids(r), r.fu, r.pay.text], [['pinfu', 'tsumo'], 20, '400-700']);
r = A({ hand: '234m567p34s88s', win: '5s', melds: [{ type: 'chi', s: '678m' }], round: 0, seat: 1 });
eq('喰いタン 鳴き平和形ロンは30符', [ids(r), r.fu, r.pay.text], [['tanyao'], 30, '1000点']);
r = A({ hand: '1133m2255p7799s1z', win: '1z', riichi: 1, round: 0, seat: 0 });
eq('親 リーチ七対子 25符', [ids(r), r.fu, r.pay.text], [['chiitoi', 'riichi'], 25, '4800点']);
r = A({ hand: '19m19p19s1234567z', win: '1m', tsumo: 1, seat: 1 });
eq('国士', [ids(r), r.pay.text], [['kokushi'], '8000-16000']);
r = A({ hand: '111m333p555s777s1z', win: '1z', tsumo: 1 });
eq('四暗刻 単騎ツモ', ids(r), ['suuankou']);
r = A({ hand: '111m333p555s77s11z', win: '7s', round: 0, seat: 1 });
eq('シャンポンのロンは四暗刻にならない（対々和＋三暗刻）', ids(r), ['sanankou', 'toitoi']);
r = A({ hand: '1112345678999m', win: '5m' });
eq('九蓮宝燈', ids(r), ['chuuren']);
r = A({ hand: '123m123m55p789p11s', win: '1s', riichi: 1, round: 0, seat: 1 });
eq('一盃口（ロン）', ids(r), ['iipeikou', 'riichi']);
r = A({ hand: '22m555z666z777z11s', win: '1s' });
eq('大三元', ids(r), ['daisangen']);
r = A({ hand: '234m234p34s99s', win: '2s', melds: [{ type: 'pon', s: '777z', side: 1 }], round: 0, seat: 1, dora: 2 });
eq('中のみ＋ドラ2 鳴き 30符3翻', [ids(r), r.fu, r.han, r.pay.text], [['chun', 'sanshoku'], 30, 4, '7700点']);
r = A({ hand: '123m456p789s11z23s', win: '4s', round: 0, seat: 1 });
eq('役なし', r && r.valid, false);
eq('和了形でない', A({ hand: '123m456p789s1z234s', win: '9s' }), null);
eq('子 30符4翻 ロン', MJ.payment(30, 4, false, false).text, '7700点');
eq('親 40符3翻 ツモ', MJ.payment(40, 3, true, true).text, '2600オール');
eq('子 5翻 満貫', MJ.payment(30, 5, false, false).limit, '満貫');

// ---- 生成した手の整合性 ----
MJ.setRandom(MJ.mulberry32(42));
let genErr = 0;
for (let i = 0; i < 300; i++) {
  const g = MJ.genHand({ dora: true });
  const n = g.hand.concealed.length + g.hand.melds.reduce((a, m) => a + 3, 0);
  if (n !== 14 || !g.res.valid) genErr++;
  const cnt = {}; [...g.hand.concealed, ...g.hand.melds.flatMap(m => m.tiles)].forEach(t => cnt[t] = (cnt[t] || 0) + 1);
  if (Object.values(cnt).some(x => x > 4)) genErr++;
}
MJ.setRandom();
eq('genHand 300手 すべて14枚・役あり・5枚目なし', genErr, 0);

// ---- 役当てクイズの問題と照合（任意） ----
if (quizHtml) {
  const html = quizHtml;
  const m = html.match(/const QUESTIONS = (\[[\s\S]*?\n\]);/);
  if (!m) { log('QUESTIONS が見つかりません'); fail++; }
  else {
    const Q = new Function('return ' + m[1])();
    let ng = 0;
    for (const q of Q) {
      const res = A(q);
      const got = ids(res), exp = q.expect.slice().sort();
      if (JSON.stringify(got) !== JSON.stringify(exp)) { ng++; log("NG quiz", q.id, 'got', got, 'want', exp); }
    }
    eq(`役当てクイズ ${Q.length}問の想定役と一致`, ng, 0);
  }
}

log(`${pass} 件成功, ${fail} 件失敗`);
if (isNode) process.exit(fail ? 1 : 0);
return { pass, fail, log: out.join("\n") };
})();
