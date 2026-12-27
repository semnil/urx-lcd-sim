# コントリビューションガイド

> For the English version, see [CONTRIBUTING.md](CONTRIBUTING.md).

urx-lcd-sim は単独メンテナーのプロジェクトだが、外部からの協力を歓迎する。特に手持ちの実機との
比較 — 画面はユーザーガイドの図から作っており、図は実機と食い違うことがある。一覧に何が並ぶか・
いくつあるか・大小文字は、図だけでは確定しない。

セキュリティ上の問題は issue ではなく [SECURITY.ja.md](SECURITY.ja.md) の手順で報告すること。

## 協力できること

- **手持ちの実機との画面の比較。** 機種と、本体の SETUP → Version 画面に出る Total Version を書くこと。
- **issue の登録。** バグ報告・機能要望のテンプレートを使うこと。
- **プルリクエスト。** 新しい画面や、ユーザーガイドと異なる振る舞いを入れる変更は、先に issue を
  立てること。コードを書く前に根拠を合意しておくほうが早い。

## セットアップ

使うツールとコマンドは README の「[動かす](README.ja.md#動かす)」にある。

シミュレーター上の本体の状態はブラウザーに残る。工場出荷時の状態から始めるときは、画面の上の
[Initialize All Memories] を使う。スロットのカードはそのまま残るので、空のカードから始めるときは TOOLS の
[Format microSD] を使う。

## 規約

- 識別子とコメントは英語。コメントは振る舞いのみを説明する (経緯は書かない)。
- diff は最小限に、周囲のスタイルに合わせる。フォーマットのみの変更は単独では受け付けない。
- **ランタイムの外部依存はゼロ** — 配信するページに npm パッケージや CDN を持ち込まない。開発依存は可。

## 描く範囲

- **480x272 の画面の内側だけ。** 筐体・物理ノブ・端子・製品色・製品写真から採った色を持ち込まない。
- チャンネル/バスのアイコンは、チャンネルカラーの単色の四角で代える
  ([チャンネル画面のツールバー](docs/ja/screen-inventory.md#チャンネル画面のツールバー))。
  USER DEFINED KNOBS のつまみの絵は描く。
- 作らないコントロールは、実機と同じ位置に押しても何もしないボタンとして描き、決めた時点で
  [known-issues.md](docs/ja/known-issues.md) に書く。
- 実機がノブで回す値は、画面上のコントロールで届くようにする。`src/app/knob-reach.test.ts` がこれを固定している。

## 一次資料としてのユーザーガイド

- `reference/` に抽出したキャプチャはヤマハの著作物で、`.gitignore` 済み。コミット・ビルドに入れず、
  issue やプルリクエストにも添付しない — 図は出典で示す。再生成の手順は README の「画面の見た目の根拠」にある。
- 図から値を採る方法は [design-tokens.md](docs/ja/design-tokens.md#採取方法) に従い、ガイドの紙面に
  写っている範囲からだけ採る。
- 形・寸法・色は図から測ってよい。画面に何が並ぶか・いくつあるか・大小文字は、画面ごとに実機で確かめる。

## 実機との接続

画面は意味のドットパスだけで値を読み書きする。`BindingTable` は空で出荷し、接続した実機で検証して
いないアドレスを足さない ([パラメーターのアドレス指定](docs/ja/architecture.md#パラメーターのアドレス指定))。
`src/device/bridge-transport.test.ts` がこれを固定している。

## ドキュメント

- `docs/en/` と `docs/ja/`、`README.md` と `README.ja.md` はそれぞれ対を保つ。片方を直したら、同じ変更で
  他方の同じ節を直す。
- 図は Mermaid 記法で書く。触った図は描画して確かめてから出す。

## コミットとプルリクエスト

- コミットの件名は英語の命令形の文で、意味単位で分割する。
- プルリクエストのタイトルには種別の接頭辞 — `bug:`・`feature:`・`perf:`・`docs:`・`chore:` — を付け、
  タイトルと本文は英語で書く。
- 画面に出る変更には、同じ機種・表示倍率・切り出し範囲で撮った変更前後の画像を添える。
- GitHub Pages のワークフローは、`main` へのすべてのプルリクエストで `pnpm test` と `pnpm build` を実行する。
  CI のワークフローは同じプルリクエストで `pnpm typecheck` と `pnpm test:coverage` を実行し、
  カバレッジレポートを Codecov へ送り、別のジョブで `pnpm test:e2e` を、もう 1 つのジョブで Windows 上の `pnpm test` を実行する。
  プルリクエストでは送信に失敗するとそのジョブが失敗し、`main` は Codecov の `codecov/project` (送信が届くと Codecov が報告する) を要求する。
- 更新が semver の patch または minor で、コミットが先端の 1 つだけ (`dependabot[bot]` が書き、
  GitHub (web-flow) がコミットし、署名が検証済み) である
  Dependabot のプルリクエストは、上のチェックが通ると自動でマージされる。
  `.github/workflows/dependabot-auto-merge.yml` が自動マージを予約し、`main` が同じく要求する `auto-merge` を報告する。
  それ以外の更新やコミットの並びは人がマージする。
  この判定は `.github/tests/dependabot-auto-merge-test.sh` が固定し、Dependabot auto-merge test のワークフローが、
  ワークフローかテストを変えるプルリクエストで走らせる。
- `pnpm test:e2e` はビルドしたページを Chromium で実際のクリックとキーで操作し、ユニットテストのクリックが
  通らないところ — 押した位置にどの要素があるか、押したときにフォーカスがどこへ移るか — を通す。
  メニュー・ダイアログ・シートを足す変更は、それを開いてクリックで答える E2E テストを `e2e/` に足す。
  画面を足したら `e2e/tour.ts` にそこへの道を足す。足すまで `pnpm test` が失敗する。
  `e2e/clip.spec.ts` は WebKit でも走り、Chromium にある CSS が WebKit に無いために描き方が変わるところを確かめる。
  `e2e/press-reach.spec.ts` も WebKit で走り、コントロールがポインターを取った後に WebKit がクリックをどこへ送るかを確かめる。
  `e2e/card-list.spec.ts` も WebKit で走り、カードのファイルの一覧に収まらない名前の切り方を確かめる。
  `e2e/chip-name.spec.ts` も WebKit で走り、チャンネルの画面の上の箱が長いチャンネル名をどう描くかを確かめる。
  `e2e/policy.spec.ts` も WebKit で走り、ビルドしたページの Content-Security-Policy と、ほかのページの枠の中では何も描かないことを確かめる。
  `e2e/square-controls.spec.ts` も WebKit で走り、スクリーンリーダーが届くコントロールの角が四角いことを確かめる。WebKit は角の丸いコントロールの輪郭を VoiceOver へ渡すため。
  `e2e/embed.spec.ts` は専用の `embed` プロジェクトとして別の開発サーバーで走り、別のページに埋め込んだ画面 (`src/embed.ts`) を確かめる。

コントリビュートすることで、その成果物が [MIT ライセンス](LICENSE)の下で提供されることに同意したものとする。
