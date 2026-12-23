/* mahjong-kit furigana.js：画面に出た読みにくい麻雀用語へ、自動で読み仮名（ルビ）を付ける。
   使い方：data-mj="furigana" を付けた空の script 要素を置いて inline.ps1 で流し込むだけ。
   ・あとから innerHTML で描き直した部分にも付く（MutationObserver）
   ・同じ言葉は、段落・ボタン・セルごとに最初の1回だけ付ける（LIGHT の字はカードごとに1回）
   ・直後に「（よみ）」と書いてある言葉、data-noruby の中、入力欄、SVG には付けない
   ・ニックネームなど、人が入力した文字を出す要素には data-noruby を付けること */
(function (root) {
  'use strict';
  // 中国語由来の読みはカタカナ、日本語の読みはひらがな
  var DICT = {
    // 役
    '立直': 'リーチ', '門前清自摸和': 'メンゼンチンツモホー', '断么九': 'タンヤオ', '断幺九': 'タンヤオ', '平和': 'ピンフ',
    '一盃口': 'イーペーコー', '二盃口': 'リャンペーコー', '三色同順': 'サンショクドウジュン', '三色同刻': 'サンショクドウコー', '三色': 'サンショク',
    '一気通貫': 'イッキツウカン', '一通': 'イッツー', '混全帯么九': 'ホンチャンタイヤオチュー', '純全帯么九': 'ジュンチャンタイヤオチュー',
    '混全帯幺九': 'ホンチャンタイヤオチュー', '純全帯幺九': 'ジュンチャンタイヤオチュー',
    '対々和': 'トイトイホー', '三暗刻': 'サンアンコー', '三槓子': 'サンカンツ', '七対子': 'チートイツ', '小三元': 'ショウサンゲン',
    '混老頭': 'ホンロウトウ', '混一色': 'ホンイーソー', '清一色': 'チンイーソー', '嶺上開花': 'リンシャンカイホー', '槍槓': 'チャンカン',
    '海底摸月': 'ハイテイモーユエ', '海底撈月': 'ハイテイラオユエ', '河底撈魚': 'ホーテイラオユイ', '海底': 'ハイテイ', '河底': 'ホーテイ',
    '国士無双': 'コクシムソウ', '四暗刻': 'スーアンコー', '大三元': 'ダイサンゲン', '字一色': 'ツーイーソー', '緑一色': 'リューイーソー',
    '清老頭': 'チンロウトウ', '小四喜': 'ショウスーシー', '大四喜': 'ダイスーシー', '四槓子': 'スーカンツ', '九蓮宝燈': 'チューレンポートー',
    '天和': 'テンホー', '地和': 'チーホー', '役満': 'やくまん', '役牌': 'やくはい', '一発': 'いっぱつ',
    // 牌
    '萬子': 'マンズ', '筒子': 'ピンズ', '索子': 'ソーズ', '字牌': 'じはい', '数牌': 'しゅうはい', '風牌': 'かぜはい', '三元牌': 'サンゲンパイ',
    '么九牌': 'ヤオチューハイ', '幺九牌': 'ヤオチューハイ', '老頭牌': 'ロウトウハイ', '中張牌': 'チュンチャンパイ', '客風牌': 'オタかぜはい', '手牌': 'てはい', '配牌': 'はいパイ',
    '打牌': 'だはい', '安牌': 'あんぱい', '王牌': 'ワンパイ', '嶺上牌': 'リンシャンハイ', '表示牌': 'ひょうじはい', '宣言牌': 'せんげんはい',
    '場風牌': 'ばかぜはい', '自風牌': 'じかぜはい', '連風牌': 'レンフォンパイ', '場風': 'ばかぜ', '自風': 'じかぜ', '麻雀牌': 'マージャンはい', '發': 'ハツ',
    // 形と待ち
    '面子': 'メンツ', '順子': 'シュンツ', '刻子': 'コーツ', '槓子': 'カンツ', '対子': 'トイツ', '搭子': 'ターツ', '雀頭': 'じゃんとう',
    '暗刻': 'アンコウ', '明刻': 'ミンコウ', '暗槓': 'アンカン', '明槓': 'ミンカン', '加槓': 'カカン', '大明槓': 'ダイミンカン', '副露': 'フーロ',
    '両面': 'リャンメン', '嵌張': 'カンチャン', '辺張': 'ペンチャン', '単騎': 'たんき', '双碰': 'シャンポン', '聴牌': 'テンパイ', '一向聴': 'イーシャンテン', '二向聴': 'リャンシャンテン', '三向聴': 'サンシャンテン', '三面張': 'サンメンチャン', '向聴': 'シャンテン',
    '門前': 'メンゼン', '和了': 'あがり', '自摸': 'ツモ', '栄和': 'ロン', '放銃': 'ほうじゅう', '現物': 'げんぶつ', '壁': 'かべ',
    // 進行と点数
    '東場': 'トンば', '南場': 'ナンば', '東風戦': 'トンぷうせん', '半荘戦': 'ハンチャンせん', '半荘': 'ハンチャン', '連荘': 'レンチャン', '流局': 'りゅうきょく',
    '上家': 'かみちゃ', '下家': 'しもちゃ', '対面': 'トイメン', '東家': 'トンチャ', '南家': 'ナンチャ', '西家': 'シャーチャ', '北家': 'ペーチャ',
    '点棒': 'てんぼう', '供託': 'きょうたく', '罰符': 'ばっぷ', '副底': 'フーテイ', '翻数': 'ハンすう', '跳満': 'はねまん', '満貫': 'まんがん', '倍満': 'ばいまん', '三倍満': 'さんばいまん',
    '本場': 'ほんば', '見逃': 'みのが', '喰': 'く', '巡': 'じゅん', '卓': 'たく', '伏': 'ふ', '内訳': 'うちわけ', '天井': 'てんじょう',
    // 1字
    '捨て牌': 'すてはい', '牌山': 'はいやま', '河': 'ホー', '牌': 'はい', '符': 'ふ', '翻': 'ハン', '萬': 'マン', '筒': 'ピン', '索': 'ソー'
  };
  var LIGHT = { '牌': 1, '符': 1, '翻': 1, '萬': 1, '筒': 1, '索': 1, '役満': 1, '卓': 1, '巡': 1, '河': 1 };
  var RE = new RegExp(Object.keys(DICT).sort(function (a, b) { return b.length - a.length; }).join('|'), 'g');
  var SKIP = 'script,style,textarea,select,input,svg,ruby,title,[data-noruby],[contenteditable]';
  var BLOCK = 'p,li,td,th,button,a,h1,h2,h3,h4,dt,dd,label,summary';
  var CARD = '.card,.sheet,section,dialog,[role=dialog],table,main';

  function reading(w, s, i) {
    var next = s.slice(i + w.length), prev = s.charAt(i - 1);
    if (/^（[ぁ-んァ-ヶー]+[）・、／]/.test(next)) return '';                       // すでに読みが書いてある
    if (w === '和了' && /^[らりるれろっ]/.test(next)) return 'あが';       // 和了る
    if ((w === '萬' || w === '筒' || w === '索') && !/[一二三四五六七八九]/.test(prev)) return '';   // 検索 などは対象外
    if (w === '一通' && /^り/.test(next)) return '';                      // 一通り（ひととおり）
    if (w === '伏' && !/^せ/.test(next)) return '';
    if (w === '喰' && !/^[いっうわ]/.test(next)) return '';
    if (w === '見逃' && !/^[しさすせ]/.test(next)) return '';
    if (w === '翻' && !/[0-9０-９一二三四五六七八九十+＋}\s]/.test(prev || ' ')) return '';
    return DICT[w];
  }
  function has(scope, w) {
    var list = scope.querySelectorAll('ruby[data-w]');
    for (var i = 0; i < list.length; i++) if (list[i].getAttribute('data-w') === w) return true;
    return false;
  }
  function apply(node) {
    var s = node.nodeValue, el = node.parentElement;
    if (!s || !el) return;
    RE.lastIndex = 0;
    if (!RE.test(s) || el.closest(SKIP)) return;
    var block = el.closest(BLOCK) || el, card = el.closest(CARD) || block;
    var seen = {}, frag = document.createDocumentFragment(), pos = 0, m, n = 0;
    RE.lastIndex = 0;
    while ((m = RE.exec(s))) {
      var w = m[0], r = reading(w, s, m.index);
      if (!r || seen[w] || has(LIGHT[w] ? card : block, w)) continue;
      seen[w] = 1; n++;
      if (m.index > pos) frag.appendChild(document.createTextNode(s.slice(pos, m.index)));
      if (/[・、／/＋]/.test(s.charAt(m.index - 1))) frag.appendChild(document.createElement('wbr'));   // ルビが続くと折り返されないため
      var ruby = document.createElement('ruby'), rt = document.createElement('rt');
      ruby.setAttribute('data-w', w); ruby.appendChild(document.createTextNode(w));
      rt.textContent = r; ruby.appendChild(rt); frag.appendChild(ruby);
      pos = m.index + w.length;
    }
    if (!n) return;
    if (pos < s.length) frag.appendChild(document.createTextNode(s.slice(pos)));
    // flex / grid の直下では、文字とルビが別々の部品に分かれて並びが崩れるので1つに包む
    if (/flex|grid/.test(getComputedStyle(el).display)) { var box = document.createElement('mj-f'); box.appendChild(frag); frag = box; }
    el.replaceChild(frag, node);
  }
  function scan(n) {
    if (!n.isConnected) return;
    if (n.nodeType === 3) { apply(n); return; }
    if (n.nodeType !== 1 || n.closest(SKIP)) return;
    var w = document.createTreeWalker(n, 4), list = [], t;
    while ((t = w.nextNode())) list.push(t);
    list.forEach(apply);
  }
  function start() {
    var st = document.createElement('style');
    st.textContent = 'ruby[data-w]{ruby-align:center;white-space:nowrap}ruby[data-w]>rt{font-size:max(.5em,8px);font-weight:500;line-height:1.1;letter-spacing:0;color:inherit;opacity:.85;user-select:none;-webkit-user-select:none}';
    document.head.appendChild(st);
    var ob = new MutationObserver(function (recs) {
      recs.forEach(function (r) { if (r.type === 'characterData') scan(r.target); else r.addedNodes.forEach(scan); });
      ob.takeRecords();
    });
    scan(document.body);
    ob.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  root.MJFurigana = { DICT: DICT, scan: scan };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})(window);
