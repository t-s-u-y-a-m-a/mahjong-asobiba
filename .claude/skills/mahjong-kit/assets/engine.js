/* mahjong-kit engine.js — 麻雀アプリ共通の判定エンジン（依存なし）
 * ブラウザ：<script> に貼ると window.MJ ができる。Node：const MJ = require('./engine.js')
 *
 * 牌の種類ID（kind）：0-8 萬子 / 9-17 筒子 / 18-26 索子 / 27-33 字牌（東南西北白發中）
 * 枚数配列（counts）：長さ34、counts[kind] = 枚数
 * 136枚の個別ID を使う対局ゲームでは kind = id >> 2（kindOf）、赤五は 16/52/88（isRed）
 *
 * 主な関数
 *   parse('123m456p77z') / toStr(kinds) / toCounts(kinds) / tileName(kind)
 *   decompose(counts, nSets?)        4面子1雀頭（または nSets 面子1雀頭）への分解を全部
 *   isAgari(counts) / isChiitoi / isKokushi
 *   shanten(counts, meldCount=0)     -1=和了, 0=テンパイ
 *   waits(counts)                    テンパイ時の待ち（自分で4枚使う牌は除く）
 *   makeHand({hand, win, melds, ...})  文字列から和了手を作る
 *   analyze(hand)                    役・符・翻・点数（いちばん高い解釈）
 *   payment(fu, han, dealer, tsumo)  点数（ロン／ツモの支払い）
 *   genHand(opts)                    役のある和了手をランダムに作る（クイズ用）
 */
