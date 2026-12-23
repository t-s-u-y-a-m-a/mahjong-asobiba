// ---------- app ----------
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = (t, o) => Tiles.svg(t, o || {});
const ROUND_LEN = 10;
const LVK = ['easy', 'normal', 'hard'];
const LVINFO = {
  easy: { name: '初級', kanji: '初', desc: 'リーチした人の捨て牌（現物）や、リーチ後に見逃した牌を見つける問題です。' },
  normal: { name: '中級', kanji: '中', desc: '現物がない場面で、スジや字牌を使って、いちばん当たりにくい牌を選びます。' },
  hard: { name: '上級', kanji: '上', desc: '壁・ノーチャンス、スジの落とし穴、2人リーチ。安全な順に3枚並べる問題も出ます。' }
};
const SEATN = s => s === 0 ? 'あなた' : DEF.SEATS[s];
const m = n => n - 1, p = n => 8 + n, s = n => 17 + n, z = k => 26 + k; // tile id helpers (z: 1東2南3西4北5白6發7中)

const S = { view: 'home', nick: '', round: null, lesson: null, practice: null, rankLv: 'easy', done: {} };
const Data = { db: null, user: null, uid: null, best: {}, history: [], ranking: [], rankState: 'loading', canWrite: null, writeFail: false, queue: Promise.resolve() };

// ----- local storage -----
const LS = 'mjdef-v1';
function loadLocal() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify({ nick: S.nick, best: Data.best, history: Data.history.slice(-100), done: S.done })); } catch (e) {} }
// ニックネームは全ゲーム共通（mahjong-kit profile.js の MJP）。以前この画面で決めた名前は、共通の名前が無いときだけ引き継ぐ
(() => { const l = loadLocal(); S.nick = MJP.adoptNick(l.nick); Data.best = l.best || {}; Data.history = l.history || []; S.done = l.done || {}; })();

// ----- cloud -----
const better = (a, b) => !b || a.score > b.score || (a.score === b.score && a.time < b.time);
function mergeHistory(list) {
  const seen = new Set(Data.history.map(h => h.at + ':' + h.lv));
  (list || []).forEach(h => { if (h && h.lv && !seen.has(h.at + ':' + h.lv)) Data.history.push(h); });
  Data.history.sort((a, b) => a.at - b.at); Data.history = Data.history.slice(-100);
  Data.history.forEach(h => { if (better(h, Data.best[h.lv])) Data.best[h.lv] = { score: h.score, correct: h.correct, time: h.time, at: h.at }; });
}
async function initCloud() {
  if (!window.claude || typeof window.claude.use !== 'function') { Data.rankState = 'off'; softRender(); return; }
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    Data.db = db; Data.user = user;
    if (user) { Data.uid = await user.id(); try { Data.canWrite = await user.can('data.write'); } catch (e) {} }
    if (!db) { Data.rankState = 'off'; softRender(); return; }
    if (Data.uid) MJP.attachCloud(db, Data.uid);
    const timer = setTimeout(() => { if (Data.rankState === 'loading') { Data.rankState = 'slow'; softRender(); } }, 10000);
    db.collection('def-scores').onSnapshot(snap => {
      if (!snap.metadata.fromCache) clearTimeout(timer);
      Data.ranking = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
      Data.rankState = 'ok';
      const mine = Data.ranking.find(r => r.id === Data.uid);
      if (mine && mine.best) LVK.forEach(k => { const b = mine.best[k]; if (b && typeof b.score === 'number' && better(b, Data.best[k])) Data.best[k] = b; });
      if (mine && mine.nick) S.nick = MJP.adoptNick(mine.nick);
      if (mine && S.nick && mine.nick !== S.nick) pushScores();
      softRender();
    }, () => { clearTimeout(timer); Data.rankState = 'error'; softRender(); });
    if (Data.uid) {
      try {
        const pr = await db.doc('data/users/' + Data.uid + '/def-progress').get();
        if (pr.exists) { const d = pr.data(); mergeHistory(d.sessions); if (d.done) Object.assign(S.done, d.done); if (d.nick) S.nick = MJP.adoptNick(d.nick); saveLocal(); }
      } catch (e) {}
    }
  } catch (e) { Data.rankState = 'off'; }
  softRender();
}
function cloudWrite(fn) { Data.queue = Data.queue.then(fn).catch(() => { Data.writeFail = true; softRender(); }); return Data.queue; }
function pushScores() {
  if (!Data.db || !Data.uid || Data.canWrite === false || !Object.keys(Data.best).length || !S.nick) return;
  const body = { nick: S.nick, best: Data.best, updatedAt: Date.now() };
  cloudWrite(() => Data.db.doc('def-scores/' + Data.uid).set(body));
}
function pushProgress() {
  if (!Data.db || !Data.uid) return;
  const body = { nick: S.nick, sessions: Data.history.slice(-100), done: S.done };
  Data.queue = Data.queue.then(() => Data.db.doc('data/users/' + Data.uid + '/def-progress').set(body)).catch(() => {});
}

// ---------- drawing helpers ----------
function tilesRow(arr, o = {}) {
  return `<span class="tiles ${o.sm ? 'sm' : ''}">${arr.map((t, i) => `<span class="${(o.hl || []).includes(i) ? 'hl' : (o.dim || []).includes(i) ? 'dim' : ''}">${T(t, { side: o.side === i })}</span>`).join('')}</span>`;
}
function meterHTML(d) {
  const L = DEF.level(d);
  const segs = [1, 2, 3, 4, 5].map(i => `<i style="${i <= L.n ? `background:var(--lv${L.n})` : ''}"></i>`).join('');
  return `<span class="meter"><span class="seg5" aria-hidden="true">${segs}</span><span style="color:var(--lv${L.n})">${L.label}</span></span>`;
}
function catLabel(pp) { return DEF.CAT[DEF.catOf(pp)] + (pp.onechance && !pp.abs ? '・ワンチャンス' : '') + (pp.koku && !pp.abs && DEF.catOf(pp) === 'honor' ? '・4枚見え' : ''); }

