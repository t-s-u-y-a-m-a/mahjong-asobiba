// 第1段階：判定ロジックのテスト
// 実行方法：node tests/core.test.js  または  mahjong-cpu.html を開いたブラウザのコンソールに貼り付け
// mj-core は共通エンジン（<script data-mj="engine">、mahjong-kit の engine.js）の上に作られているので、先にそれを読む
(function () {
const isNode = typeof require === 'function' && typeof window === 'undefined';
const MJ = isNode ? (() => {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'mahjong-cpu.html'), 'utf8');
  const engine = html.match(/<script data-mj="engine">([\s\S]*?)<\/script>/)[1];
  const code = html.match(/<script id="mj-core">([\s\S]*?)<\/script>/)[1];
  return new Function(engine + '\n;\n' + code + '; return MJ;')();
})() : globalThis.MJ;
const out = [];
const log = (...a) => { out.push(a.join(' ')); console.log(...a); };

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) log('NG', name, '\n   got ', JSON.stringify(got), '\n   want', JSON.stringify(want));
}
// "123m456p789s1122z" → 種類の配列（z: 1=東 … 7=中）
function kinds(str) {
  const out = []; let buf = [];
  for (const ch of str) {
    if (/[0-9]/.test(ch)) buf.push(+ch);
    else { const base = { m: 0, p: 9, s: 18, z: 27 }[ch]; for (const n of buf) out.push(base + n - 1); buf = []; }
  }
  return out;
}
const C = str => { const c = new Array(34).fill(0); for (const k of kinds(str)) c[k]++; return c; };
const names = ks => ks.map(MJ.tileName).join(' ');

// ---- 和了判定 ----
eq('通常の和了', MJ.isAgari(C('123m456p789s11122z')), true);
eq('七対子', MJ.isAgari(C('1133m2255p7799s11z')), true);
eq('同じ牌4枚は七対子にならない', MJ.isAgari(C('1111m2255p7799s11z')), false);
eq('国士無双', MJ.isAgari(C('19m19p19s12345677z')), true);
eq('和了ではない', MJ.isAgari(C('123m456p789s11123z')), false);
eq('一盃口＋七対子形', MJ.isAgari(C('112233m445566p11z')), true);
eq('13枚は和了でない', MJ.isAgari(C('123m456p789s1112z')), false);

// ---- 待ち ----
eq('単騎とシャボ', names(MJ.waits(C('123456789m1112p'))), '二筒 三筒');
eq('両面', names(MJ.waits(C('123m456p789s23s11z'))), '一索 四索');
eq('嵌張', names(MJ.waits(C('123m456p789s13s11z'))), '二索');
eq('辺張', names(MJ.waits(C('123m456p789s12s11z'))), '三索');
eq('九蓮宝燈 9面待ち', MJ.waits(C('1112345678999m')).length, 9);
eq('国士13面待ち', MJ.waits(C('19m19p19s1234567z')).length, 13);
eq('国士 単騎', names(MJ.waits(C('19m19p19s1234566z'))), '中');
eq('七対子 単騎', names(MJ.waits(C('1133m2255p7799s1z'))), '東');
eq('ノベタン', names(MJ.waits(C('123m456p789s1234s'))), '一索 四索');
eq('自分で4枚使う牌は待ちにならない（純カラ）', MJ.waits(C('123m456p789s1111z')).length, 0);
eq('ノーテン', MJ.waits(C('159m159p159s1234z')).length, 0);

// ---- シャンテン数 ----
eq('和了 = -1', MJ.shanten(C('123m456p789s11122z')), -1);
eq('テンパイ = 0', MJ.shanten(C('123m456p789s1112z')), 0);
eq('1シャンテン', MJ.shanten(C('123m456p78s11z579p')), 1);
eq('2シャンテン', MJ.shanten(C('123m456p78s11z59p3s')), 2);
eq('七対子 14枚で打牌すればテンパイ', MJ.shanten(C('1133m2255p7799s12z')), 0);
eq('国士 13種', MJ.shanten(C('19m19p19s1234567z')), 0);
eq('バラバラ', MJ.shanten(C('147m258p369s1234z')) >= 5, true);

