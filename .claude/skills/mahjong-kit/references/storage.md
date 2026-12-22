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

## 共通プロフィール（profile.js の `MJP`）
麻雀あそび場は1つのページ（同じ保存先）に全ゲームが入っているので、ニックネームとメダルは `MJP` で全ゲーム共通にしている。新しいゲームも各自でニックネームを持たずにこれを使う。
- 保存先：localStorage `mj-profile-v1` と クラウド `data/users/{uid}/profile`。ゲームの initCloud で db と uid が取れたら `MJP.attachCloud(db, uid)` を呼ぶ
- ニックネーム：起動時に `S.nick = MJP.adoptNick(以前このゲームに保存していた名前)`（共通の名前が無いときだけ引き継ぐ）。変更は `MJP.setNick(v)`。`MJP.onChange(fn)` で、ほかのゲームやクラウドで変わった名前を受け取り、ランキングの名前も書き直す
- メダル：遊び終わりに `MJP.earn(枚数, '理由')`（画面上に「+N メダル」が出る）。目安は1回遊ぶと3枚＋正解1問につき1枚、自己ベストで＋5枚。使うのは役ガチャだけ（`MJP.spend` / 毎日1回無料 `MJP.useDaily`）
- メダルは「もらった合計」と「使った合計」を別々に持ち、端末とクラウドは大きいほうを取ってまとめる（どちらも増えるだけなので食い違わない）