function boardHTML(q, hlTile) {
  const b = q.board;
  const rOrder = b.riichi.slice().sort((x, y) => x.turn - y.turn);
  const seats = [...rOrder.map(r => r.seat), ...[1, 2, 3].filter(st => !rOrder.some(r => r.seat === st)), 0];
  const cards = seats.map(st => {
    const r = b.riichi.find(x => x.seat === st);
    const idx = r ? rOrder.indexOf(r) : -1;
    const items = b.events.filter(e => e.seat === st).map(e => {
      const dots = rOrder.filter(x => e.turn > x.turn).length;
      const side = !!r && e.turn === r.turn;
      return `<span class="rt ${hlTile === e.t ? 'hl' : ''}">${T(e.t, { side })}<span class="dots">${'<i></i>'.repeat(dots)}</span></span>`;
    });
    const rows = [];
    for (let i = 0; i < items.length; i += 6) rows.push(`<div class="rv-row">${items.slice(i, i + 6).join('')}</div>`);
    const tag = r ? `<span class="chip acc">リーチ${rOrder.length > 1 ? '（' + (idx + 1) + '人目）' : ''}</span>` : '';
    return `<div class="river ${r ? 'riichi' : ''} ${st === 0 ? 'me' : ''}"><div class="rv-h">${st === 0 ? 'あなた' : DEF.SEATS[st]}${tag}</div><div class="rv-rows">${rows.join('')}</div></div>`;
  }).join('');
  const multi = rOrder.length > 1;
  const legend = `<div class="legend"><span><i class="ex-side"></i>横向き＝リーチ宣言牌</span><span><i class="ex-dot"></i>＝${multi ? `1人目（${DEF.SEATS[rOrder[0].seat]}）のリーチ後に捨てた牌、<i class="ex-dot"></i><i class="ex-dot"></i>＝2人目（${DEF.SEATS[rOrder[1].seat]}）のリーチ後にも捨てた牌` : 'リーチ後に捨てられた牌'}</span></div>`;
  return `<div class="board"><div class="rivers">${cards}</div>${legend}</div>`;
}

function handHTML(q, st) {
  const h = q.board.hand, done = st.answered;
  const selKinds = st.sel.map(i => h[i]);
  const ans = q.kind === 'order' ? q.answer : [q.answer];
  return `<div class="hand-pick" role="group" aria-label="あなたの手牌">${h.map((t, i) => {
    let cls = st.sel.includes(i) ? 'sel' : '';
    if (done) { if (ans.includes(t)) cls += ' right'; else if (selKinds.includes(t)) cls += ' wrong'; }
    const no = q.kind === 'order' && st.sel.includes(i) ? `<span class="badge">${st.sel.indexOf(i) + 1}</span>` : '';
    return `<button class="ht ${cls}" type="button" data-ht="${i}" ${done ? 'disabled' : ''} aria-pressed="${st.sel.includes(i)}">${no}${T(t)}</button>`;
  }).join('')}</div>`;
}

function questionHTML(q, st, ctx) {
  const multi = q.board.riichi.length > 1;
  const ask = q.kind === 'order'
    ? '安全な順に3枚えらんでください（いちばん安全な牌から順にタップ）'
    : `${multi ? 'リーチした2人の両方に対して、' : ''}この中でいちばん安全な牌はどれ？`;
  const need = q.kind === 'order' ? 3 : 1;
  const btn = st.answered ? '' : `<button class="btn block" data-act="${ctx}-submit" type="button" ${st.sel.length === need ? '' : 'disabled'}>${q.kind === 'order' ? (st.sel.length < 3 ? `あと${3 - st.sel.length}枚えらぶ` : 'この順番で決定') : (st.sel.length ? 'この牌を切る' : '牌をえらんでください')}</button>`;
  return `<div class="card">${boardHTML(q)}</div>
    <div class="card"><h2 class="q-title">${ask}</h2>${handHTML(q, st)}${btn}</div>`;
}

