# engine.js / tiles.js の API

## 目次
- 牌の表し方
- 文字列と変換
- 和了・向聴・待ち
- 役と点数（analyze）
- 乱数と手の生成
- tiles.js
- よくある落とし穴

## 牌の表し方
- **種類ID（kind）**：0-8 萬子、9-17 筒子、18-26 索子、27 東 28 南 29 西 30 北 31 白 32 發 33 中
- **枚数配列（counts）**：長さ34。`MJ.toCounts(kinds)` で作る。和了・向聴・待ちは counts を受け取る
- **個別ID（0-135）**：対局ゲームで山を作るとき。`MJ.kindOf(id) = id >> 2`、赤五は `MJ.isRed(id)`（16/52/88）。`MJ.makeWall()` でシャッフル済みの136枚
- 自風・場風は kind（27-30）で持つ。`makeHand` には 0-3 でも渡せる（0=東）

## 文字列と変換
| 関数 | 例 |
|---|---|
| `parse(str)` | `'123m456p11z'` → `[0,1,2,12,13,14,27,27]`（`0` は赤五として 5 扱い） |
| `toStr(kinds)` | 逆変換（ソートされる） |
| `tileName(k)` | `'一萬'` `'東'` |
| `doraOf(indicator)` | ドラ表示牌 → ドラ |
| `isHonor / isTerm / isYao / suitOf / numOf` | 判定・属性 |

## 和了・向聴・待ち
| 関数 | 説明 |
|---|---|
| `isAgari(c)` | 副露を除く 3n+2 枚が和了形か（通常形・七対子・国士） |
| `decompose(c, nSets?)` | `[{pair, sets:[{kind:'seq'|'trip', tile}]}]`。同じ分解は1回だけ |
| `shanten(c, meldCount=0)` | -1 和了 / 0 テンパイ / 1… 。副露があるときは meldCount を渡す（七対子・国士は見ない） |
| `waits(c)` | 3n+1 枚のテンパイ時の待ち kind 配列。自分で4枚使う牌は除く |
| `isChiitoi(c) / isKokushi(c)` | 14枚の形判定 |

## 役と点数（analyze）
```js
const hand = MJ.makeHand({
  hand: '234m567p55p789s23s', win: '1s',   // hand は和了牌を除いた手
  melds: [{ type: 'pon', s: '777z', side: 1 }],  // chi / pon / minkan(kan) / ankan、side=横にする牌
  tsumo: false, riichi: true, seat: 1, round: 0, dora: 2,
  // 任意：ippatsu doubleRiichi haitei houtei rinshan chankan tenhou chiihou
});
const r = MJ.analyze(hand);
```
戻り値（いちばん点が高い解釈）：
- `r === null` … 和了形ではない
- `r.valid === false` … 和了形だが役なし
- `r.yaku` … `[{id, name, han}]`（鳴き時の食い下がり反映済み）。役満のときは空で `r.yakuman` に `[{id, name}]`
- `r.fu`（切り上げ後）, `r.fuRaw`, `r.fuItems`（`[説明, 符]` の配列＝解説にそのまま使える）, `r.fuNote`
- `r.han`（ドラ込み）, `r.dora`, `r.wait`（ryanmen/kanchan/penchan/tanki/shanpon/kokushi13）, `r.waitName`
- `r.pay` … `{ text:'7700点'|'2600オール'|'1300-2600', total, ron | all | ko+oya, limit:'満貫'… }`

役ID：riichi ippatsu tsumo pinfu tanyao iipeikou haku hatsu chun bakaze jikaze haitei houtei rinshan chankan doubleRiichi sanshoku ittsu chanta chiitoi toitoi sanankou doukou sankantsu shousangen honroutou ryanpeikou junchan honitsu chinitsu ／ 役満：kokushi suuankou daisangen shousuushii daisuushii tsuuiisou ryuuiisou chinroutou chuuren suukantsu tenhou chiihou。名前と翻は `MJ.YAKU[id]`。

`MJ.payment(fu, han, dealer, tsumo)` は手なしで点数だけ（早見表・点数クイズ用）。`MJ.comboExists(fu, han, tsumo)` で実戦にない組み合わせ（20符ロンなど）を除ける。

ルールの前提：役満は複合を足す（ダブル役満扱いの区別はしない）、数え役満あり、切り上げ満貫なし、連風牌の雀頭は2符。

## 乱数と手の生成
- `MJ.genHand({ themes, allowOpen=true, dora=false })` → `{ hand, res, theme }`。必ず役のある14枚・5枚目なし
  - theme：free tanyao pinfu yakuhai toitoi chiitoi chanta honitsu chinitsu sanshoku ittsu daisangen suuankou
  - `themes: [['tanyao', 3], ['pinfu', 1]]` のように重みで指定
- `MJ.setRandom(MJ.mulberry32(seed))` で再現できる乱数に切り替え（デイリー問題、テスト）。`MJ.setRandom()` で戻す
- `rnd(n) / pick(a) / wpick([[x,重み]...]) / shuffle(a)`

## tiles.js
```js
Tiles.svg(k)                       // 立て牌
Tiles.svg(k, { side: true })       // 横向き
Tiles.svg(k, { back: true })       // 伏せ牌
Tiles.svg(k, { red: true })        // 赤五
Tiles.row([k...])                  // 並べた <div class="grp">
Tiles.meld({ type, tiles, side })  // 副露
Tiles.hand(hand)                   // makeHand / genHand の hand をまるごと（和了牌は右に離して表示）
Tiles.injectCSS()                  // 牌の CSS を入れる（テンプレートには最初から入っている）
```
大きさは CSS 変数 `--tw`。返り値は HTML 文字列なので `innerHTML` に入れる。

## よくある落とし穴
- `hand.concealed` は**和了牌を含む**。`makeHand` の `hand` は**含まない**。混ぜない
- シャンポン待ちのロンで完成した刻子は明刻（三暗刻・四暗刻・符に効く）。エンジンは処理済み
- 鳴いた手で `shanten` を呼ぶときは `meldCount` を渡さないと値がずれる
- `waits` は 3n+1 枚以外だと空配列を返す
- 問題を手で書いたら、必ず `analyze` に通して想定どおりか確かめる（`scripts/test_engine.js` の `--quiz` と同じやり方）
