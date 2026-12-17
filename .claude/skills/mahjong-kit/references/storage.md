# 保存とランキング

麻雀アプリ群はどれも同じ形で保存している。新しいアプリもこれに合わせると、あとで1つにまとめるときに記録を引き継げる。

## 3層
1. **localStorage**（必ず使う）：キーは `mj<アプリ略称>-v1`（例 `mjsc-v1` 点数計算、`mjdef-v1` 守備クイズ）。`{ nick, best, history(最新100件), ...アプリ固有 }`
2. **ランキング（全員が読める）**：`scores/{uid}` に `{ nick, best, updatedAt }`。各自は自分の行だけ書く
3. **自分だけの記録**：`data/users/{uid}/progress` に `{ nick, sessions }`

## 書き方の要点
- `window.claude.use('db')` と `claude.use('user')` は Artifact の中でしか使えない。`window.claude` が無ければ `rankState = 'off'` にして、画面に「この画面ではランキングを使えません。記録はこの端末にだけ保存されます。」と出す（ローカル保存はそのまま動かす）
- 書き込みは `cloudWrite(fn)` で直列化する（`Data.queue = Data.queue.then(fn).catch(() => {})`）。連打で順序が入れ替わらないように
- 読み込みは `onSnapshot` で購読し、10秒たっても来なければ `rankState = 'slow'` にして「読み込みに時間がかかっています」と出す
- 起動時は localStorage → クラウドの順に読み、`best` は良いほうを残す（`better(a, b)`：スコアが高い、同点なら時間が短い）。`history` は `at`（時刻）で重複を除いてマージ
- ニックネームは最初の起動で聞き、localStorage と `scores/{uid}` の両方に入れる

## Artifact として公開するとき
db を使うページは、公開前に Artifact サーバーの `describe_capabilities` を呼んで、db の宣言（コレクションと権限）をページに付ける。テンプレートの `initCloud()` はその宣言がある前提で書かれている。

実例：`mahjong-suite/score-challenge.html` の `initCloud` / `pushScores` / `pushProgress`、`mahjong-defense/src/app.js` の同名関数。
