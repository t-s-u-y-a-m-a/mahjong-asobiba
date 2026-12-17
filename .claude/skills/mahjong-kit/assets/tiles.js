/* mahjong-kit tiles.js — 麻雀牌の SVG 描画（依存なし、DESIGN.md 準拠）
 * 使い方：
 *   Tiles.injectCSS()                         // 牌用の CSS を <head> に1回入れる（自前で書くなら不要）
 *   Tiles.svg(kind)                           // 立て牌
 *   Tiles.svg(kind, { side: true })           // 横向き（鳴いた牌）
 *   Tiles.svg(kind, { back: true })           // 伏せ牌
 *   Tiles.svg(kind, { red: true })            // 赤五（五萬・五筒・五索のみ意味がある）
 *   Tiles.row([kind...])                      // 牌を横に並べた <div class="grp">
 *   Tiles.meld({ type:'pon', tiles:[...], side:1 })   // 副露（chi/pon/minkan/ankan）
 *   Tiles.hand(hand)                          // engine.js の hand（concealed/melds/win/tsumo）をまるごと
 * 牌の大きさは CSS 変数 --tw（立て牌の幅）で変える。色は --tile-* / --pin-* トークン。
 */
(function (root) {
  'use strict';
  const HONOR = ['東', '南', '西', '北', '白', '發', '中'];
  const KNUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const SUIT = ['萬', '筒', '索'];
  const nameOf = t => t >= 27 ? HONOR[t - 27] : KNUM[t % 9] + SUIT[Math.floor(t / 9)];

  const PIN = {
    2: [[15,10.5,6],[15,27,6]], 3: [[8,8,4.8],[15,18.5,4.8],[22,29,4.8]],
    4: [[9,11,5],[21,11,5],[9,26,5],[21,26,5]], 5: [[8.5,9,4.3],[21.5,9,4.3],[15,18.5,4.3],[8.5,28,4.3],[21.5,28,4.3]],
    6: [[9.5,7,4.2],[20.5,7,4.2],[9.5,18.5,4.2],[20.5,18.5,4.2],[9.5,30,4.2],[20.5,30,4.2]],
    7: [[7,6,3.5],[15,10,3.5],[23,14,3.5],[10,22.5,3.7],[20,22.5,3.7],[10,31,3.7],[20,31,3.7]],
    8: [[10,5.5,3.7],[20,5.5,3.7],[10,14,3.7],[20,14,3.7],[10,23,3.7],[20,23,3.7],[10,31.5,3.7],[20,31.5,3.7]],
    9: [[7,7,3.7],[15,7,3.7],[23,7,3.7],[7,18.5,3.7],[15,18.5,3.7],[23,18.5,3.7],[7,30,3.7],[15,30,3.7],[23,30,3.7]]
  };
  const PINC = { 2:'gb', 3:'brg', 4:'bggb', 5:'bgrgb', 6:'ggrrrr', 7:'gggrrrr', 8:'bbbbbbbb', 9:'bbbrrrggg' };
  const SOU = {
    2: [[15,10],[15,27]], 3: [[15,10],[9,27],[21,27]], 4: [[10,10],[20,10],[10,27],[20,27]],
    5: [[8,10],[22,10],[15,18.5],[8,27],[22,27]], 6: [[7,10],[15,10],[23,10],[7,27],[15,27],[23,27]],
    7: [[15,6.5],[7,19],[15,19],[23,19],[7,30.5],[15,30.5],[23,30.5]],
    8: [[6,10],[12,10],[18,10],[24,10],[6,27],[12,27],[18,27],[24,27]],
    9: [[7,7],[15,7],[23,7],[7,18.5],[15,18.5],[23,18.5],[7,30],[15,30],[23,30]]
  };
  const SOUR = { 5:[2], 7:[0], 9:[1,4,7] };

  // 30×37 の表面に描く絵柄
  function art(t, red) {
    if (t >= 27) {
      const h = t - 27;
      if (h === 4) return '<rect x="7.5" y="7" width="15" height="23" rx="1.5" fill="none" class="sb-b" stroke-width="1.8"/><rect x="10.3" y="9.8" width="9.4" height="17.4" rx="1" fill="none" class="sb-b" stroke-width=".7"/>';
      const cls = h === 5 ? 'fb-g' : h === 6 ? 'fb-r' : 'fb-k';
      return `<text x="15" y="26" text-anchor="middle" font-size="19" class="${cls} tk">${HONOR[h]}</text>`;
    }
    const s = Math.floor(t / 9), n = t % 9 + 1;
    if (s === 0) return `<text x="15" y="15.5" text-anchor="middle" font-size="12.5" class="${red ? 'fb-r' : 'fb-k'} tk">${KNUM[n-1]}</text><text x="15" y="32.5" text-anchor="middle" font-size="13.5" class="fb-r tk">萬</text>`;
    if (s === 1) {
      if (n === 1) return '<circle cx="15" cy="18.5" r="10.5" fill="none" class="sb-g" stroke-width="2.2"/><circle cx="15" cy="18.5" r="6.8" fill="none" class="sb-r" stroke-width="1.8"/><circle cx="15" cy="18.5" r="3.2" class="fb-b"/>';
      const col = red ? 'r'.repeat(n) : PINC[n];
      return PIN[n].map(([x,y,r],i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" class="sb-${col[i]}" stroke-width="${(r*.38).toFixed(2)}"/><circle cx="${x}" cy="${y}" r="${(r*.36).toFixed(2)}" class="fb-${col[i]}"/>`).join('');
    }
    if (n === 1) return '<path d="M15 12c5 0 8 5 7 11-1 5-4 8-7 8s-6-3-7-8c-1-6 2-11 7-11z" class="fb-g"/><circle cx="15" cy="9" r="3.6" class="fb-r"/><circle cx="16.2" cy="8.4" r=".9" class="tf" stroke="none"/><path d="M10 30l-3 4.5M15 31v4.5M20 30l3 4.5" class="sb-g" stroke-width="1.6" stroke-linecap="round" fill="none"/><path d="M12 19q3 4 6 0" class="sb-r" stroke-width="1" fill="none"/>';
    const h = n === 7 || n === 9 ? 8 : 10;
    return SOU[n].map(([x,y],i) => { const c = red || (SOUR[n]||[]).includes(i) ? 'r' : 'g'; return `<rect x="${x-1.6}" y="${y-h/2}" width="3.2" height="${h}" rx="1.6" class="fb-${c}"/><line x1="${x-1.6}" x2="${x+1.6}" y1="${y}" y2="${y}" class="tf" stroke-width=".8" style="stroke:var(--tile-face)"/>`; }).join('');
  }

  // o: { side, back, red, cls, label }
  function svg(t, o = {}) {
    const name = o.label || (o.back ? '伏せた牌' : (o.red ? '赤' : '') + nameOf(t) + (o.side ? '（横向き）' : ''));
    const extra = o.cls ? ' ' + o.cls : '';
    if (o.side) return `<svg class="t side${extra}" viewBox="0 0 40 33" role="img" aria-label="${name}"><rect width="40" height="33" rx="4" class="te"/><rect width="40" height="30" rx="4" class="${o.back ? 'tb' : 'tf'}"/>${o.back ? '' : `<g transform="translate(1.5,30) rotate(-90)">${art(t, o.red)}</g>`}</svg>`;
    return `<svg class="t${extra}" viewBox="0 0 30 40" role="img" aria-label="${name}"><rect width="30" height="40" rx="4" class="te"/><rect width="30" height="37" rx="4" class="${o.back ? 'tb' : 'tf'}"/>${o.back ? '' : art(t, o.red)}</svg>`;
  }
  const row = (tiles, o) => `<div class="grp">${tiles.map(t => svg(t, o)).join('')}</div>`;
  const MELD_LABEL = { chi: 'チー', pon: 'ポン', minkan: '明槓', ankan: '暗槓' };
  function meld(m) {
    const parts = m.type === 'ankan'
      ? m.tiles.map((t, i) => svg(t, { back: i === 0 || i === 3 }))
      : m.tiles.map((t, i) => svg(t, { side: i === m.side }));
    const label = MELD_LABEL[m.type] || '';
    return `<div class="grp" title="${label}" aria-label="${label}">${parts.join('')}</div>`;
  }
  // engine.js の hand を描く。和了牌は右に離して「ツモ／ロン」ラベル付き。win を省くと手牌だけ
  function hand(h, o = {}) {
    const rest = h.concealed.slice();
    if (h.win != null && h.win >= 0) rest.splice(rest.indexOf(h.win), 1);
    let html = `<div class="hand"><div class="grp">${rest.map(t => svg(t)).join('')}</div>`;
    if (h.win != null && h.win >= 0) html += `<div class="wintile"><span class="lab">${o.winLabel || (h.tsumo ? 'ツモ' : 'ロン')}</span>${svg(h.win)}</div>`;
    html += '</div>';
    if (h.melds && h.melds.length) html += `<div class="handlab">鳴いた面子・槓子</div><div class="melds">${h.melds.map(meld).join('')}</div>`;
    return html;
  }

  const CSS = `
.t{width:var(--tw,30px);height:calc(var(--tw,30px) * 4 / 3);flex:none;display:block}
.t.side{width:calc(var(--tw,30px) * 4 / 3);height:calc(var(--tw,30px) * 1.1)}
.tf{fill:var(--tile-face,#FBF8EF);stroke:var(--tile-edge,#D8CFB6);stroke-width:.6}
.te{fill:var(--tile-edge,#D8CFB6)}
.tb{fill:var(--tile-back,#2F7D5E)}
.fb-b{fill:var(--pin-blue,#1F4F9C)}.fb-g{fill:var(--pin-green,#2C7A3F)}.fb-r{fill:var(--pin-red,#C0392B)}.fb-k{fill:var(--tile-ink,#1B1B1B)}
.sb-b{stroke:var(--pin-blue,#1F4F9C)}.sb-g{stroke:var(--pin-green,#2C7A3F)}.sb-r{stroke:var(--pin-red,#C0392B)}
.tk{font-family:var(--font-tile,"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif);font-weight:700}
.hand{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 8px}
.grp{display:flex;align-items:flex-end;gap:1px;flex:none}
.wintile{display:flex;flex-direction:column;align-items:center;gap:2px;margin-left:4px}
.wintile .lab{font-size:10px;font-weight:800;color:var(--accent,#D9452B);letter-spacing:.05em;line-height:1}
.wintile .t{filter:drop-shadow(0 0 2px var(--accent,#D9452B))}
.handlab{font-size:11px;font-weight:700;color:var(--muted,#5C6E66);margin-top:6px}
.melds{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
`;
  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('mj-tiles-css')) return;
    const st = document.createElement('style'); st.id = 'mj-tiles-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  const Tiles = { svg, art, row, meld, hand, injectCSS, CSS, nameOf };
  if (typeof module === 'object' && module.exports) module.exports = Tiles;
  else root.Tiles = Tiles;
})(typeof globalThis !== 'undefined' ? globalThis : this);
