---
name: mahjong-kit
description: 麻雀（リーチ麻雀）のWebアプリ・ゲーム・クイズ・練習ツールを作る・直すときの共通キット。テスト済みの判定エンジン（和了・向聴数・待ち・役・符・点数計算・ランダムな和了手の生成）、牌のSVG描画、共通デザインのHTMLひな形、ランキング保存の書き方が入っている。麻雀、牌、役、点数計算、符、シャンテン、待ち、何切る、守備・ベタオリ、CPU対戦、役当てクイズ、点数クイズ、麻雀教室、mahjong-suite などの話が出たら、「スキルを使って」と言われなくても必ずこのスキルを使うこと。既存の麻雀アプリ（mahjong-*, yaku-gacha）の修正や、それらを1つにまとめる作業でも使う。
---

# 麻雀アプリ制作キット

この作業フォルダには麻雀アプリがいくつもあり（CPU対戦、守備クイズ、きほん教室、点数計算チャレンジ、役当てクイズ、役ガチャ、入口の麻雀あそび場）、以前はどれも牌の描画・和了判定・点数計算・保存処理を別々に書いていた（今はすべてこのキットに置き換え済み）。判定ロジックを毎回書き直すと、アプリごとに点数や役が少しずつ食い違うバグが入りやすい。牌の描画を書き直すと見た目もずれる。このキットの部品を使えば、どのアプリも同じ結果と同じ見た目になり、Claude はゲームの中身に時間を使える。

## 部品

| ファイル | 中身 | 使う場面 |
|---|---|---|
| `assets/engine.js` | 判定エンジン `MJ`（依存なし、ブラウザでも Node でも動く） | 和了・向聴・待ち・役・符・点数・手の生成 |
| `assets/tiles.js` | 牌の SVG 描画 `Tiles` | 牌・手牌・副露を表示する |
| `assets/profile.js` | 共通プロフィール `MJP`（全ゲーム共通のニックネームとメダル） | ニックネームを聞く・表示する、遊び終わりにメダルを渡す、ガチャでメダルを使う |
| `assets/furigana.js` | 読みにくい麻雀用語に自動でルビを付ける `MJFurigana` | どのアプリにも入れる。用語や読みは DICT に足す。ニックネームを出す要素には `data-noruby` を付ける |
| `assets/app-template.html` | 共通デザインのシェル（トップバー、タブ、カード、牌 CSS、保存処理、ルーター） | 新しいアプリの出発点 |
| `scripts/inline.ps1` / `inline.js` | HTML の `<script data-mj="engine">` `<script data-mj="tiles">` `<script data-mj="profile">` `<script data-mj="furigana">` に assets の最新版を流し込む | 組み込み・更新 |
| `scripts/run_tests.ps1` | Node なしでテストを実行（Edge ヘッドレス）。`-Quiz` / `-Questions` で問題データも照合 | エンジンを触ったあと、問題データを作ったあと |
| `scripts/test_engine.js` / `test_engine.html` | テスト本体（Node やブラウザでも動く） | 同上 |
| `references/engine-api.md` | API の詳細と落とし穴 | エンジンを呼ぶコードを書く前に読む |
| `references/design.md` | 色・文字・レイアウト・牌の描き方の仕様 | 見た目を新しく作る・変えるとき |
| `references/storage.md` | localStorage とランキング（db）の保存の形 | 記録・ランキングを付けるとき |

## 新しいアプリを作るとき

1. `assets/app-template.html` をアプリのフォルダに `index.html` としてコピーし、`<title>`、`.logo`、`LS` のキー、タブを書き換える
2. `scripts/inline.ps1 <index.html>` を実行して engine.js と tiles.js を流し込む。Windows では PowerShell 版を使う（Node は入っていないことが多い）
   ```powershell
   powershell -ExecutionPolicy Bypass -File <kit>\scripts\inline.ps1 <app>\index.html
   ```