// ---------- explanations ----------
function reasonList(t, pp, q) {
  const who = SEATN(pp.seat);
  if (pp.abs === 'genbutsu') return [`<b>現物</b>：${who}が自分で捨てている牌です。自分で捨てた牌ではロンできない（フリテン）ので、${who}には<b>絶対に当たりません</b>。`];
  if (pp.abs === 'minogashi') return [`<b>リーチ後の見逃し</b>：${who}のリーチのあとに${SEATN(pp.by)}が捨てて、ロンされなかった牌です。リーチ後の見逃しはずっとフリテンなので、${who}には<b>絶対に当たりません</b>。`];
  const inHand = q.board.hand.filter(x => x === t).length, onTable = pp.vis - inHand;
  const out = [];
  if (MJ.isHonor(t)) {
    out.push('字牌は両面・カンチャンの形がないので、当たるのは<b>単騎・シャンポン</b>だけです。');
    out.push(`場に${onTable}枚＋あなたの手に${inHand}枚＝${pp.vis}枚見えていて、のこりは${pp.unseen}枚。` + (pp.unseen >= 2 ? '単騎とシャンポンの両方がありえます。' : pp.unseen === 1 ? 'シャンポンは作れないので、当たるのは単騎だけです。' : '4枚とも見えているので、ふつうの待ちでは当たりません（国士無双という特別な役だけは例外）。'));
    return out;
  }
  const n = MJ.numOf(t), su = MJ.SUIT[MJ.suitOf(t)], nm = k => MJ.KNUM[k - 1];
  const base = t - n + 1;
  pp.sides.forEach(sd => {
    const shape = `${nm(sd.hold[0])}${nm(sd.hold[1])}${su}の両面待ち（${nm(Math.min(n, sd.other))}・${nm(Math.max(n, sd.other))}待ち）`;
    if (sd.state === 'suji') {
      const own = q.board.events.some(e => e.seat === pp.seat && e.t === base + sd.other - 1);
      out.push(`<b>スジ</b>：${who}が${nm(sd.other)}${su}を${own ? '捨てている' : 'リーチ後に見逃している'}ので、${shape}ではロンできません。`);
    } else if (sd.state === 'kabe') out.push(`<b>壁</b>：${nm(sd.wall)}${su}が4枚とも見えているので、${shape}はありえません（ノーチャンス）。`);
    else if (sd.state === 'one') out.push(`<b>ワンチャンス</b>：${nm(sd.wall)}${su}が3枚見えているので、${shape}は少なめです。でも、ありえます。`);
    else out.push(`${shape}に<b>当たる可能性があります</b>（スジでも壁でもない）。`);
  });
  const others = pp.shapes.filter(x => x !== 'ryan').map(x => ({ kan: 'カンチャン', pen: 'ペンチャン', shan: 'シャンポン', tan: '単騎' }[x]));
  const ryanOpen = pp.shapes.includes('ryan');
  if (others.length) out.push(ryanOpen ? `ほかに${others.join('・')}にも当たることがあります。` : `両面待ちには当たりませんが、${others.join('・')}には当たることがあります。スジや壁は「当たりにくい」だけで、絶対ではありません。`);
  else if (!ryanOpen) out.push('ふつうの待ちではほとんど当たりませんが、現物ではないので「絶対」ではありません。');
  return out;
}
function tileCard(t, E, q, label) {
  const ev = E.ev[t];
  const multi = ev.per.length > 1;
  const items = ev.per.map(pp => {
    const lines = reasonList(t, pp, q);
    return multi ? `<li><b>${DEF.SEATS[pp.seat]}に対して（${catLabel(pp)}）</b><br>${lines.join('<br>')}</li>` : lines.map(l => `<li>${l}</li>`).join('');
  }).join('');
  const tags = multi ? '' : `<span class="chip sm">${catLabel(ev.per[0])}</span>`;
  return `<div class="tcard"><div class="tbig">${T(t)}</div>
    <div class="row between"><span class="who">${label}：${MJ.tileName(t)}</span>${tags}</div>
    <div>${meterHTML(ev.danger)}${ev.abs ? ' <span class="abs-tag">現物・見逃し＝絶対に当たらない</span>' : ''}</div>
    <ul>${items}</ul></div>`;
}
function allSafety(E, q) {
  return `<details class="more"><summary>手牌ぜんぶの安全度を見る</summary><div class="allsafe">${E.order.map((t, i) => {
    const ev = E.ev[t];
    const cats = ev.per.map(pp => (ev.per.length > 1 ? DEF.SEATS[pp.seat] + '：' : '') + catLabel(pp)).join('／');
    return `<div class="r">${T(t)}<span><b>${i + 1}位</b> ${cats}</span>${meterHTML(ev.danger)}</div>`;
  }).join('')}</div><p class="note">安全度は、見えている牌から考えられる待ちの形をもとにした目安です。「絶対に当たらない」は現物とリーチ後の見逃しだけです。</p></details>`;
}
function evalOf(q) { if (!q._E) q._E = DEF.evalHand(q.board); return q._E; }
function judge(q, kinds) {
  if (q.kind === 'order') return kinds.length === 3 && kinds.every((k, i) => k === q.answer[i]);
  return kinds[0] === q.answer;
}
function explainHTML(q, kinds) {
  const E = evalOf(q);
  const ok = judge(q, kinds);
  if (q.kind === 'order') {
    return `<div class="cmp">${q.answer.map((t, i) => tileCard(t, E, q, `正解の${i + 1}番目`)).join('')}</div>
      <p class="small">あなたの順番：${kinds.length ? tilesRow(kinds, { sm: true }) : '（未回答）'}</p>${allSafety(E, q)}`;
  }
  const mine = kinds[0];
  return `<div class="cmp">${ok ? tileCard(mine, E, q, 'あなたが選んだ牌（正解）') : (mine !== undefined ? tileCard(mine, E, q, 'あなたが選んだ牌') : '') + tileCard(q.answer, E, q, '正解の牌')}</div>${allSafety(E, q)}`;
}

