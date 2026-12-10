# マイライフホーム ＋ ツール一覧

トップの `index.html` は「マイライフホーム」です。下のタブは ホーム／SNS（マイッター）／日記／家計簿／ツール の5つで、右上の「…」が設定です。今までのツールは「ツール」タブと、ホームの「おでかけ」から開きます。一度開いたツールは裏で開いたままなので、切り替えても入力中の状態が残ります。`#/kiroku-calendar` のような以前のURLもそのまま使えます。

ホーム画面のアイコン、全データのバックアップ・復元は「ツール」タブの下にあります。

## マイライフホーム（`life/`）

元は Muse の Space（サーバー＋SQLite）で動いていたアプリで、データ層（`life/src/api.ts`）をブラウザの IndexedDB（データベース名 `mairaihuhomu`）に置き換えて、サーバーなしで動くようにしました。画面のコード（`life/src/*.tsx`）はほぼ元のままです。

家計簿はお小遣い帳（`okozukai/`）と同じデータ（localStorage の `okozukai.v1`）を直接読み書きします。財布の残高と今月の入出金が家計簿に出て、支出を記録するときに「支払った財布」を選ぶと、お小遣い帳の出金として保存されます。財布を選ばない支出は今まで通り家計簿だけの記録です。振替やグラフはお小遣い帳の画面で行います。

きろくカレンダー（`kiroku-calendar/`）のデータ（IndexedDB の `kirokuCalendarDB`）も直接読み書きします。日記の「お薬・メモ」タブで、その日の服薬チェック・薬の残量・メモ・追加メモ・写真・シフトを見られ、服薬とメモはそこで記録できます。薬が登録されていれば、ホームにも「今日のお薬」が出ます。写真の追加やシフト・給与、薬の登録はきろくカレンダーの画面で行います。

公開に使うのはビルド済みの `life/dist/` なので、GitHub Pages 側でのビルドは不要です。画面を直したときだけ、次のコマンドで作り直してコミットします。

```bash
cd life && bun install && bun run build
```

| フォルダ | ツール | 元のリポジトリ |
| --- | --- | --- |
| `kiroku-calendar/` | きろくカレンダー | kiroku-calendar |
| `okozukai/` | お小遣い帳 | okozukai |
| `meibo/` | 名簿 | Meibo |
| `sitememo/` | サイトメモ | sitememo |
| `teiki-oshirase/` | 配布タイマー | TeikiOshirase |
| `otoku-checker/` | おとくチェック | otoku-checker |
| `files/` | ファイル変換（下の3つをタブで切り替える） | — |
| `pdf-merge/` | PDF結合 | pdf-merge |
| `upscale-site/` | 画像サイズ拡大ツール | upscale-site |
| `png/` | PNG ZIP Renamer | png |

各ツールの詳しい説明は、それぞれのフォルダの `README.md` にあります。

## 保存データについて

データはどのツールもブラウザ内（localStorage / IndexedDB）にだけ保存されます。保存先はドメイン（`taipak5000.github.io`）単位で決まるため、元の `taipak5000.github.io/<リポジトリ名>/` で使っていたデータは、同じブラウザで新しいURLを開けばそのまま読み込まれます。保存キーはツールごとに別の名前なので、1つのリポジトリにまとめても互いに上書きしません。

iPhone・iPadの「ホーム画面に追加」したアイコンは、Safariとは別の保存領域を持ちます。新しいアイコンに切り替えるときは、各ツールの書き出し・同期コード機能でデータを移してください。

## 共通の部品（`shared/`）

- `theme.css`: 配色をiOS風にそろえる上書き用スタイル。各ツールのスタイルの後ろで読み込む
- `backup.js`: 全ツールのデータ（localStorage と IndexedDB、写真などのBlobを含む）を1つのJSONに書き出し・復元する。ハブの「バックアップ」から使う
- `hub-bridge.js`: 自前の下部タブバーがあるツール（名簿・お小遣い帳）用。ハブの中で開いたとき、タブバーに「ツール」ボタンを足し、ハブ側の下部バーを隠してメニューが2段にならないようにする

## ツールを追加するとき

1. フォルダを1つ作り、その中に `index.html` を置く
2. トップの `index.html` にある `TOOLS` に1行追加する
3. 配色をそろえるなら `../shared/theme.css` を読み込む。画面下にタブバーを持つツールなら `../shared/hub-bridge.js` も読み込む
4. Service Workerを使う場合は `CACHE_NAME` を他のツールと重ならない名前にし、方式は stale-while-revalidate にする

## テスト

```bash
cd otoku-checker && npm test
```