// ---- フリテン ----
function setup(handStr, riverKinds = []) {
  const s = MJ.newGame(); MJ.startHand(s);
  s.dealer = 0;
  const used = new Set();
  const take = k => { for (let i = 0; i < 4; i++) { const id = k * 4 + i; if (!used.has(id)) { used.add(id); return id; } } throw new Error('tile'); };
  s.players[0].hand = kinds(handStr).map(take);
  s.players[0].river = riverKinds.map(k => ({ id: take(k), riichi: false }));
  s._take = take;
  return s;
}
// あなた：両面待ち 1索・4索
{
  const s = setup('123m456p789s23s11z');
  s.lastDiscard = { seat: 3, id: s._take(18) };       // 上家が一索
  eq('ロンできる', MJ.canRon(s, 0), true);
  s.lastDiscard = { seat: 3, id: s._take(20) };       // 三索（待ちではない）
  eq('待ちでない牌はロン不可', MJ.canRon(s, 0), false);
}
{
  const s = setup('123m456p789s23s11z', [21]);         // 自分で四索を捨てている
  s.lastDiscard = { seat: 3, id: s._take(18) };
  eq('捨て牌フリテン（他の待ちを捨てていてもロン不可）', MJ.canRon(s, 0), false);
  eq('フリテン情報', MJ.furitenInfo(s, 0).river, true);
}
{
  // 同巡内フリテン：見逃し → 次の自分の打牌まで不可 → 打牌で解除
  const s = setup('123m456p789s23s11z');
  s.lastDiscard = { seat: 1, id: s._take(18) };
  s.phase = 'humanRon'; s.ronSeat = 0;
  MJ.humanSkipRon(s);
  s.lastDiscard = { seat: 2, id: s._take(21) };
  eq('同巡内フリテン', MJ.canRon(s, 0), false);
  // 自分のツモ→打牌（待ちを崩さない字牌）
  const extra = s._take(33);
  s.players[0].hand.push(extra); s.drawn = extra; s.turn = 0; s.phase = 'act';
  MJ.doDiscard(s, 0, extra, false);
  s.lastDiscard = { seat: 1, id: s._take(21) };
  eq('自分の打牌で同巡内フリテン解除', MJ.canRon(s, 0), true);
}
{
  // リーチ後の見逃し → ずっとフリテン、ツモは可
  const s = setup('123m456p789s23s11z');
  s.players[0].riichi = true;
  s.lastDiscard = { seat: 1, id: s._take(18) };
  s.phase = 'humanRon'; s.ronSeat = 0;
  MJ.humanSkipRon(s);
  const extra = s._take(33);
  s.players[0].hand.push(extra); s.drawn = extra; s.turn = 0; s.phase = 'act';
  MJ.doDiscard(s, 0, extra, false);
  s.lastDiscard = { seat: 1, id: s._take(21) };
  eq('リーチ後見逃しフリテンは解除されない', MJ.canRon(s, 0), false);
  const t = s._take(21);
  s.players[0].hand.push(t); s.drawn = t; s.turn = 0; s.phase = 'act';
  eq('フリテンでもツモ和了はできる', MJ.canTsumo(s, 0), true);
}
{
  // リーチ：切ってテンパイが残る牌だけ
  const s = setup('123m456p789s23s11z');
  const extra = s._take(33); s.players[0].hand.push(extra); s.drawn = extra; s.turn = 0; s.phase = 'act';
  eq('リーチで切れる牌', names(MJ.riichiKinds(s.players[0].hand)), '中');
  eq('リーチ可能', MJ.canRiichi(s, 0), true);
  s.players[0].points = 900;
  eq('1000点未満はリーチ不可', MJ.canRiichi(s, 0), false);
  s.players[0].points = 25000; s.wall = s.wall.slice(0, 3);
  eq('残り3枚ではリーチ不可', MJ.canRiichi(s, 0), false);
}
{
  // リーチ宣言牌でロンされたら供託は出ない
  const s = setup('123m456p789s23s11z');
  s.players[1].hand = []; // 下家の手は使わない
  const extra = s._take(33); s.players[0].hand.push(extra); s.drawn = extra; s.turn = 0; s.phase = 'act';
  MJ.doDiscard(s, 0, extra, true);
  s.ronQueue = []; MJ.step(s); // 誰もロンしない → 成立
  eq('リーチ成立で1000点供託', [s.players[0].points, s.kyotaku, s.players[0].riichi], [24000, 1, true]);
}

// ---- AI同士で多数の局を回して整合性を確認 ----
{
  let hands = 0, wins = 0, draws = 0, errors = 0, riichis = 0;
  const t0 = Date.now();
  const g = MJ.newGame(); g.players[0].ai = true; MJ.startHand(g);
  while (hands < 300) {
    let guard = 0;
    while (g.phase !== 'result') {
      const ev = MJ.step(g);
      if (ev && ev.kind === 'riichi') riichis++;
      // 牌の総数は常に136
      const n = g.wall.length + g.dead.length + g.players.reduce((a, p) => a + p.hand.length + p.river.length, 0);
      if (n !== 136) { errors++; log('tile count', n, g.phase); break; }
      if (++guard > 2000) { errors++; log('stuck'); break; }
    }
    const r = g.result;
    if (r.type === 'ryukyoku') draws++;
    else {
      wins++;
      const hand = r.hand.concat([r.tile]);
      if (!MJ.isAgari(MJ.counts(hand))) { errors++; log('bad win'); }
    }
    hands++;
    MJ.nextHand(g);
  }
  eq('300局 AI対局でエラーなし', errors, 0);
  log(`  300局: 和了 ${wins} / 流局 ${draws} / リーチ ${riichis} / ${Date.now() - t0}ms`);
}

log(`${pass} 件成功, ${fail} 件失敗`);
if (isNode) process.exit(fail ? 1 : 0);
return out.join('\n');
})();
