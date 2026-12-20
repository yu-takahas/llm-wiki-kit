---
name: lw-code-review
description: |
  Wraps the built-in /code-review skill, saves findings to
  /tmp/lw-review/<issue-name>/ as Markdown for fix-review consumption.
  Requests 4-level severity labels so fix-review can route without conversion.
  Default effort: medium. Override with --effort low|medium|high|xhigh|max.
disable-model-invocation: true
allowed-tools:
  - Read
  - Write
  - Bash(date:*)
  - Bash(mkdir:*)
  - Skill(code-review *)
argument-hint: "[--effort low|medium|high|xhigh|max] [対象・観点]"
---

# lw-code-review

組み込み `/code-review` のラッパー。
結果を `/tmp/lw-review/` に保存し、fix-review に接続する。
設計判断の why は `$KIT/docs/lw-kit/40_スキル設計/lw-kit-スキル設計-lw-code-review.md`、本ファイルは how + 具体値の正本。
書くのは `/tmp/lw-review/` 配下の結果ファイル 1 つだけ。

## Input

- `$ARGUMENTS`: `[--effort low|medium|high|xhigh|max] [対象・観点テキスト]`
  - `--effort` 省略時は `medium`。`low` を既定にしない（テストファイルを見ないため。「組み込みの挙動」参照）
  - 残りの文字列はそのまま `/code-review` に渡す。レビュー対象と追加観点を区別せず、1 つの自然言語テキストとして書ける
  - 対象を書かなければ組み込みの既定の対象になる

## 組み込みの挙動

実測で確認した性質。組み込み側の実装が変われば崩れるので、起動や戻り値の形が想定と違ったらここを疑う。

- Skill ツールから起動できる。fork 実行（別コンテキスト）だが、**最終応答テキストが lead の context に返る**
- 引数は `Review target:` として丸ごと渡る。自然言語で書けるので、別リポジトリの特定 commit も対象にできる
- fork 先の cwd は lead の cwd を引き継ぐ
- `ReportFindings` は fork された agent に渡らないので、指摘は inline のテキストで返る
- `low` はテストファイル（`test/` / `spec/` / `__tests__/` / `*.test.*` / `fixtures/` / `testdata/`）を見ない
- 対象に diff が無ければ「レビュー対象なし」と 1 行で返って終わる

## Steps

### 1. 引数パース

`$ARGUMENTS` から `--effort` の値を抽出する。残りは対象・観点テキストとして保持する（空でもよい）。

次を検出したら、案内して終了する。

- `--effort ultra`、または先頭の語が `ultra` →「`/code-review ultra` を直接実行してください」
- `--effort` の値が上の 5 つ以外 → 受け付ける値を示す
- `--fix` →「`--fix` は受け付けません。`/lw-fix-review` を実行してください」（fix-review の採否判定と知見の蓄積を素通りするため）
- `--comment` →「`/code-review --comment` を直接実行してください」

### 2. `/code-review` の起動

Skill ツールで `/code-review` を起動する。
引数は「effort level」「対象・観点テキスト（あれば）」「重要度の定型文」をこの順に連結する。
起動に失敗したら、Write せずに失敗内容を返して停止する。

定型文は次のとおりで、変えずに渡す。

```text
冒頭に、実際にレビューした対象範囲（ブランチ / commit / base）を 1 行で書いてください。

各指摘には重要度を「必須 / 推奨 / 任意 / 確認（事実）」の 4 段のいずれかで必ず付けてください。
判定基準は次のとおりです。

- 必須: 明確なバグ。放置すると誤動作する
- 推奨: 実害の可能性が高いが条件付き
- 任意: 改善の余地
- 確認（事実）: fresh context のあなたには判断材料がなく、著者にしか判断できない事実確認事項

出力は指摘ごとに `### [重要度] タイトル` の見出しで始め、その下に
「位置」「指摘」「失敗シナリオ」「提案」を書いてください。
```

重要度を要求するのは、`/lw-fix-review` のルーティングが重要度ラベルを入力にするため。
「確認（事実）」は fix-review のラベル名に合わせている。
出力フォーマットまで指定するのは、保存時の変換をなくすため。
対象範囲を冒頭に書かせるのは、組み込みが実際に取った差分の範囲を、fork の外から知る手段がないため。

### 3. 保存

`<issue-name>` は llm-wiki ルートの `1_issues.md` の WIP から取る。
llm-wiki ルートは、cwd に `40_project/` があればそこ、なければ add-dir のうち `40_project/` を持つパス（レビュー対象のリポジトリが別でも、こちらを読む）。
WIP に複数あれば、worktree 名と一致するもの、対象・観点テキストに名前が含まれるものの順で絞り、決まらなければユーザーに聞く。
`1_issues.md` が無い、または WIP が空なら `_no-issue` を使う。

保存先: `/tmp/lw-review/<issue-name>/YYYYMMDD-HHMM-code-review.md`。
`Bash(mkdir -p /tmp/lw-review/<issue-name>)` と `Bash(date '+%Y%m%d-%H%M')` を 1 回に 1 コマンドずつ打って用意する。

指摘本体はステップ 2 で形式を指定済みなので、そのまま転記する。
書き換えるのはヘッダと、重要度順（必須 → 推奨 → 任意 → 確認（事実））への並べ替えだけ。
重要度を推測で付け直さない。ラベルが欠けた指摘があれば件数行を `指摘: N 件（重要度ラベルなし）` とし、返ってきた順を保つ。
指摘の外に返った総評は、`###` 見出しを付けずにヘッダの下へ段落として置く（指摘として数えられないように）。
冒頭の対象範囲の 1 行は「範囲」行に移し、総評には含めない。

```markdown
# コードレビュー: <対象・観点テキストの要約 / なければ「範囲」行の値 / 範囲も不明なら「既定」>

- 指定: <対象・観点テキストを verbatim で / なし（既定）>
- 範囲: <組み込みが冒頭に書いた範囲 / 不明（組み込みが報告せず）>
- effort: <effort level>
- 指摘: N 件（必須 A / 推奨 B / 任意 C / 確認（事実） D）

<総評>

---

### [重要度] タイトル

- 位置: `file`:line
- 指摘: 何が問題か
- 失敗シナリオ: どんな入力・状態で何が起きるか
- 提案: どうすべきか
```

「指定」と「範囲」を分けるのは、要求と実際にレビューされた範囲がずれた実行を後から検出するため。
指摘が 0 件（diff が無く「レビュー対象なし」が返った時を含む）でも、件数行を `指摘: 0 件`、本文を「指摘なし。」にして Write する。

### 4. サマリ報告

出力ファイルのパス / effort level / 重要度別の件数を返したうえで、指摘の表示を畳む。
必須は全文、推奨は 1 行ずつ、任意と確認（事実）は件数だけにする。
重要度が 4 段で返らなかった時は、そのことを明示する。