// ---------- quiz round ----------
let timerId = null;
function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    const r = S.round, el = document.getElementById('qtime');
    if (!r || r.st.answered || !el) return;
    el.textContent = ((performance.now() - r.st.t0) / 1000).toFixed(0) + '秒';
  }, 250);
}
function newQ(mode) { return DEF.generate(mode) || DEF.generate(mode === 'genbutsu' || mode === 'minogashi' ? 'genbutsu' : 'mid') || DEF.generate('genbutsu'); }
function startRound(lv) {
  const modes = DEF.LEVELS[lv].modes();
  S.round = { lv, modes, i: 0, score: 0, correct: 0, time: 0, wrong: [], q: newQ(modes[0]), st: { sel: [], answered: false, t0: performance.now() } };
  S.view = 'quiz'; render(); window.scrollTo(0, 0); startTimer();
}
function submitRound() {
  const r = S.round, q = r.q, st = r.st;
  if (st.answered) return;
  const sec = Math.round((performance.now() - st.t0) / 100) / 10;
  const kinds = st.sel.map(i => q.board.hand[i]);
  const ok = judge(q, kinds);
  const speed = ok ? Math.max(0, Math.min(50, Math.round(50 * (1 - (sec - 5) / 40)))) : 0;
  const pts = ok ? 100 + speed : 0;
  st.answered = true; st.ok = ok; st.pts = pts; st.speed = speed; st.sec = sec; st.kinds = kinds;
  r.time += sec; r.score += pts; if (ok) r.correct++; else r.wrong.push({ no: r.i + 1, q, kinds });
  stopTimer(); render();
  const fb = document.getElementById('fb'); if (fb) fb.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function nextRound() {
  const r = S.round;
  r.i++;
  if (r.i >= ROUND_LEN) { finishRound(); return; }
  r.q = newQ(r.modes[r.i]); r.st = { sel: [], answered: false, t0: performance.now() };
  render(); window.scrollTo(0, 0); startTimer();
}
function finishRound() {
  const r = S.round;
  const rec = { lv: r.lv, score: r.score, correct: r.correct, time: Math.round(r.time), at: Date.now() };
  r.newBest = better(rec, Data.best[r.lv]);
  Data.history.push(rec); Data.history = Data.history.slice(-100);
  if (r.newBest) Data.best[r.lv] = { score: rec.score, correct: rec.correct, time: rec.time, at: rec.at };
  saveLocal(); pushProgress(); if (r.newBest) pushScores();
  S.view = 'result'; render(); window.scrollTo(0, 0);
  // 役ガチャで使うメダル：1回遊ぶと3枚＋正解1問につき1枚、自己ベストで＋5枚
  MJP.earn(3 + r.correct + (r.newBest ? 5 : 0), r.newBest ? '守備クイズ・自己ベスト' : '守備クイズ');
}
function toggleSel(st, q, i) {
  const h = q.board.hand;
  if (q.kind === 'order') {
    const same = st.sel.findIndex(j => h[j] === h[i]);
    if (same >= 0) st.sel.splice(same, 1);
    else if (st.sel.length < 3) st.sel.push(i);
  } else st.sel = st.sel[0] === i ? [] : [i];
}

// ---------- lessons ----------
const LESSONS = [
  { id: 'genbutsu', title: '現物', short: 'リーチした人が捨てている牌は、その人には当たらない', mode: 'genbutsu', body: () => `
    <p>リーチした人の河（捨て牌）にある牌を<b>現物（げんぶつ）</b>といいます。</p>
    <p>麻雀には「自分で捨てた牌と同じ牌ではロンできない」という<b>フリテン</b>のルールがあります。だから現物は、その人には<b>絶対に当たりません</b>。</p>
    <div class="fig"><div class="cap">対面がリーチ。対面の河に五筒がある</div>
      <div class="line">${tilesRow([z(1), z(4), m(9), p(5), s(2), z(6)], { hl: [3], side: 5 })}</div>
      <div class="line"><span>あなたの手にも五筒</span>${tilesRow([p(5)], { hl: [0] })}<span class="arrow">→</span><span class="mark-ok">対面には絶対に当たらない</span></div></div>
    <div class="callout">現物は「その人に」安全な牌です。ほかの人もリーチしているときは、その人の河も見て確かめましょう。</div>
    <h3>見つけ方のコツ</h3>
    <ul><li>まずリーチした人の河を、手牌と見くらべる</li><li>リーチ宣言牌（横向きの牌）やリーチ後に捨てた牌も、もちろん現物</li></ul>` },
  { id: 'minogashi', title: 'リーチ後の見逃し', short: 'リーチ後にだれかが捨てて、ロンされなかった牌も当たらない', mode: 'minogashi', body: () => `
    <p>リーチしたあとは手を変えられません。リーチのあとに<b>ほかの人が捨てた牌でロンしなかった</b>ら、その人はそれ以降もその牌ではロンできません（リーチ後の見逃しは、ずっとフリテン）。</p>
    <div class="fig"><div class="cap">流れの例</div>
      <div class="line"><span>① 対面がリーチ</span>${tilesRow([s(7)], { side: 0 })}</div>
      <div class="line"><span>② 上家が三索を捨てる</span>${tilesRow([s(3)], { hl: [0] })}<span class="arrow">→</span><span>対面はロンしなかった</span></div>
      <div class="line"><span>③ あなたの三索</span>${tilesRow([s(3)], { hl: [0] })}<span class="arrow">→</span><span class="mark-ok">対面には絶対に当たらない</span></div></div>
    <p>このクイズでは、リーチのあとに捨てられた牌の下に<b>点（・）</b>がついています。リーチした人以外の河の、点がついた牌をさがしましょう。</p>
    <div class="callout">リーチ<b>前</b>の見逃しは、次に自分の番が来るまでのあいだだけ（同巡内フリテン）。ずっと安全なのは、リーチ<b>後</b>の見逃しです。</div>` },
  { id: 'suji', title: 'スジ', short: '両面待ちの形から、当たりにくい牌を見つける', mode: 'suji', body: () => `
    <p>いちばん多い待ちは<b>両面待ち（リャンメン）</b>です。たとえば三四萬を持っていると、二萬と五萬の2種類で和了れます。</p>
    <div class="fig"><div class="line">${tilesRow([m(3), m(4)])}<span class="arrow">→ 待ち</span>${tilesRow([m(2), m(5)])}</div></div>
    <p>もしリーチした人が<b>五萬を捨てていたら</b>、この形はフリテンなので<b>二萬でもロンできません</b>。だから「五萬が捨てられていれば、二萬と八萬は両面待ちでは当たらない」といえます。これを<b>スジ</b>といいます。</p>
    <div class="fig"><div class="cap">スジの組み合わせ（同じ色の牌どうし）</div>
      <table class="sujitab"><tr><th>捨てられた牌</th><th>スジになる牌</th></tr>
      <tr><td>4</td><td>1 と 7</td></tr><tr><td>5</td><td>2 と 8</td></tr><tr><td>6</td><td>3 と 9</td></tr>
      <tr><td>1 と 7</td><td>4（中スジ）</td></tr><tr><td>2 と 8</td><td>5（中スジ）</td></tr><tr><td>3 と 9</td><td>6（中スジ）</td></tr></table></div>
    <h3>中スジと片スジ</h3>
    <p>4・5・6は両面待ちが<b>2通り</b>あります。五萬なら「三四萬（二・五待ち）」と「六七萬（五・八待ち）」。</p>
    <div class="fig">
      <div class="line">${tilesRow([m(2), m(8)], { hl: [0, 1] })}<span>が両方捨てられている</span><span class="arrow">→</span>${tilesRow([m(5)])}<span class="mark-ok">中スジ</span></div>
      <div class="line">${tilesRow([m(2)], { hl: [0] })}<span>だけ捨てられている</span><span class="arrow">→</span>${tilesRow([m(5)])}<span class="mark-ng">片スジ（六七萬の両面には当たる）</span></div></div>
    <div class="callout">スジは「両面待ちでは当たらない」だけ。<b>絶対に安全ではありません</b>。次のレッスンで落とし穴を見ます。</div>` },
  { id: 'trap', title: 'スジの落とし穴', short: 'スジでも、単騎・シャンポン・カンチャン・ペンチャンには当たる', mode: 'trap', body: () => `
    <p>五萬が捨てられていて、二萬はスジ。でも、次のような形なら二萬で当たります。</p>
    <div class="fig">
      <div class="line"><span>カンチャン</span>${tilesRow([m(1), m(3)])}<span class="arrow">→</span>${tilesRow([m(2)], { hl: [0] })}</div>
      <div class="line"><span>単騎</span>${tilesRow([m(2)])}<span class="arrow">→</span>${tilesRow([m(2)], { hl: [0] })}</div>
      <div class="line"><span>シャンポン</span>${tilesRow([m(2), m(2), p(9), p(9)])}<span class="arrow">→</span>${tilesRow([m(2)], { hl: [0] })}</div></div>
    <p>三萬・七萬のスジは、さらに<b>ペンチャン</b>にも当たります。</p>
    <div class="fig"><div class="line"><span>ペンチャン</span>${tilesRow([m(1), m(2)])}<span class="arrow">→</span>${tilesRow([m(3)], { hl: [0] })}</div></div>
    <p>だから同じスジでも、当たる形が少ない順に <b>1・9のスジ ＞ 2・8のスジ ＞ 3・7のスジ</b> と安全です。</p>
    <div class="callout">スジより、<b>見えている枚数が多い字牌</b>や<b>壁</b>のほうが安全なこともよくあります。スジだけで決めないのがコツです。</div>` },
  { id: 'kabe', title: '壁（ノーチャンス）', short: '4枚見えている牌があると、それを使う両面待ちはない', mode: 'kabe', body: () => `
    <p>九萬で当たる両面待ちは「七八萬」の形だけ。八萬で当たる両面待ちは「六七萬」の形だけです。どちらも<b>七萬</b>が必要です。</p>
    <div class="fig"><div class="cap">七萬が4枚とも見えている（河とあなたの手を合わせて）</div>
      <div class="line">${tilesRow([m(7), m(7), m(7), m(7)])}<span class="arrow">→</span>${tilesRow([m(8), m(9)], { hl: [0, 1] })}<span class="mark-ok">両面待ちでは当たらない</span></div></div>
    <p>このように、4枚見えていて形が作れないことを<b>ノーチャンス</b>、見えている牌を<b>壁</b>といいます。</p>
    <p>3枚見えているときは、残りの1枚をリーチした人が持っていないと形が作れません。これを<b>ワンチャンス</b>といい、少し当たりにくくなります。</p>
    <div class="callout">壁も「両面待ちでは当たらない」だけ。単騎やシャンポンには当たることがあります。見えている枚数には、<b>自分の手牌も入れて</b>数えます。</div>` },
  { id: 'honor', title: '字牌の安全度', short: '字牌は単騎かシャンポンでしか当たらない', mode: 'honor', body: () => `
    <p>東南西北白發中の<b>字牌</b>は、順番につながらないので両面・カンチャン・ペンチャンの形がありません。当たるのは<b>単騎</b>と<b>シャンポン</b>だけです。</p>
    <div class="fig">
      <div class="line"><span>単騎</span>${tilesRow([z(1)])}<span class="arrow">→</span>${tilesRow([z(1)], { hl: [0] })}</div>
      <div class="line"><span>シャンポン</span>${tilesRow([z(1), z(1), s(5), s(5)])}<span class="arrow">→</span>${tilesRow([z(1)], { hl: [0] })}</div></div>
    <p>大事なのは<b>のこりの枚数</b>です。のこり ＝ 4 −（場に見えている枚数 ＋ 自分の手にある枚数）。</p>
    <div class="fig">
      <div class="line"><b>のこり2枚以上</b><span>単騎もシャンポンもありえる</span></div>
      <div class="line"><b>のこり1枚</b><span>シャンポンは作れない → 単騎だけ</span></div>
      <div class="line"><b>のこり0枚</b><span>ふつうの待ちでは当たらない（国士無双だけ例外）</span></div></div>
    <div class="fig"><div class="cap">例：東が場に2枚、あなたの手に1枚</div>
      <div class="line">${tilesRow([z(1), z(1)], { dim: [] })}<span>＋</span>${tilesRow([z(1)], { hl: [0] })}<span class="arrow">→</span><span class="mark-ok">のこり1枚、当たるのは単騎だけ</span></div></div>
    <div class="callout">まだ1枚も見えていない字牌（生牌）は、のこり3枚。単騎もシャンポンもありえるので、思ったより安全ではありません。</div>` },
  { id: 'order', title: '安全度の順番', short: '現物 ＞ 字牌 ＞ 中スジ ＞ 片スジ・壁 ＞ 無スジ', mode: 'order', body: () => `
    <p>ここまでの考え方を、安全な順にならべると、おおまかに次のようになります。</p>
    ${ladderHTML()}
    <ul>
      <li>「絶対に当たらない」といえるのは<b>現物</b>と<b>リーチ後の見逃し</b>だけ。</li>
      <li>それ以外は「当たりにくい」順番の目安です。場面によって入れかわることもあります。</li>
      <li>同じスジでも 1・9 ＞ 2・8 ＞ 3・7。字牌はのこりの枚数が少ないほど安全。</li>
      <li>2人がリーチしているときは、<b>両方に</b>安全かどうかで考えます。</li>
    </ul>` }
];
function ladderHTML() {
  const rows = [[5, '現物・見逃し', '絶対に当たらない'], [4, '字牌（のこり少ない）', '単騎・シャンポンだけ'], [3, '中スジ・1・9のスジ', '両面には当たらない'], [2, '片スジ・壁', '両面の片方だけ消える'], [0, '無スジ', 'いちばん危ない']];
  return `<ul class="ladder">${rows.map(([lv, a, b], i) => `<li><span class="lbar" style="background:var(--lv${lv});width:${100 - i * 18}%"></span><span><b>${a}</b> <span class="small muted">${b}</span></span></li>`).join('')}</ul>`;
}

// ---------- views ----------
function vHome() {
  const card = k => {
    const b = Data.best[k], I = LVINFO[k];
    return `<div class="card step"><div class="step-no">${I.kanji}</div>
      <div class="eyebrow">${I.name}・10問</div>
      <h2>${I.name}クイズ</h2>
      <p class="small muted">${I.desc}</p>
      <div class="best">${b ? `自己ベスト <b class="num">${b.score}</b> 点（${b.correct}/10問・${b.time}秒）` : 'まだ記録がありません'}</div>
      <button class="btn" data-start="${k}" type="button">スタート</button></div>`;
  };
  const doneN = LESSONS.filter(l => S.done[l.id]).length;
  return `<div class="hello"><h1>${S.nick ? '<span data-noruby>' + esc(S.nick) + '</span>さん、' : ''}振り込まない練習をしよう</h1><button class="linkbtn" data-act="nick" type="button">ニックネームを変える</button></div>
    <div class="card"><div class="row between"><div class="eyebrow">まずはレッスン</div><span class="chip">${doneN}/${LESSONS.length} 完了</span></div>
      <p class="small">現物・スジ・壁など、リーチに対して安全な牌を選ぶ考え方を7つのテーマで学べます。</p>
      <button class="btn ghost" data-v="learn" type="button" style="align-self:flex-start">レッスンを開く</button></div>
    ${LVK.map(card).join('')}
    <div class="card"><div class="eyebrow">スコアのつけ方</div><p class="small">1問正解で100点、早く答えるとスピードボーナス（最大50点）。1回10問で最高1500点です。</p></div>`;
}
function vLearn() {
  return `<h2 style="font-size:20px">レッスン</h2><p class="small muted">やさしい説明 → 図解 → 練習問題の順に進みます。</p>
    <div class="lesson-list">${LESSONS.map((l, i) => `<button class="lesson-item" type="button" data-lesson="${i}"><span class="lno">${MJ.KNUM[i]}</span><span><h3>${l.title}</h3><p>${l.short}</p></span><span class="done">${S.done[l.id] ? '完了' : ''}</span></button>`).join('')}</div>`;
}
function vLesson() {
  const i = S.lesson, l = LESSONS[i], P = S.practice;
  let prac = '';
  if (P && P.q) {
    const st = P.st;
    prac = `<div class="eyebrow">練習問題 ${P.n}</div>${questionHTML(P.q, st, 'prac')}`;
    if (st.answered) {
      prac += `<div class="fb ${st.ok ? 'ok' : 'ng'} pop" id="fb"><span class="verdict">${st.ok ? '正解！' : '残念…'}</span>${explainHTML(P.q, st.kinds)}
        <div class="row"><button class="btn" data-act="prac-more" type="button">もう1問</button>${i < LESSONS.length - 1 ? `<button class="btn ghost" data-lesson="${i + 1}" type="button">次のレッスンへ</button>` : '<button class="btn ghost" data-v="home" type="button">クイズに挑戦</button>'}</div></div>`;
    }
  } else prac = '<p class="muted">問題を作っています…</p>';
  return `<button class="linkbtn" data-v="learn" type="button" style="align-self:flex-start">← レッスン一覧</button>
    <article class="card lesson"><div class="eyebrow">レッスン${MJ.KNUM[i]}</div><h2>${l.title}</h2>${l.body()}</article>
    ${prac}`;
}
function openLesson(i) {
  S.lesson = i; S.view = 'lesson';
  S.practice = { n: 1, q: newQ(LESSONS[i].mode), st: { sel: [], answered: false } };
  render(); window.scrollTo(0, 0);
}
function vQuiz() {
  const r = S.round, q = r.q, st = r.st;
  const head = `<div class="qhead"><div class="row between"><span class="chip felt">${LVINFO[r.lv].name}クイズ</span><span class="scorebox num">${r.score}点</span></div>
    <div class="row between small muted"><span>${r.i + 1} / ${ROUND_LEN} 問目</span><span id="qtime" class="num">${st.answered ? st.sec.toFixed(1) + '秒' : '0秒'}</span></div>
    <div class="bar"><i style="width:${(r.i / ROUND_LEN) * 100}%"></i></div></div>`;
  let fb = '';
  if (st.answered) {
    const last = r.i >= ROUND_LEN - 1;
    fb = `<div class="fb ${st.ok ? 'ok' : 'ng'} pop" id="fb" aria-live="polite">
      <div class="row between"><span class="verdict">${st.ok ? '正解！' : '残念…'}</span>${st.ok ? `<span class="small num">+${st.pts}点（正解100${st.speed ? ` ＋ スピード${st.speed}` : ''}）</span>` : ''}</div>
      ${explainHTML(q, st.kinds)}
      <button class="btn block" data-act="next" type="button">${last ? '結果を見る' : '次の問題へ'}</button></div>`;
  }
  return `${head}${questionHTML(q, st, 'round')}${fb}
    <button class="linkbtn" data-act="quit" type="button" style="align-self:center">このラウンドをやめる</button>`;
}
function vResult() {
  const r = S.round;
  const wr = r.wrong.map(w => {
    const q = w.q, E = evalOf(q);
    const ansTxt = q.kind === 'order' ? q.answer.map(MJ.tileName).join(' → ') : MJ.tileName(q.answer);
    const mine = w.kinds.length ? (q.kind === 'order' ? w.kinds.map(MJ.tileName).join(' → ') : MJ.tileName(w.kinds[0])) : '未回答';
    return `<details class="wr"><summary><span>第${w.no}問　${q.kind === 'order' ? '安全な順に3枚' : 'いちばん安全な牌'}${q.board.riichi.length > 1 ? '（2人リーチ）' : ''}</span><span class="small muted">あなた：${mine} → 正解：<b style="color:var(--accent)">${ansTxt}</b></span></summary>
      <div class="body">${boardHTML(q)}<div><div class="small muted">あなたの手牌</div>${tilesRow(q.board.hand, { sm: true, hl: q.board.hand.map((t, i) => (q.kind === 'order' ? q.answer : [q.answer]).includes(t) ? i : -1).filter(i => i >= 0) })}</div>${explainHTML(q, w.kinds)}</div></details>`;
  }).join('');
  const b = Data.best[r.lv] || {};
  return `<div class="card" style="align-items:center;text-align:center">
      <div class="eyebrow">${LVINFO[r.lv].name}クイズの結果</div>
      <div class="bigscore">${r.score}</div><div class="muted">点</div>
      ${r.newBest ? '<span class="chip gold">自己ベスト更新！</span>' : ''}
      <div class="stats" style="width:100%"><div class="stat"><b>${r.correct}/10</b><span>正解</span></div><div class="stat"><b>${Math.round(r.time)}秒</b><span>回答時間</span></div><div class="stat"><b>${b.score ?? r.score}</b><span>自己ベスト</span></div></div>
      <div class="row" style="justify-content:center"><button class="btn" data-start="${r.lv}" type="button">もう一度</button><button class="btn ghost" data-v="home" type="button">ホームへ</button><button class="btn ghost" data-v="rank" type="button">ランキング</button></div>
      ${Data.writeFail ? '<p class="note">このリンクではランキングに登録できませんでした。記録はこの端末に保存しています。</p>' : ''}</div>
    <div class="card"><h3>間違えた問題の見直し</h3>${r.wrong.length ? `<p class="small muted">${r.wrong.length}問あります。タップすると盤面と解説が開きます。</p>${wr}` : '<p>全問正解です。おみごと！</p>'}</div>`;
}
function fmtDate(t) { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; }
function vRank() {
  const k = S.rankLv;
  let body;
  if (Data.rankState === 'off') body = '<p class="muted">この画面では共有ランキングを読み込めません（サインインして開くと見られます）。自分の記録はこの端末に保存されています。</p>';
  else if (Data.rankState === 'error') body = '<p class="muted">ランキングを読み込めませんでした。時間をおいて開き直してください。</p>';
  else if (Data.rankState === 'loading') body = '<p class="muted">読み込み中…</p>';
  else {
    const list = Data.ranking.filter(r => r.best && r.best[k] && typeof r.best[k].score === 'number')
      .sort((a, b) => b.best[k].score - a.best[k].score || (a.best[k].time || 0) - (b.best[k].time || 0)).slice(0, 50);
    body = (Data.rankState === 'slow' ? '<p class="note">サーバーにつながりにくいため、表示が古いかもしれません。</p>' : '') +
      (list.length ? `<div class="rank">${list.map((r, i) => `<div class="rk ${r.id === Data.uid ? 'me' : ''}"><div class="pos ${i === 0 ? 'p1' : ''}">${i + 1}</div><div style="min-width:0"><div class="nm" data-noruby>${esc(String(r.nick || 'ななしさん').slice(0, 12))}${r.id === Data.uid ? ' <span class="chip felt sm">あなた</span>' : ''}</div><div class="sub">${Number(r.best[k].correct) || 0}/10問・${Number(r.best[k].time) || 0}秒・${fmtDate(r.best[k].at)}</div></div><div class="sc">${Number(r.best[k].score) || 0}</div></div>`).join('')}</div>`
        : '<p class="muted">まだだれも記録していません。最初の1位になりましょう！</p>');
  }
  const ro = Data.canWrite === false || Data.writeFail ? '<p class="note">このリンクでは、ランキングを見ることはできますが、スコアの登録はできません。</p>' : '';
  return `<h2 style="font-size:20px">ランキング</h2><p class="small muted">リンクを開いたみんなの、難易度ごとのハイスコアです。同じ点数なら回答時間が短い人が上になります。</p>
    <div class="seg" role="group" aria-label="難易度">${LVK.map(x => `<button type="button" data-rl="${x}" aria-pressed="${x === k}">${LVINFO[x].name}</button>`).join('')}</div>
    <div class="card">${body}${ro}</div>`;
}
function chartSVG(list) {
  if (!list.length) return '';
  const W = 320, H = 120, pad = 26, top = 1500, bw = (W - pad - 6) / 12;
  const y = v => H - 18 - (v / top) * (H - 30);
  let g = `<line x1="${pad}" x2="${W}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--line)"/><line x1="${pad}" x2="${W}" y1="${y(top)}" y2="${y(top)}" style="stroke:var(--line)" stroke-dasharray="2 3"/><text x="${pad - 4}" y="${y(top) + 3}" text-anchor="end">1500</text><text x="${pad - 4}" y="${y(0) + 3}" text-anchor="end">0</text>`;
  list.forEach((sx, i) => { const x = pad + 4 + i * bw, last = i === list.length - 1; g += `<rect x="${x}" y="${y(sx.score)}" width="${bw - 4}" height="${Math.max(1, y(0) - y(sx.score))}" rx="2" style="fill:${last ? 'var(--gold)' : 'var(--felt)'}" opacity="${last ? 1 : .75}"/>`; });
  g += `<text x="${pad + 4}" y="${H - 4}">古い</text><text x="${W}" y="${H - 4}" text-anchor="end">最新</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="最近のスコアの推移">${g}</svg>`;
}
function vRecord() {
  const cards = LVK.map(k => {
    const hs = Data.history.filter(h => h.lv === k);
    const b = Data.best[k];
    const acc = hs.length ? Math.round(hs.reduce((a, h) => a + h.correct, 0) / (hs.length * ROUND_LEN) * 100) : 0;
    const r5 = hs.slice(-5), p5 = hs.slice(-10, -5);
    const avg = a => a.reduce((x, h) => x + h.score, 0) / a.length;
    const trend = r5.length && p5.length ? Math.round(avg(r5) - avg(p5)) : null;
    return `<div class="card"><div class="row between"><h3>${LVINFO[k].name}クイズ</h3>${trend !== null ? `<span class="chip ${trend >= 0 ? 'felt' : ''}">直近5回 ${trend >= 0 ? '+' : ''}${trend}点</span>` : ''}</div>
      <div class="stats"><div class="stat"><b>${b ? b.score : '—'}</b><span>自己ベスト</span></div><div class="stat"><b>${hs.length}</b><span>プレイ回数</span></div><div class="stat"><b>${hs.length ? acc + '%' : '—'}</b><span>正解率</span></div></div>
      ${hs.length ? chartSVG(hs.slice(-12)) : '<p class="small muted">まだプレイしていません。</p>'}</div>`;
  }).join('');
  const store = Data.db && Data.uid && !Data.writeFail ? '記録はアカウントに保存され、ほかの端末でも見られます。' : 'この画面では記録をこの端末だけに保存しています。';
  return `<h2 style="font-size:20px">自分の成績</h2><p class="small muted">${store}</p>${cards}`;
}

// ---------- render ----------
function render() {
  const app = $('#app');
  const V = { home: vHome, learn: vLearn, lesson: vLesson, quiz: vQuiz, result: vResult, rank: vRank, record: vRecord }[S.view];
  app.innerHTML = V();
  const inQuiz = S.view === 'quiz';
  $('#tabs').hidden = inQuiz;
  app.classList.toggle('noq', inQuiz);
  const tabOf = S.view === 'lesson' ? 'learn' : S.view;
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.v === tabOf ? 'page' : 'false'));
  if (!S.nick && !$('#layer').innerHTML) openNick(true);
}
function softRender() { if (['home', 'rank', 'record', 'result'].includes(S.view)) render(); }
function openGuide() {
  $('#layer').innerHTML = `<div class="overlay" data-close="1"><div class="card" role="dialog" aria-modal="true" aria-label="安全度の目安">
    <div class="row between"><h2 style="font-size:18px">安全度の目安</h2><button class="btn ghost" data-close="1" type="button" style="padding:6px 14px">とじる</button></div>
    ${ladderHTML()}
    <p class="small">「絶対に当たらない」のは<b>現物</b>と<b>リーチ後の見逃し</b>だけ。スジ・壁・字牌は「当たりにくい」だけです。</p></div></div>`;
}
function closeLayer() { $('#layer').innerHTML = ''; }
function openNick(first) {
  $('#layer').innerHTML = `<div class="overlay"><form class="card" id="nickForm">
    <div class="eyebrow">${first ? 'はじめまして' : 'ニックネーム'}</div>
    <h2 style="font-size:19px">${first ? 'ニックネームを入れてください' : 'ニックネームを変える'}</h2>
    <p class="small muted">ランキングに表示される名前です（12文字まで）。麻雀あそび場の全ゲームで同じ名前を使います。</p>
    <div class="field"><label for="nickIn">ニックネーム</label><div class="box"><input id="nickIn" maxlength="12" autocomplete="nickname" value="${esc(S.nick)}" placeholder="例：ベタオリ名人"></div></div>
    <p class="small" id="nickErr" style="color:var(--ng)" hidden>ニックネームを1文字以上入れてください。</p>
    <div class="row">${first ? '' : '<button class="btn ghost" type="button" data-close="1">やめる</button>'}<button class="btn" type="submit">${first ? 'はじめる' : '保存する'}</button></div></form></div>`;
  setTimeout(() => { const i = $('#nickIn'); if (i) i.focus(); }, 50);
}

