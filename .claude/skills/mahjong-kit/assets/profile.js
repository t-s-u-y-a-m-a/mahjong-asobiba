/* mahjong-kit profile.js — 麻雀あそび場の共通プロフィール `MJP`
 * ・ニックネームを全ゲームで1つにする（最初の1回だけ聞く。どこで変えても全ゲームに反映）
 * ・メダル：各ゲームで遊ぶとたまり、役ガチャで使う
 * 保存：localStorage 'mj-profile-v1'（同じページの全ゲームで共有）＋ クラウド data/users/{uid}/profile
 * メダルは「もらった合計 earned」と「使った合計 spent」を別々に持つ。どちらも増えるだけなので、
 * 端末とクラウドの値は大きいほうを取るだけで安全にまとまる。残り = earned - spent。
 */
(function (root) {
  'use strict';
  var KEY = 'mj-profile-v1', NICK_MAX = 12, START_BONUS = 30;
  var listeners = [], cloud = { db: null, uid: null, queue: Promise.resolve(), last: '' };

  function int(v) { v = Math.floor(Number(v) || 0); return v > 0 ? v : 0; }
  function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, NICK_MAX); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function norm(o) {
    o = o && typeof o === 'object' ? o : {};
    return {
      nick: clean(o.nick), nickAt: Number(o.nickAt) || 0,
      earned: int(o.earned), spent: int(o.spent),
      log: Array.isArray(o.log) ? o.log.filter(function (x) { return x && x.at; }).slice(-30) : [],
      daily: String(o.daily || ''), started: !!o.started
    };
  }
  function readLocal() { try { return norm(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return norm(null); } }
  var P = readLocal();
  if (!P.started) { P.started = true; P.earned += START_BONUS; P.log.push({ at: Date.now(), n: START_BONUS, why: 'はじめてボーナス' }); writeLocal(); }

  function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} }
  function changed() { writeLocal(); listeners.forEach(function (f) { try { f(api); } catch (e) {} }); pushCloud(); }

  // 他のタブで変わったとき・ブラウザの「戻る」で前の画面がそのまま戻ってきたときは、保存し直された値を読み直す
  function reload() { P = readLocal(); listeners.forEach(function (f) { try { f(api); } catch (er) {} }); }
  try {
    root.addEventListener('storage', function (e) { if (e.key === KEY) reload(); });
    root.addEventListener('pageshow', function (e) { if (e.persisted) reload(); });
  } catch (e) {}

  function merge(r) {
    r = norm(r);
    var before = JSON.stringify(P);
    if (r.nick && (!P.nick || r.nickAt > P.nickAt)) { P.nick = r.nick; P.nickAt = r.nickAt; }
    P.earned = Math.max(P.earned, r.earned); P.spent = Math.max(P.spent, r.spent);
    if (r.daily > P.daily) P.daily = r.daily;
    var seen = {}; P.log = P.log.concat(r.log).filter(function (x) { var k = x.at + ':' + x.n; if (seen[k]) return false; seen[k] = 1; return true; })
      .sort(function (a, b) { return a.at - b.at; }).slice(-30);
    return JSON.stringify(P) !== before;
  }
  function pushCloud() {
    if (!cloud.db || !cloud.uid) return;
    cloud.queue = cloud.queue.then(function () {
      var body = JSON.stringify(P);
      if (body === cloud.last) return;
      return cloud.db.doc('data/users/' + cloud.uid + '/profile').set(JSON.parse(body)).then(function () { cloud.last = body; });
    }).catch(function () {});
  }

  // ---- メダル獲得の表示（どのゲームでも同じ見た目） ----
  var cssDone = false;
  function css() {
    if (cssDone || !root.document) return; cssDone = true;
    var s = document.createElement('style');
    s.textContent = '.mjp-pop{position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translate(-50%,-140%);z-index:2147483000;' +
      'display:flex;align-items:center;gap:8px;padding:8px 16px 8px 8px;border-radius:999px;background:#1B2B24;color:#fff;' +
      'font:800 14px/1.2 "M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);' +
      'transition:transform .35s cubic-bezier(.2,1.4,.4,1);pointer-events:none}' +
      '.mjp-pop.on{transform:translate(-50%,0)}.mjp-pop small{font-weight:700;opacity:.75;font-size:12px}' +
      '.mjp-coin{flex:none;display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;' +
      'background:radial-gradient(circle at 35% 30%,#FFE9A0,#E3B341 55%,#B8860B);color:#6B4A00;font-size:13px;font-weight:900;box-shadow:inset 0 0 0 2px rgba(255,255,255,.45)}' +
      '.mjp-coin.sm{width:18px;height:18px;font-size:10px;vertical-align:-3px}';
    document.head.appendChild(s);
  }
  function pop(n, why) {
    if (!root.document || !document.body) return;
    css();
    var el = document.createElement('div'); el.className = 'mjp-pop'; el.setAttribute('role', 'status');
    var c = document.createElement('span'); c.className = 'mjp-coin'; c.textContent = 'M';
    var t = document.createElement('span'); t.textContent = '+' + n + ' メダル ';
    var sm = document.createElement('small'); sm.textContent = why || ''; t.appendChild(sm);
    el.appendChild(c); el.appendChild(t); document.body.appendChild(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('on'); }); });
    setTimeout(function () { el.classList.remove('on'); setTimeout(function () { el.remove(); }, 400); }, 2600);
  }

  var api = {
    NICK_MAX: NICK_MAX,
    nick: function () { return P.nick; },
    /** ニックネームを決める・変える（空なら false） */
    setNick: function (v) { v = clean(v); if (!v) return false; if (v !== P.nick) { P.nick = v; P.nickAt = Date.now(); changed(); } return true; },
    /** 共通のニックネームがまだ無いときだけ、ゲームに残っていた名前を引き継ぐ */
    adoptNick: function (v) { v = clean(v); if (!P.nick && v) { P.nick = v; P.nickAt = 1; changed(); } return P.nick; },
    medals: function () { return Math.max(0, P.earned - P.spent); },
    earned: function () { return P.earned; },
    log: function () { return P.log.slice(); },
    /** メダルをもらう。n は整数。表示も出す（quiet で出さない） */
    earn: function (n, why, quiet) {
      n = int(n); if (!n) return 0;
      P.earned += n; P.log.push({ at: Date.now(), n: n, why: String(why || '').slice(0, 24) }); P.log = P.log.slice(-30);
      changed(); if (!quiet) pop(n, why); return n;
    },
    /** メダルを使う。足りなければ false */
    spend: function (n) { n = int(n); if (api.medals() < n) return false; P.spent += n; changed(); return true; },
    /** 今日の1回（無料ガチャなど）がまだ使えるか */
    dailyReady: function () { return P.daily !== today(); },
    useDaily: function () { if (!api.dailyReady()) return false; P.daily = today(); changed(); return true; },
    onChange: function (f) { listeners.push(f); },
    /** ゲームの initCloud で db と uid が取れたら呼ぶ。クラウドの値とまとめる */
    attachCloud: function (db, uid) {
      if (!db || !uid || cloud.uid === uid) return Promise.resolve();
      cloud.db = db; cloud.uid = uid;
      return db.doc('data/users/' + uid + '/profile').get().then(function (snap) {
        var d = snap.exists ? snap.data() : null;
        if (d) cloud.last = JSON.stringify(norm(d));
        if (d && merge(d)) { writeLocal(); listeners.forEach(function (f) { try { f(api); } catch (e) {} }); }
        pushCloud();
      }).catch(function () {});
    },
    coinHTML: function (sm) { css(); return '<span class="mjp-coin' + (sm ? ' sm' : '') + '" aria-hidden="true">M</span>'; }
  };
  root.MJP = api;
})(typeof window !== 'undefined' ? window : globalThis);