3. `references/engine-api.md` を読んでから、ゲームの中身を `VIEWS` と自前の関数で書く。判定・点数・牌の描画は**自分で書かずに** `MJ.*` と `Tiles.*` を呼ぶ。足りない機能があれば、アプリ側に書かずに engine.js に足してテストを追加する（次のアプリも使えるように）
4. 問題データ（手牌と想定の役・点数）を手で書いたときは、頭の中での照合で済ませず、実際に `MJ.analyze(MJ.makeHand(q))` に全問通して想定と一致するか確かめる。手書きの問題は意外と間違う。QUESTIONS 形式なら配列をファイルに書いて次を実行すれば、Node がなくても数秒で済む（NG の問題と、実際に成立した役が表示される）
   ```powershell
   powershell -ExecutionPolicy Bypass -File <kit>\scripts\run_tests.ps1 -Questions <questions.js>
   ```
5. ブラウザで表示を確かめる。スマホ幅（375px）で14枚の手牌が1行に収まっているか、ダークモードで牌が読めるかを見る
6. Artifact として公開する場合は、Artifact サーバーの guide（pages）を読み、db を使うなら `describe_capabilities` を呼んでから公開する

ひな形は Artifact 公開用の**断片**（`<html>` `<head>` `<body>` を書かない形）になっている。ローカルで開くときは、`mahjong-defense/preview.sh` と同じように外側を足すか、そのままブラウザで開く（ブラウザが補う）。

## 既存アプリを直すとき

- そのアプリが独自の判定ロジックを持っている場合、バグ修正のついでに全部を置き換えようとしない。まずそのバグを直し、同じ手を `MJ.analyze` に通して結果を比べる。食い違いがあれば、どちらが正しいかをユーザーに示す
- 置き換えを頼まれたら、アプリ内の判定コードを `<script data-mj="engine">` に差し替え、呼び出し側を engine-api.md の名前に合わせる。データ構造の違い（例：役当てクイズの `{t, s}` 形式の副露）は `MJ.makeHand` が吸収する
- 作業フォルダの既存アプリは、すでにすべてこのキットに載っている（どれも `data-mj` の印を持つ）。直すときは印の中を手で書き換えず、キット側を直して `inline.ps1` を流し直す。アプリごとの事情：
  - `mahjong-defense` は `src/` から `build.sh` で組み立てる。build.sh が `inline.ps1` を呼ぶので、直すのは `src/` で、出来上がりの HTML ではない。アプリ側の判定は `DEF` という名前（キットの `MJ` とぶつけないため）
  - `mahjong-yaku-quiz` はアプリ側の判定を `YQ` という名前で持ち、`YQ.judge` が `MJ.analyze` を包んでいる
  - `mahjong/mahjong-cpu.html` は牌の絵柄に `Tiles.art` を使い、立体の枠と緑の背はアプリの CSS で描く。`tests/core.test.js` でアプリ側のテストもできる
  - `mahjong-suite/kihon-kyoshitsu.html` はアプリの `.hand` クラスとぶつかるため、キットの牌 CSS をアプリ側に写してある
  - 入口ページ `index.html`（麻雀あそび場）は牌アイコンにだけ `tiles.js` を使う。キットの `.t` がカード題名の `.t` とぶつかるので、牌 CSS は色の指定だけ写してある

## エンジンを変えたとき

`scripts/test_engine.js` にケースを足し、全部通ることを確かめる。このPCには Node がないので、Windows 標準の Edge をヘッドレスで使う `run_tests.ps1` で実行する（PowerShell から呼ぶ。Git Bash から呼ぶと結果を読めないことがある）:
```powershell
powershell -ExecutionPolicy Bypass -File <kit>\scripts\run_tests.ps1
powershell -ExecutionPolicy Bypass -File <kit>\scripts\run_tests.ps1 -Quiz <work>\mahjong-yaku-quiz\index.html   # 役当てクイズ全問との照合
```
Node がある環境なら `node scripts/test_engine.js [--quiz <html>]` でも同じ。アプリ自体の動作（出題の生成など）を大量に試したいときも、テスト用のコピーに検証スクリプトを足して同じように Edge のヘッドレスで `--dump-dom` すればよい。エンジンを変えたら、組み込んでいる各アプリで `inline.ps1` をもう一度実行して最新版にそろえる。

## ルールの前提（変えるならユーザーに確認）

一般的なリーチ麻雀。喰いタンあり、後付けあり、切り上げ満貫なし、数え役満あり、役満の複合は足し算、連風牌の雀頭は2符、七対子は25符、平和ツモは20符、鳴いた平和形のロンは30符。
