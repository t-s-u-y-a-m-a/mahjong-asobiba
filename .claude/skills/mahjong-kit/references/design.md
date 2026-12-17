# 麻雀アプリ群 共通デザイン仕様

「麻雀きほん教室」「点数計算チャレンジ」「役ガチャ＆役図鑑」「役当てクイズ対決」を、あとで1つのアプリにまとめるための共通ルール。各アーティファクトはこの仕様に合わせる。

## カラートークン（:root に定義、ダーク時は再定義）

| トークン | ライト | ダーク | 用途 |
|---|---|---|---|
| --bg | #F3F6F2 | #0F1A16 | ページ背景 |
| --surface | #FFFFFF | #17251F | カード・シート |
| --surface-2 | #E8EFEA | #1F3029 | 区切り面、選択肢の地 |
| --ink | #1B2B24 | #E6EFEA | 本文 |
| --muted | #5C6E66 | #9DB2A8 | 補足 |
| --line | #D6E0DA | #2A3B34 | 罫線 |
| --felt | #1E6B52 | #2F8F6E | 主色（卓のラシャ）、トップバー、主要ボタン |
| --on-felt | #FFFFFF | #FFFFFF | 主色の上の文字 |
| --accent | #D9452B | #F06A4F | 強調（中の赤） |
| --gold | #B8860B | #E3B341 | スコア、達成 |
| --ok | #2E8B57 | #4CC38A | 正解 |
| --ng | #C0392B | #FF6B5E | 不正解 |
| --tile-face | #FBF8EF | #F1ECDD | 牌の表面（両テーマでほぼ同じ） |
| --tile-edge | #D8CFB6 | #B9AE8F | 牌の厚み |
| --tile-back | #2F7D5E | #2F7D5E | 牌の裏 |
| --pin-blue / --pin-green / --pin-red | #1F4F9C / #2C7A3F / #C0392B | 同じ | 牌の絵柄 |
| --tile-ink | #1B1B1B | 同じ | 牌の文字（萬の数字、東南西北） |

## 文字
- UI：`"M PLUS Rounded 1c"`（400/700/800）、フォールバック `"Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`
- ロゴ・大きな数字：`"Dela Gothic One"`、フォールバックは UI と同じ
- 牌の漢字：`"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif`

## レイアウト
- 中央1カラム、最大幅 560px、左右の余白は `max(16px, env(safe-area-inset-*))`
- 上：固定トップバー（--felt 地、左にアプリ名、右に補助ボタン）
- 下：固定タブナビ（4〜5個、アイコン＋短いラベル、safe-area-inset-bottom を足す）
- 角丸 12px（カード）／ 999px（チップ）。影は使うとしても1段だけ

## 牌の描画（SVG）
- 立て牌：viewBox `0 0 30 40`。外枠 rect（--tile-edge, rx4）の上に表面 rect（0,0,30,37, --tile-face, rx4）。絵柄は 30×37 の中に描く
- 横向き（鳴いた牌）：viewBox `0 0 40 33`。表面 40×30、絵柄グループは `translate(1.5,30) rotate(-90)`（牌の上端が左を向く）
- 伏せ牌（暗槓の両端など）：表面を --tile-back で塗る
- 萬子：上に漢数字、下に赤い「萬」。筒子：丸。索子：竹の棒（1索は鳥の簡略形）。字牌：漢字（白は青い枠）
- 牌ID：0-8 萬子、9-17 筒子、18-26 索子、27-33 字牌（東南西北白發中）

## 共有データ
- ニックネームは最初に入力し、localStorage と db の自分の行に保存
- ランキングなど全員に見せるもの：`<collection>/{self}`（全員が読める、各自は自分の行だけ書ける、所有者は整理できる）
- 自分だけの記録：`data/users/<id>/...`
- db が使えない画面では localStorage にフォールバックし、その旨を表示

## 追加メモ（mahjong-kit）
- 上の色・文字・レイアウトはすべて `assets/app-template.html` の `<style>` に入っている。新しいアプリはこれをコピーして始めれば、ここを読み直さなくても揃う
- 牌の幅は `--tw`。テンプレートの既定値は「14枚が1行に収まる」幅。河（捨て牌）など小さく並べる場所は `.river .t{width:var(--rw)}` のように別変数で上書きする
- 正解・不正解の背景は `--ok-bg` / `--ng-bg`、強調の背景は `--acc-bg`（テンプレートに定義済み）
- 牌を「選ぶ」UI は `<button>` で包み、`aria-label` に牌名（`MJ.tileName(k)`）を入れる。SVG の `role="img"` はボタンの中では `aria-hidden="true"` にしてよい
- ダークモードは OS 設定に追従し、`<html data-theme="light|dark">` で手動切り替えもできる
