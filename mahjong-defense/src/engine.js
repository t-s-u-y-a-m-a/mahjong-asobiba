// DEFENSE ENGINE START — 守備（ベタオリ）専用の判定と出題生成。
// 牌の属性・名前・乱数（pick / shuffle / mulberry32）は mahjong-kit の MJ を使う。
const DEF = (() => {
  const { isHonor, suitOf, isYao, pick, shuffle } = MJ;
  const numOf = MJ.numOf; // 数牌にだけ使う（字牌は呼ばない）
  const SEATS = ['自分', '下家', '対面', '上家'];
  const W = { ryan: 6, kan: 2, pen: 2, shan: 1.5, tan: 1, koku: 0.2 };

  // rng と MJ の乱数を同じ関数にそろえる（シード指定時に同じ列を共有するため）
  let rng = Math.random;
  const useRng = f => { rng = f || Math.random; MJ.setRandom(f); };
  const ri = (a, b) => a + MJ.rnd(b - a + 1);

  // ---------- board facts ----------
  // board = { rounds, events:[{seat,t,turn}], riichi:[{seat,turn}], hand:[14] }
  function facts(board) {
    const vis = new Array(34).fill(0);
    board.events.forEach(e => vis[e.t]++);
    board.hand.forEach(t => vis[t]++);
    const per = board.riichi.map(r => {
      const gen = new Set(), pass = new Map();
      board.events.forEach(e => {
        if (e.seat === r.seat) gen.add(e.t);
        else if (e.turn > r.turn && !pass.has(e.t)) pass.set(e.t, e.seat);
      });
      const furi = new Set([...gen, ...pass.keys()]);
      return { seat: r.seat, turn: r.turn, gen, pass, furi };
    });
    return { vis, per };
  }

  const fac = n => n <= 0 ? 0 : n === 1 ? 0.5 : 1;

  // danger of tile t against one riichi player P
  function dangerOne(t, P, vis) {
    if (P.gen.has(t)) return { seat: P.seat, abs: 'genbutsu', danger: 0 };
    if (P.pass.has(t)) return { seat: P.seat, abs: 'minogashi', danger: 0, by: P.pass.get(t) };
    const avail = x => 4 - vis[x];
    const unseen = avail(t);
    const shapes = [];
    let danger = 0;
    const res = { seat: P.seat, abs: null, unseen, vis: vis[t], shapes, sides: [] };
    if (isHonor(t)) {
      if (unseen >= 2) { shapes.push('shan'); danger += W.shan; }
      if (unseen >= 1) { shapes.push('tan'); danger += W.tan; }
      res.cat = 'honor';
    } else {
      const n = numOf(t), b = t - n + 1; // b = tile id of "1" in this suit
      const id = k => b + k - 1;
      const side = (hold, other) => {
        if (P.furi.has(id(other))) return { other, hold, state: 'suji' };
        const f = Math.min(fac(avail(id(hold[0]))), fac(avail(id(hold[1]))));
        const kabeTile = hold.find(h => avail(id(h)) <= 0);
        const oneTile = hold.find(h => avail(id(h)) === 1);
        if (f === 0) return { other, hold, state: 'kabe', wall: kabeTile };
        if (f === 0.5) return { other, hold, state: 'one', wall: oneTile, w: W.ryan * f };
        return { other, hold, state: 'open', w: W.ryan };
      };
      if (n <= 6) res.sides.push(side([n + 1, n + 2], n + 3));
      if (n >= 4) res.sides.push(side([n - 2, n - 1], n - 3));
      res.sides.forEach(s => { if (s.w) { danger += s.w; shapes.push('ryan'); } });
      if (n >= 2 && n <= 8) { const f = Math.min(fac(avail(id(n - 1))), fac(avail(id(n + 1)))); if (f) { danger += W.kan * f; shapes.push('kan'); } }
      if (n === 3 || n === 7) { const h = n === 3 ? [1, 2] : [8, 9]; const f = Math.min(fac(avail(id(h[0]))), fac(avail(id(h[1])))); if (f) { danger += W.pen * f; shapes.push('pen'); } }
      if (unseen >= 2) { shapes.push('shan'); danger += W.shan; }
      if (unseen >= 1) { shapes.push('tan'); danger += W.tan; }
      const open = res.sides.filter(s => s.state === 'open' || s.state === 'one');
      const blocked = res.sides.filter(s => s.state === 'suji' || s.state === 'kabe');
      const anyKabe = blocked.some(s => s.state === 'kabe');
      if (!open.length) res.cat = anyKabe ? 'kabe' : (res.sides.length === 2 ? 'nakasuji' : 'suji');
      else if (blocked.length) res.cat = anyKabe ? 'katakabe' : 'katasuji';
      else res.cat = 'musuji';
      res.onechance = res.sides.some(s => s.state === 'one');
    }
    if (danger < W.koku) { danger = W.koku; res.koku = true; }
    res.danger = Math.round(danger * 100) / 100;
    return res;
  }

  function evalTile(t, F) {
    const per = F.per.map(P => dangerOne(t, P, F.vis));
    const danger = per.reduce((a, p) => a + p.danger, 0);
    return { t, per, danger: Math.round(danger * 100) / 100, abs: per.every(p => p.abs) };
  }

  function evalHand(board) {
    const F = facts(board);
    const kinds = [...new Set(board.hand)];
    const ev = {};
    kinds.forEach(t => { ev[t] = evalTile(t, F); });
    const order = kinds.slice().sort((a, b) => ev[a].danger - ev[b].danger || a - b);
    return { F, ev, order };
  }

  function gapOk(a, b) { return a === 0 ? b >= W.koku : b - a >= 1.5; }

  function level(d) {
    if (d === 0) return { n: 5, label: '絶対安全' };
    if (d <= 1.2) return { n: 4, label: 'とても安全' };
    if (d <= 3) return { n: 3, label: 'かなり安全' };
    if (d <= 7) return { n: 2, label: 'まあまあ' };
    if (d <= 11.5) return { n: 1, label: 'やや危険' };
    return { n: 0, label: '危険' };
  }

  const CAT = {
    genbutsu: '現物', minogashi: 'リーチ後の見逃し', honor: '字牌', nakasuji: '中スジ', suji: 'スジ',
    kabe: '壁（ノーチャンス）', katasuji: '片スジ', katakabe: '片側が壁', musuji: '無スジ'
  };
  function catOf(p) { return p.abs || p.cat; }

  // ---------- generation ----------
  function makeWall() { return new Array(34).fill(4); }
  function drawFrom(wall, pref) {
    const pool = [];
    for (let t = 0; t < 34; t++) if (wall[t] > 0 && (!pref || pref(t))) for (let k = 0; k < wall[t]; k++) pool.push(t);
    if (!pool.length) return drawFrom(wall, null);
    const t = pick(pool); wall[t]--; return t;
  }

  function genRivers(nRiichi) {
    const wall = makeWall();
    const rounds = ri(8, 12);
    const rs = shuffle([1, 2, 3]).slice(0, nRiichi);
    const riichi = [];
    const d1 = ri(3, rounds - 3);
    riichi.push({ seat: rs[0], idx: d1 });
    if (nRiichi > 1) riichi.push({ seat: rs[1], idx: ri(Math.min(d1 + 1, rounds - 2), rounds - 2) });
    const events = [];
    let turn = 0;
    for (let i = 0; i < rounds; i++) {
      for (let s = 0; s < 4; s++) {
        const early = i < 4;
        const pref = early && rng() < 0.65 ? isYao : (rng() < 0.15 ? isHonor : null);
        const t = drawFrom(wall, pref);
        const r = riichi.find(x => x.seat === s && x.idx === i);
        if (r) r.turn = turn;
        events.push({ seat: s, t, turn, round: i });
        turn++;
      }
    }
    return { rounds, events, riichi: riichi.map(r => ({ seat: r.seat, turn: r.turn })), wall };
  }

  // modes: genbutsu, minogashi, suji, trap, kabe, honor, multi, order, mid (中級 mix)
  function tryBuild(mode, base) {
    const R = base;
    const wall = R.wall.slice();
    const hand = [];
    const take = t => { if (wall[t] <= 0) return false; wall[t]--; hand.push(t); return true; };
    if (mode === 'kabe') {
      // make a wall: hold the remaining copies of a number tile that already shows 2+ times in the rivers
      const ws = [...Array(27).keys()].filter(t => numOf(t) >= 2 && numOf(t) <= 8 && wall[t] >= 1 && wall[t] <= 2);
      if (!ws.length) return null;
      const w = pick(ws);
      while (wall[w] > 0) take(w);
    }
    const pre = facts({ events: R.events, riichi: R.riichi, hand });
    const pd = []; // prelim eval for all 34
    for (let t = 0; t < 34; t++) pd[t] = evalTile(t, pre);
    const all = [...Array(34).keys()].filter(t => wall[t] > 0);
    const isCat = (t, cats) => cats.includes(catOf(pd[t].per[0]));
    let targets = [];
    if (mode === 'genbutsu') targets = all.filter(t => pd[t].per[0].abs === 'genbutsu');
    else if (mode === 'minogashi') targets = all.filter(t => pd[t].per[0].abs === 'minogashi');
    else if (mode === 'suji') targets = all.filter(t => isCat(t, ['suji', 'nakasuji']));
    else if (mode === 'honor') targets = all.filter(t => isHonor(t) && !pd[t].abs);
    else if (mode === 'kabe') targets = all.filter(t => isCat(t, ['kabe']));
    else if (mode === 'trap') targets = all.filter(t => !pd[t].abs && (isHonor(t) || isCat(t, ['kabe'])));
    else if (mode === 'mid') targets = all.filter(t => !pd[t].abs && (isHonor(t) || isCat(t, ['suji', 'nakasuji'])));
    else targets = all.filter(t => !(pd[t].abs));
    if (mode === 'multi') targets = all.filter(t => !pd[t].abs && pd[t].per.some(p => p.abs));
    if (!targets.length) return null;
    let tgt = pick(targets);
    const picks = [tgt];
    if (mode === 'order') {
      // three distinct anchors from different safety bands
      const bands = [all.filter(t => pd[t].danger === 0), all.filter(t => pd[t].danger > 0 && pd[t].danger <= 3), all.filter(t => pd[t].danger > 3 && pd[t].danger <= 7), all.filter(t => pd[t].danger > 7 && pd[t].danger <= 12)];
      const chosen = shuffle(bands.map((b, i) => i).filter(i => bands[i].length)).slice(0, 3).sort();
      if (chosen.length < 3) return null;
      picks.length = 0; chosen.forEach(i => picks.push(pick(bands[i])));
    }
    picks.forEach(take);
    if (mode === 'trap') {
      const sj = all.filter(t => wall[t] > 0 && isCat(t, ['suji', 'nakasuji']) && pd[t].danger >= pd[tgt].danger + 2);
      if (!sj.length) return null;
      take(pick(sj));
    }
    if (mode === 'honor') {
      const oh = all.filter(t => wall[t] > 0 && isHonor(t) && t !== tgt && pd[t].danger >= pd[tgt].danger + 1.5);
      if (oh.length) take(pick(oh));
    }
    if (mode === 'multi') {
      // a tile that is safe vs one riichi only, but dangerous vs the other
      const half = all.filter(t => wall[t] > 0 && pd[t].per.some(p => p.abs) && pd[t].danger >= pd[tgt].danger + 4);
      if (half.length) take(pick(half));
    }
    const floor = Math.max(...picks.map(t => pd[t].danger)) + 2;
    const fill = all.filter(t => !pd[t].abs && pd[t].per.every(p => !p.abs) && pd[t].danger >= floor);
    if (fill.length < 4) return null;
    let guard = 0;
    while (hand.length < 14 && guard++ < 200) {
      const t = pick(fill);
      if (hand.filter(x => x === t).length >= 3) continue;
      take(t);
    }
    if (hand.length < 14) return null;
    hand.sort((a, b) => a - b);
    const board = { rounds: R.rounds, events: R.events, riichi: R.riichi, hand };
    const E = evalHand(board);
    const o = E.order, d = o.map(t => E.ev[t].danger);
    const best = E.ev[o[0]];
    const p0 = best.per[0];
    // uniqueness
    if (!gapOk(d[0], d[1])) return null;
    if (mode === 'order' && !(gapOk(d[1], d[2]) && gapOk(d[2], d[3]))) return null;
    // mode constraints on the actual answer
    const absKinds = o.filter(t => E.ev[t].abs);
    if (mode === 'genbutsu' && !(best.abs && p0.abs === 'genbutsu')) return null;
    if (mode === 'minogashi' && !(best.abs && p0.abs === 'minogashi')) return null;
    if (['suji', 'honor', 'kabe', 'trap', 'mid', 'multi'].includes(mode) && absKinds.length) return null;
    if (mode === 'suji' && !['suji', 'nakasuji'].includes(p0.cat)) return null;
    if (mode === 'honor' && p0.cat !== 'honor') return null;
    if (mode === 'kabe' && p0.cat !== 'kabe') return null;
    if (mode === 'trap' && !(p0.cat === 'honor' || p0.cat === 'kabe')) return null;
    if (mode === 'trap' && !o.slice(1).some(t => ['suji', 'nakasuji'].includes(E.ev[t].per[0].cat))) return null;
    if (mode === 'mid' && !['suji', 'nakasuji', 'honor'].includes(p0.cat)) return null;
    if (best.danger > 7.5) return null; // keep answers meaningful
    const kind = mode === 'order' ? 'order' : 'pick';
    return { mode, kind, board, answer: kind === 'order' ? o.slice(0, 3) : o[0] };
  }

  function generate(mode, seed) {
    if (seed !== undefined) useRng(MJ.mulberry32(seed));
    let base = null;
    for (let i = 0; i < 4000; i++) {
      if (i % 25 === 0) base = genRivers(mode === 'multi' ? 2 : 1);
      const q = tryBuild(mode, base);
      if (q) { useRng(null); return q; }
    }
    useRng(null);
    return null;
  }

  const LEVELS = {
    easy:   { name: '初級', modes: () => Array.from({ length: 10 }, () => (rng() < 0.7 ? 'genbutsu' : 'minogashi')) },
    normal: { name: '中級', modes: () => Array.from({ length: 10 }, (_, i) => ['mid', 'suji', 'honor', 'mid', 'suji', 'mid', 'honor', 'suji', 'mid', 'mid'][i]) },
    hard:   { name: '上級', modes: () => shuffle(['multi', 'multi', 'multi', 'kabe', 'kabe', 'trap', 'trap', 'order', 'order', 'order']) }
  };

  return { SEATS, W, CAT, facts, evalHand, evalTile, dangerOne, level, catOf, generate, LEVELS };
})();