(function (root) {
  'use strict';
  const HONOR = ['東', '南', '西', '北', '白', '發', '中'];
  const KNUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const SUIT = ['萬', '筒', '索'];
  const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const GREEN = new Set([19, 20, 21, 23, 25, 32]); // 2348索 6索 發
  const FU_LIST = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110];

  const isHonor = t => t >= 27;
  const suitOf = t => Math.floor(t / 9);            // 3 = 字牌
  const numOf = t => t < 27 ? t % 9 + 1 : 0;        // 1..9（字牌は0）
  const isTerm = t => t < 27 && (t % 9 === 0 || t % 9 === 8);
  const isYao = t => isHonor(t) || isTerm(t);
  const tileName = t => isHonor(t) ? HONOR[t - 27] : KNUM[t % 9] + SUIT[suitOf(t)];
  const kindOf = id => id >> 2;
  const isRed = id => id === 16 || id === 52 || id === 88;
  // ドラ表示牌 → ドラ
  const doraOf = t => t < 27 ? suitOf(t) * 9 + (t % 9 + 1) % 9 : t <= 30 ? 27 + (t - 27 + 1) % 4 : 31 + (t - 31 + 1) % 3;
  const sortTiles = a => a.slice().sort((x, y) => x - y);

  // ---------- 文字列 ⇔ 牌 ----------
  // "123m456p789s11z" → [0,1,2,12,13,14,24,25,26,27,27]（z: 1東2南3西4北5白6發7中、0 は赤五として 5 扱い）
  function parse(str) {
    const out = []; let buf = [];
    for (const ch of String(str)) {
      if (/[0-9]/.test(ch)) buf.push(+ch === 0 ? 5 : +ch);
      else if ('mpsz'.includes(ch)) { const base = { m: 0, p: 9, s: 18, z: 27 }[ch]; buf.forEach(n => out.push(base + n - 1)); buf = []; }
    }
    return out;
  }
  function toStr(kinds) {
    const s = sortTiles(kinds); let out = '', cur = -1, buf = '';
    for (const t of s) { const su = suitOf(t); if (su !== cur && buf) { out += buf + 'mpsz'[cur]; buf = ''; } cur = su; buf += isHonor(t) ? t - 26 : t % 9 + 1; }
    return buf ? out + buf + 'mpsz'[cur] : out;
  }
  function toCounts(kinds) { const c = Array(34).fill(0); for (const t of kinds) c[t]++; return c; }
  function countsToKinds(c) { const a = []; c.forEach((n, t) => { for (let i = 0; i < n; i++) a.push(t); }); return a; }
  const total = c => c.reduce((a, x) => a + x, 0);

  // ---------- 分解 ----------
  // 返り値：[{ pair, sets: [{kind:'seq'|'trip', tile}] }]（同じ分解は1回だけ）
  function decompose(c, nSets) {
    c = c.slice();
    const res = [], seen = new Set(), sets = [];
    function rec() {
      let i = 0; while (i < 34 && c[i] === 0) i++;
      if (i === 34) {
        if (nSets == null || sets.length === nSets) {
          const key = pair + '|' + sets.map(s => s.kind[0] + s.tile).sort().join(',');
          if (!seen.has(key)) { seen.add(key); res.push({ pair, sets: sets.map(s => ({ ...s })) }); }
        }
        return;
      }
      if (c[i] >= 3) { c[i] -= 3; sets.push({ kind: 'trip', tile: i }); rec(); sets.pop(); c[i] += 3; }
      if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ kind: 'seq', tile: i }); rec(); sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    }
    let pair;
    for (pair = 0; pair < 34; pair++) { if (c[pair] < 2) continue; c[pair] -= 2; rec(); c[pair] += 2; }
    return res;
  }
  function isChiitoi(c) {
    if (total(c) !== 14) return false;
    let pairs = 0; for (const x of c) { if (x === 2) pairs++; else if (x !== 0) return false; }
    return pairs === 7;
  }
  function isKokushi(c) {
    if (total(c) !== 14) return false;
    let n = 0; for (const k of YAOCHU) { if (c[k] < 1) return false; n += c[k]; }
    return n === 14;
  }
  // c：副露を除いた手牌（3n+2 枚）
  function isAgari(c) {
    const s = total(c);
    if (s % 3 !== 2) return false;
    if (decompose(c).length > 0) return true;
    return s === 14 && (isChiitoi(c) || isKokushi(c));
  }

  // ---------- シャンテン数（-1=和了, 0=テンパイ） ----------
  const suitMemo = new Map();
  function suitOptions(arr, runs) {
    const key = (runs ? 's' : 'h') + arr.join('');
    let r = suitMemo.get(key); if (r) return r;
    const set = new Set(), n = arr.length;
    (function rec(i, m, t, p) {
      while (i < n && arr[i] === 0) i++;
      if (i >= n) { set.add(m * 100 + Math.min(t, 4) * 2 + p); return; }
      if (arr[i] >= 3) { arr[i] -= 3; rec(i, m + 1, t, p); arr[i] += 3; }
      if (runs && i <= 6 && arr[i + 1] > 0 && arr[i + 2] > 0) { arr[i]--; arr[i + 1]--; arr[i + 2]--; rec(i, m + 1, t, p); arr[i]++; arr[i + 1]++; arr[i + 2]++; }
      if (arr[i] >= 2) { arr[i] -= 2; if (!p) rec(i, m, t, 1); rec(i, m, t + 1, p); arr[i] += 2; }
      if (runs && i <= 7 && arr[i + 1] > 0) { arr[i]--; arr[i + 1]--; rec(i, m, t + 1, p); arr[i]++; arr[i + 1]++; }
      if (runs && i <= 6 && arr[i + 2] > 0) { arr[i]--; arr[i + 2]--; rec(i, m, t + 1, p); arr[i]++; arr[i + 2]++; }
      arr[i]--; rec(i, m, t, p); arr[i]++;
    })(0, 0, 0, 0);
    r = [...set];
    if (suitMemo.size > 200000) suitMemo.clear();
    suitMemo.set(key, r);
    return r;
  }
  function shantenNormal(c, melds) {
    let states = [0];
    const parts = [[c.slice(0, 9), true], [c.slice(9, 18), true], [c.slice(18, 27), true], [c.slice(27, 34), false]];
    for (const [arr, runs] of parts) {
      const opts = suitOptions(arr, runs), next = new Set();
      for (const s of states) {
        const sm = (s / 100) | 0, st = (s % 100) >> 1, sp = s & 1;
        for (const o of opts) {
          const om = (o / 100) | 0, ot = (o % 100) >> 1, op = o & 1;
          if (sp && op) continue;
          next.add((sm + om) * 100 + Math.min(st + ot, 4) * 2 + (sp | op));
        }
      }
      states = [...next];
    }
    let best = 8;
    for (const s of states) {
      const mm = ((s / 100) | 0) + melds, p = s & 1;
      let tt = (s % 100) >> 1;
      if (mm + tt > 4) tt = Math.max(0, 4 - mm);
      best = Math.min(best, 8 - 2 * mm - tt - p);
    }
    return best;
  }
  function shantenChiitoi(c) { let pairs = 0, kinds = 0; for (const x of c) { if (x >= 1) kinds++; if (x >= 2) pairs++; } return 6 - pairs + Math.max(0, 7 - kinds); }
  function shantenKokushi(c) { let kinds = 0, pair = 0; for (const k of YAOCHU) { if (c[k] >= 1) kinds++; if (c[k] >= 2) pair = 1; } return 13 - kinds - pair; }
  function shanten(c, melds = 0) {
    let s = shantenNormal(c, melds);
    if (melds === 0) s = Math.min(s, shantenChiitoi(c), shantenKokushi(c));
    return s;
  }
  // 待ち（あと1枚で和了になる種類）。c は 3n+1 枚
  function waits(c) {
    const out = [];
    if (total(c) % 3 !== 1 || shanten(c, (13 - total(c)) / 3) > 0) return out;
    c = c.slice();
    for (let k = 0; k < 34; k++) { if (c[k] >= 4) continue; c[k]++; if (isAgari(c)) out.push(k); c[k]--; }
    return out;
  }

  // ---------- 役 ----------
  // han：門前の翻、open：鳴いたときの翻（0 = 鳴くと不成立）、ym：役満
  const YAKU = {
    riichi: { name: '立直（リーチ）', han: 1, open: 0 },
    ippatsu: { name: '一発', han: 1, open: 0 },
    tsumo: { name: '門前清自摸和（ツモ）', han: 1, open: 0 },
    pinfu: { name: '平和（ピンフ）', han: 1, open: 0 },
    tanyao: { name: '断么九（タンヤオ）', han: 1, open: 1 },
    iipeikou: { name: '一盃口', han: 1, open: 0 },
    haku: { name: '役牌 白', han: 1, open: 1 },
    hatsu: { name: '役牌 發', han: 1, open: 1 },
    chun: { name: '役牌 中', han: 1, open: 1 },
    bakaze: { name: '役牌 場風', han: 1, open: 1 },
    jikaze: { name: '役牌 自風', han: 1, open: 1 },
    haitei: { name: '海底摸月', han: 1, open: 1 },
    houtei: { name: '河底撈魚', han: 1, open: 1 },
    rinshan: { name: '嶺上開花', han: 1, open: 1 },
    chankan: { name: '槍槓', han: 1, open: 1 },
    doubleRiichi: { name: 'ダブル立直', han: 2, open: 0 },
    sanshoku: { name: '三色同順', han: 2, open: 1 },
    ittsu: { name: '一気通貫', han: 2, open: 1 },
    chanta: { name: '混全帯么九（チャンタ）', han: 2, open: 1 },
    chiitoi: { name: '七対子', han: 2, open: 0 },
    toitoi: { name: '対々和', han: 2, open: 2 },
    sanankou: { name: '三暗刻', han: 2, open: 2 },
    doukou: { name: '三色同刻', han: 2, open: 2 },
    sankantsu: { name: '三槓子', han: 2, open: 2 },
    shousangen: { name: '小三元', han: 2, open: 2 },
    honroutou: { name: '混老頭', han: 2, open: 2 },
    ryanpeikou: { name: '二盃口', han: 3, open: 0 },
    junchan: { name: '純全帯么九（純チャン）', han: 3, open: 2 },
    honitsu: { name: '混一色', han: 3, open: 2 },
    chinitsu: { name: '清一色', han: 6, open: 5 },
    kokushi: { name: '国士無双', ym: 1 },
    suuankou: { name: '四暗刻', ym: 1 },
    daisangen: { name: '大三元', ym: 1 },
    shousuushii: { name: '小四喜', ym: 1 },
    daisuushii: { name: '大四喜', ym: 1 },
    tsuuiisou: { name: '字一色', ym: 1 },
    ryuuiisou: { name: '緑一色', ym: 1 },
    chinroutou: { name: '清老頭', ym: 1 },
    chuuren: { name: '九蓮宝燈', ym: 1 },
    suukantsu: { name: '四槓子', ym: 1 },
    tenhou: { name: '天和', ym: 1 },
    chiihou: { name: '地和', ym: 1 },
  };
  const WAIT_NAME = { ryanmen: '両面', kanchan: '嵌張（カンチャン）', penchan: '辺張（ペンチャン）', tanki: '単騎', shanpon: '双碰（シャンポン）' };

  // ---------- 和了手 ----------
  // hand = {
  //   concealed: [kind...]  手の中の牌（和了牌を含む）
  //   melds: [{ type:'chi'|'pon'|'minkan'|'ankan', tiles:[kind...], side? }]  side = 横にする牌の位置
  //   win: kind, tsumo: bool, seat: 27-30（自風）, round: 27-30（場風）
  //   riichi, ippatsu, doubleRiichi, haitei, houtei, rinshan, chankan, tenhou, chiihou: bool（状況役、任意）
  //   dora: ドラ・赤ドラ・裏ドラの合計枚数
  // }
  // makeHand：文字列から作る。hand は和了牌を除いた手、melds は [{type, s:'555z'}]
  function makeHand(o) {
    const concealed = sortTiles(parse(o.hand).concat(parse(o.win)));
    const melds = (o.melds || []).map(m => { const tiles = parse(m.s || m.tiles); let type = m.type || m.t; if (type === 'kan') type = 'minkan'; return { type, tiles, tile: Math.min(...tiles), side: m.side }; });
    const wind = v => v == null ? 27 : v < 4 ? 27 + v : v;
    return Object.assign({}, o, { concealed, melds, win: parse(o.win)[0], tsumo: !!o.tsumo, riichi: !!o.riichi, seat: wind(o.seat), round: wind(o.round), dora: o.dora || 0 });
  }

  function seqWait(tile, win) {
    const off = win - tile;
    if (off === 1) return 'kanchan';
    if (off === 0) return tile % 9 === 6 ? 'penchan' : 'ryanmen';
    return tile % 9 === 0 ? 'penchan' : 'ryanmen';
  }
  // 和了の解釈を全部（面子の分け方 × 和了牌の位置）
  function interpretations(hand) {
    const list = [];
    const c = toCounts(hand.concealed);
    for (const d of decompose(c, 4 - hand.melds.length)) {
      if (d.pair === hand.win) list.push({ type: 'std', pair: d.pair, sets: d.sets, winIdx: -1, wait: 'tanki' });
      d.sets.forEach((s, j) => {
        if (s.kind === 'trip' && s.tile === hand.win) list.push({ type: 'std', pair: d.pair, sets: d.sets, winIdx: j, wait: 'shanpon' });
        if (s.kind === 'seq' && hand.win >= s.tile && hand.win <= s.tile + 2) list.push({ type: 'std', pair: d.pair, sets: d.sets, winIdx: j, wait: seqWait(s.tile, hand.win) });
      });
    }
    if (hand.melds.length === 0) {
      if (isChiitoi(c)) list.push({ type: 'chiitoi', pairs: c.map((n, t) => n === 2 ? t : -1).filter(t => t >= 0), wait: 'tanki' });
      if (isKokushi(c)) list.push({ type: 'kokushi', wait: c[hand.win] === 2 ? 'kokushi13' : 'tanki' });
    }
    return list;
  }

  const ceil100 = x => Math.ceil(x / 100) * 100;
  const ceil10 = x => Math.ceil(x / 10) * 10;

  function evaluate(hand, it) {
    const dealer = hand.seat === 27;
    const melds = hand.melds.map(m => Object.assign({ tile: Math.min(...m.tiles) }, m));
    const menzen = melds.every(m => m.type === 'ankan');
    const yakuhaiPair = t => t >= 31 || t === hand.seat || t === hand.round;
    const groups = [], allTiles = [];
    if (it.type === 'std') {
      it.sets.forEach((s, j) => {
        const ronTrip = s.kind === 'trip' && j === it.winIdx && !hand.tsumo;  // ロンで完成した刻子は明刻
        groups.push({ kind: s.kind, tile: s.tile, closed: !ronTrip, kan: false, ronTrip });
      });
      melds.forEach(m => groups.push({ kind: m.type === 'chi' ? 'seq' : 'trip', tile: m.tile, closed: m.type === 'ankan', kan: m.type === 'minkan' || m.type === 'ankan', meld: true }));
      groups.forEach(g => { if (g.kind === 'seq') allTiles.push(g.tile, g.tile + 1, g.tile + 2); else allTiles.push(g.tile, g.tile, g.tile); });
      allTiles.push(it.pair, it.pair);
    } else allTiles.push(...hand.concealed);

    const all = f => allTiles.every(f), has = f => allTiles.some(f);
    const suits = new Set(allTiles.filter(t => !isHonor(t)).map(suitOf));
    const trips = groups.filter(g => g.kind === 'trip'), seqs = groups.filter(g => g.kind === 'seq');
    const closedTrips = trips.filter(g => g.closed).length;
    const kans = groups.filter(g => g.kan).length;
    const hasTrip = t => trips.some(g => g.tile === t);
    const windTrips = [27, 28, 29, 30].filter(hasTrip).length;
    const ids = [], ym = [];

    // 役満
    if (it.type === 'kokushi') ym.push('kokushi');
    if (all(isHonor)) ym.push('tsuuiisou');
    if (all(t => GREEN.has(t))) ym.push('ryuuiisou');
    if (all(isTerm)) ym.push('chinroutou');
    if (it.type === 'std') {
      if ([31, 32, 33].every(hasTrip)) ym.push('daisangen');
      if (closedTrips === 4) ym.push('suuankou');
      if (windTrips === 4) ym.push('daisuushii');
      else if (windTrips === 3 && it.pair >= 27 && it.pair <= 30) ym.push('shousuushii');
      if (kans === 4) ym.push('suukantsu');
      if (melds.length === 0 && suits.size === 1 && !has(isHonor)) {
        const cn = Array(10).fill(0); allTiles.forEach(t => cn[numOf(t)]++);
        if (cn[1] >= 3 && cn[9] >= 3 && [2, 3, 4, 5, 6, 7, 8].every(k => cn[k] >= 1)) ym.push('chuuren');
      }
    }
    if (hand.tenhou) ym.push('tenhou');
    if (hand.chiihou) ym.push('chiihou');

    // 通常役
    if (menzen && hand.doubleRiichi) ids.push('doubleRiichi');
    else if (menzen && hand.riichi) ids.push('riichi');
    if (menzen && (hand.riichi || hand.doubleRiichi) && hand.ippatsu) ids.push('ippatsu');
    if (menzen && hand.tsumo) ids.push('tsumo');
    if (hand.haitei && hand.tsumo) ids.push('haitei');
    if (hand.houtei && !hand.tsumo) ids.push('houtei');
    if (hand.rinshan && hand.tsumo) ids.push('rinshan');
    if (hand.chankan && !hand.tsumo) ids.push('chankan');
    let pinfu = false;
    if (it.type === 'chiitoi') ids.push('chiitoi');
    if (it.type === 'std') {
      pinfu = menzen && seqs.length === 4 && !yakuhaiPair(it.pair) && it.wait === 'ryanmen';
      if (pinfu) ids.push('pinfu');
      if (menzen) {
        const cnt = {}; seqs.forEach(g => cnt[g.tile] = (cnt[g.tile] || 0) + 1);
        const pk = Object.values(cnt).reduce((a, n) => a + Math.floor(n / 2), 0);
        if (pk >= 2) ids.push('ryanpeikou'); else if (pk === 1) ids.push('iipeikou');
      }
      if (hasTrip(31)) ids.push('haku');
      if (hasTrip(32)) ids.push('hatsu');
      if (hasTrip(33)) ids.push('chun');
      if (hasTrip(hand.round)) ids.push('bakaze');
      if (hasTrip(hand.seat)) ids.push('jikaze');
      const starts = seqs.map(g => g.tile);
      for (let n = 0; n < 7; n++) if ([0, 9, 18].every(b => starts.includes(b + n))) { ids.push('sanshoku'); break; }
      for (const b of [0, 9, 18]) if ([0, 3, 6].every(k => starts.includes(b + k))) { ids.push('ittsu'); break; }
      const grpYao = g => g.kind === 'seq' ? (g.tile % 9 === 0 || g.tile % 9 === 6) : isYao(g.tile);
      if (seqs.length > 0 && groups.every(grpYao) && isYao(it.pair)) ids.push(has(isHonor) ? 'chanta' : 'junchan');
      if (trips.length === 4) ids.push('toitoi');
      if (closedTrips === 3) ids.push('sanankou');
      for (let n = 0; n < 9; n++) if ([0, 9, 18].every(b => hasTrip(b + n))) { ids.push('doukou'); break; }
      if (kans === 3) ids.push('sankantsu');
      if ([31, 32, 33].filter(hasTrip).length === 2 && it.pair >= 31) ids.push('shousangen');
    }
    if (all(t => !isYao(t))) ids.push('tanyao');
    if (all(isYao) && has(isHonor) && !all(isHonor)) ids.push('honroutou');
    if (suits.size === 1) ids.push(has(isHonor) ? 'honitsu' : 'chinitsu');

    const yaku = ids.map(id => ({ id, name: YAKU[id].name, han: menzen ? YAKU[id].han : YAKU[id].open })).filter(y => y.han > 0);
    const yakuman = ym.map(id => ({ id, name: YAKU[id].name, ym: 1 }));
    const isYakuman = yakuman.length > 0;

    // 符
    const fuItems = []; let fu, fuRaw, fuNote = '';
    if (it.type === 'chiitoi') { fu = fuRaw = 25; fuItems.push(['七対子（25符固定）', 25]); }
    else if (it.type === 'kokushi') { fu = fuRaw = 0; }
    else if (pinfu && hand.tsumo) { fu = fuRaw = 20; fuItems.push(['平和ツモ（20符固定・ツモ符なし）', 20]); }
    else {
      fuItems.push(['副底', 20]);
      if (menzen && !hand.tsumo) fuItems.push(['門前ロン', 10]);
      if (hand.tsumo) fuItems.push(['ツモ', 2]);
      trips.forEach(g => {
        const yao = isYao(g.tile);
        let f = yao ? 4 : 2; if (g.closed) f *= 2; if (g.kan) f *= 4;
        const what = g.kan ? (g.closed ? '暗槓' : '明槓') : (g.closed ? '暗刻' : '明刻');
        fuItems.push([(yao ? '么九牌' : '中張牌') + 'の' + what + '（' + tileName(g.tile) + '）' + (g.ronTrip ? '※ロンで完成したので明刻' : ''), f]);
      });
      if (yakuhaiPair(it.pair)) {
        const dbl = it.pair === hand.seat && it.pair === hand.round;
        fuItems.push(['役牌の雀頭（' + tileName(it.pair) + '）' + (dbl ? '※連風牌も2符' : ''), 2]);
      }
      if (['kanchan', 'penchan', 'tanki'].includes(it.wait)) fuItems.push([WAIT_NAME[it.wait] + '待ち', 2]);
      fuRaw = fuItems.reduce((a, x) => a + x[1], 0);
      fu = ceil10(fuRaw);
      if (!menzen && fuRaw === 20) { fu = 30; fuNote = '鳴いた平和形のロンは30符'; }
    }

    const dora = hand.dora || 0;
    let han;
    if (isYakuman) han = 13 * yakuman.length;
    else { han = yaku.reduce((a, y) => a + y.han, 0); if (yaku.length) han += dora; }
    const valid = isYakuman || yaku.length > 0;
    const pay = payment(fu, han, dealer, hand.tsumo, isYakuman ? yakuman.length : 0);
    return { type: it.type, it, wait: it.wait, waitName: WAIT_NAME[it.wait] || (it.wait === 'kokushi13' ? '13面' : ''),
      yaku: isYakuman ? [] : yaku, yakuman, isYakuman, dora: valid && !isYakuman ? dora : 0,
      han, fu, fuRaw, fuItems, fuNote, pinfu, menzen, dealer, pay, valid };
  }

  // いちばん点数の高い解釈を返す（役なしなら valid:false、和了形でなければ null）
  function analyze(hand) {
    let best = null, bestAny = null;
    const better = (a, b) => !b || a.pay.total > b.pay.total || (a.pay.total === b.pay.total && (a.han > b.han || (a.han === b.han && a.fu > b.fu)));
    for (const it of interpretations(hand)) {
      const r = evaluate(hand, it);
      if (better(r, bestAny)) bestAny = r;
      if (r.valid && better(r, best)) best = r;
    }
    return best || (bestAny ? Object.assign({}, bestAny, { valid: false }) : null);
  }

  // ---------- 点数 ----------
  function basicOf(fu, han, yakumanCount) {
    if (yakumanCount) return { basic: 8000 * yakumanCount, limit: yakumanCount > 1 ? yakumanCount + '倍役満' : '役満' };
    if (han >= 13) return { basic: 8000, limit: '数え役満' };
    if (han >= 11) return { basic: 6000, limit: '三倍満' };
    if (han >= 8) return { basic: 4000, limit: '倍満' };
    if (han >= 6) return { basic: 3000, limit: '跳満' };
    if (han >= 5) return { basic: 2000, limit: '満貫' };
    const raw = fu * Math.pow(2, han + 2);
    if (raw > 2000) return { basic: 2000, limit: '満貫', raw };
    return { basic: raw, limit: null, raw };
  }
  // 返り値 text：ロン「7700点」／親ツモ「2600オール」／子ツモ「1300-2600」（子-親）
  function payment(fu, han, dealer, tsumo, yakumanCount) {
    const b = basicOf(fu, han, yakumanCount);
    const r = { fu, han, dealer, tsumo, basic: b.basic, limit: b.limit, raw: b.raw };
    if (!tsumo) { r.ron = ceil100(b.basic * (dealer ? 6 : 4)); r.total = r.ron; r.text = r.ron + '点'; }
    else if (dealer) { r.all = ceil100(b.basic * 2); r.total = r.all * 3; r.text = r.all + 'オール'; }
    else { r.ko = ceil100(b.basic); r.oya = ceil100(b.basic * 2); r.total = r.ko * 2 + r.oya; r.text = r.ko + '-' + r.oya; }
    return r;
  }
  // 実戦で起こる符・翻の組み合わせか（早見表やクイズ用）
  function comboExists(fu, han, tsumo) {
    if (fu === 20) return tsumo && han >= 2;
    if (fu === 25) return han >= 2 && (!tsumo || han >= 3);
    return han >= 1;
  }

  // ---------- 乱数 ----------
  // seed を渡すと再現できる乱数（デイリー問題など）
  function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let rand = Math.random;
  const setRandom = f => { rand = f || Math.random; };
  const rnd = n => Math.floor(rand() * n);
  const pick = a => a[rnd(a.length)];
  const wpick = items => { let s = items.reduce((a, x) => a + x[1], 0), r = rand() * s; for (const x of items) { r -= x[1]; if (r < 0) return x[0]; } return items[0][0]; };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // 136枚の山（個別ID）。kindOf(id) で種類
  const makeWall = () => shuffle([...Array(136).keys()]);

  // ---------- ランダムな和了手（クイズ用） ----------
  // theme: free tanyao pinfu yakuhai toitoi chiitoi chanta honitsu chinitsu sanshoku ittsu daisangen suuankou
  function tryGen(theme) {
    const c = Array(34).fill(0), groups = []; let pair = -1;
    const canSeq = t => t < 27 && t % 9 <= 6 && c[t] < 4 && c[t + 1] < 4 && c[t + 2] < 4;
    const canTrip = t => c[t] <= 1;
    const addSeq = t => { c[t]++; c[t + 1]++; c[t + 2]++; groups.push({ kind: 'seq', tile: t }); };
    const addTrip = t => { c[t] += 3; groups.push({ kind: 'trip', tile: t }); };
    const ALL = [...Array(34).keys()], simple = ALL.filter(t => !isYao(t));
    let seqPool = ALL.filter(t => t < 27 && t % 9 <= 6), tripPool = ALL, pairPool = ALL, seqRate = 0.65;
    const suit = rnd(3);
    if (theme === 'tanyao') { seqPool = seqPool.filter(t => t % 9 >= 1 && t % 9 <= 5); tripPool = simple; pairPool = simple; }
    if (theme === 'honitsu') { const ok = t => t >= 27 || suitOf(t) === suit; seqPool = seqPool.filter(ok); tripPool = ALL.filter(ok); pairPool = tripPool; }
    if (theme === 'chinitsu') { const ok = t => t < 27 && suitOf(t) === suit; seqPool = seqPool.filter(ok); tripPool = ALL.filter(ok); pairPool = tripPool; seqRate = 0.75; }
    if (theme === 'chanta') { seqPool = seqPool.filter(t => t % 9 === 0 || t % 9 === 6); tripPool = ALL.filter(isYao); pairPool = tripPool; }
    if (theme === 'toitoi' || theme === 'suuankou') seqRate = 0;
    if (theme === 'pinfu') { seqRate = 1; pairPool = ALL.filter(t => t < 27); }
    if (theme === 'yakuhai') { const t = pick([31, 32, 33, 31, 32, 33, 27, 28]); addTrip(t); }
    if (theme === 'daisangen') [31, 32, 33].forEach(addTrip);
    if (theme === 'sanshoku') { const n = rnd(7); [0, 1, 2].forEach(s => addSeq(s * 9 + n)); }
    if (theme === 'ittsu') [0, 3, 6].forEach(n => addSeq(suit * 9 + n));
    if (theme === 'chiitoi') return { chiitoi: shuffle(ALL).slice(0, 7) };
    let guard = 0;
    while (groups.length < 4 && guard++ < 60) {
      if (rand() < seqRate) { const t = pick(seqPool); if (canSeq(t)) addSeq(t); }
      else { const t = pick(tripPool); if (canTrip(t)) addTrip(t); }
    }
    if (groups.length < 4) return null;
    guard = 0;
    while (pair < 0 && guard++ < 60) { const t = pick(pairPool); if (c[t] <= 2) { pair = t; c[t] += 2; } }
    if (pair < 0) return null;
    return { groups, pair, c };
  }
  function buildHand(theme, opts) {
    const g = tryGen(theme);
    if (!g) return null;
    const hand = { concealed: [], melds: [], win: -1, tsumo: theme === 'suuankou' || rand() < 0.45, round: rand() < 0.7 ? 27 : 28, seat: 27 + rnd(4), riichi: false, dora: 0 };
    if (g.chiitoi) { g.chiitoi.forEach(t => hand.concealed.push(t, t)); hand.win = pick(g.chiitoi); }
    else {
      const menzenOnly = ['pinfu', 'suuankou'].includes(theme);
      const slots = g.groups.map((x, i) => i);
      const winSlot = rand() < 0.18 ? 'pair' : pick(slots);
      const nOpen = opts.allowOpen && !menzenOnly ? wpick([[0, 50], [1, 25], [2, 17], [3, 8]]) : 0;
      const openSet = new Set(shuffle(slots.filter(i => i !== winSlot)).slice(0, nOpen));
      g.groups.forEach((grp, i) => {
        const t = grp.tile;
        if (openSet.has(i)) {
          if (grp.kind === 'seq') { const called = t + rnd(3); hand.melds.push({ type: 'chi', tile: t, tiles: [called, ...[t, t + 1, t + 2].filter(x => x !== called)], side: 0 }); }
          else if (g.c[t] === 3 && rand() < 0.18) { g.c[t]++; hand.melds.push({ type: 'minkan', tile: t, tiles: [t, t, t, t], side: pick([0, 1, 3]) }); }
          else hand.melds.push({ type: 'pon', tile: t, tiles: [t, t, t], side: rnd(3) });
        } else if (grp.kind === 'trip' && i !== winSlot && g.c[t] === 3 && rand() < 0.1) {
          g.c[t]++; hand.melds.push({ type: 'ankan', tile: t, tiles: [t, t, t, t] });
        } else if (grp.kind === 'seq') hand.concealed.push(t, t + 1, t + 2);
        else hand.concealed.push(t, t, t);
      });
      hand.concealed.push(g.pair, g.pair);
      if (winSlot === 'pair') hand.win = g.pair;
      else { const grp = g.groups[winSlot]; hand.win = grp.kind === 'seq' ? grp.tile + rnd(3) : grp.tile; }
    }
    hand.concealed.sort((a, b) => a - b);
    const menzen = hand.melds.every(m => m.type === 'ankan');
    if (menzen) hand.riichi = rand() < 0.55;
    hand.dora = opts.dora ? wpick([[0, 45], [1, 30], [2, 17], [3, 8]]) : 0;
    let res = analyze(hand);
    if (res && !res.valid && menzen) { hand.riichi = true; res = analyze(hand); }
    if (!res || !res.valid) return null;
    return { hand, res, theme };
  }
  const DEFAULT_THEMES = [['free', 22], ['tanyao', 14], ['pinfu', 12], ['yakuhai', 14], ['toitoi', 6], ['chiitoi', 7], ['chanta', 6], ['honitsu', 8], ['chinitsu', 3], ['sanshoku', 4], ['ittsu', 4], ['daisangen', 1], ['suuankou', 1]];
  // opts: { themes: [[theme, weight]...], allowOpen: true, dora: false }
  function genHand(opts = {}) {
    const o = Object.assign({ themes: DEFAULT_THEMES, allowOpen: true, dora: false }, opts);
    for (let i = 0; i < 400; i++) { const r = buildHand(wpick(o.themes), o); if (r) return r; }
    throw new Error('hand generation failed');
  }

  const MJ = {
    HONOR, KNUM, SUIT, YAOCHU, FU_LIST, YAKU, WAIT_NAME,
    isHonor, suitOf, numOf, isTerm, isYao, tileName, kindOf, isRed, doraOf, sortTiles,
    parse, toStr, toCounts, countsToKinds,
    decompose, isChiitoi, isKokushi, isAgari, shanten, waits,
    makeHand, interpretations, analyze, basicOf, payment, comboExists,
    mulberry32, setRandom, rnd, pick, wpick, shuffle, makeWall, genHand,
  };
  if (typeof module === 'object' && module.exports) module.exports = MJ;
  else root.MJ = MJ;
})(typeof globalThis !== 'undefined' ? globalThis : this);