document.addEventListener('click', e => {
  const t = e.target.closest('button, .overlay');
  if (!t) return;
  if (t.classList.contains('overlay')) { if (e.target === t && t.dataset.close) closeLayer(); return; }
  const d = t.dataset;
  if (d.close) { closeLayer(); return; }
  if (d.v) { if (S.view === 'quiz') stopTimer(); S.view = d.v; render(); window.scrollTo(0, 0); return; }
  if (d.start) { startRound(d.start); return; }
  if (d.lesson !== undefined) { openLesson(+d.lesson); return; }
  if (d.rl) { S.rankLv = d.rl; render(); return; }
  if (d.ht !== undefined) {
    const i = +d.ht;
    if (S.view === 'quiz' && S.round && !S.round.st.answered) { toggleSel(S.round.st, S.round.q, i); render(); }
    else if (S.view === 'lesson' && S.practice && !S.practice.st.answered) { const y = window.scrollY; toggleSel(S.practice.st, S.practice.q, i); render(); window.scrollTo(0, y); }
    return;
  }
  if (d.act === 'round-submit') { submitRound(); return; }
  if (d.act === 'prac-submit') {
    const P = S.practice, st = P.st; if (st.answered) return;
    st.kinds = st.sel.map(i => P.q.board.hand[i]); st.ok = judge(P.q, st.kinds); st.answered = true;
    if (st.ok && !S.done[LESSONS[S.lesson].id]) { S.done[LESSONS[S.lesson].id] = true; saveLocal(); pushProgress(); MJP.earn(5, "守備レッスン"); }
    const y = window.scrollY; render(); window.scrollTo(0, y);
    const fb = document.getElementById('fb'); if (fb) fb.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (d.act === 'prac-more') {
    const P = S.practice; P.n++; P.q = newQ(LESSONS[S.lesson].mode); P.st = { sel: [], answered: false };
    render(); const el = document.querySelector('.lesson'); if (el) window.scrollTo(0, el.offsetTop + el.offsetHeight - 40);
    return;
  }
  if (d.act === 'next') { nextRound(); return; }
  if (d.act === 'quit') { stopTimer(); S.round = null; S.view = 'home'; render(); return; }
  if (d.act === 'nick') { openNick(false); return; }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'nickForm') {
    const v = $('#nickIn').value.trim().slice(0, 12);
    if (!v) { $('#nickErr').hidden = false; return; }
    MJP.setNick(v); S.nick = MJP.nick(); saveLocal(); closeLayer(); pushScores(); pushProgress(); render();
  }
});
// 別のゲームやクラウドで共通のニックネームが変わったら、この画面にも反映してランキングの名前も直す
MJP.onChange(() => {
  if (MJP.nick() === S.nick) return;
  S.nick = MJP.nick(); saveLocal(); pushScores(); pushProgress();
  const f = document.getElementById("nickForm"); if (f && !$("#nickIn").value.trim()) closeLayer();
  softRender();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('nickForm')) closeLayer(); });
$('#openGuide').addEventListener('click', openGuide);

render();
initCloud();
