---
name: lw-render
effort: high
description: Renders a raw source (`10_raw/<file>.md`) into the llm-wiki (`30_wiki/` 汎用 or `40_project/<案件>/` 案件固有). Triggers when the user adds a new raw source and needs it propagated as 5-10 wiki pages across entity / concept / synthesis categories.
argument-hint: "<raw-file-path>"
allowed-tools: [Read, Write, Edit, Glob, Grep, "Bash(find:*)", "Bash(grep:*)", "Bash(wc:*)"]
disable-model-invocation: true
---

# lw-render

raw（`10_raw/<file>.md`）を llm-wiki（`30_wiki/` 汎用 / `40_project/<案件>/` 案件固有）に render する skill。
wiki 全体の lint（`/lw-lint` 系）は対象外。

入力: `$ARGUMENTS` で `10_raw/<file>.md` のパスを 1 つ受け取る。
パス未指定なら次の文言で停止: `raw ファイルのパスを指定してください。例: /lw-render 10_raw/20260516_xxx.md`

## Process 概観

```text
事前 → 1. raw 完読 → 2. wiki / project index 読込
     → [3. 議論ステップ ← ユーザー approval gate（4 判断項目: 出力先 / type / title / 関連 entity 置き場）]
     → 4. 議論で決まった type で page 作成 → 5. entity / concept / synthesis 生成 or update → 6. 矛盾保持
     → 7. backlink 走査 → 8. 影響範囲報告 → 9. 記録更新（index + case root の「関連 raw」セクション）
```

書く（4-6）／検査する（7-8）／記録する（9）の 3 フェーズ。
3 は書く前の最後の関門、7-8 は事後検査。

## 事前条件

Bash は 1 回の呼び出しに 1 コマンドで打ち、`;` や `|` でつながない。
形は `find 30_wiki/ 40_project/ -iname '<title>*'` / `grep -rn '<名前>' 30_wiki/ 40_project/` / `wc -c <raw>`（byte 数）/ `wc -l <raw>`（行数）。

停止条件（満たせなければ render を始めない）:

1. `$ARGUMENTS` で渡された raw path が存在するか Read で確認。なければ即停止してユーザーに再指定を依頼。
2. raw の本文長を確認。1500 byte 未満なら render 拒否してユーザーに raw 加筆を促す（無理に書き始めない）。
3. wiki / project 側の同名 / 類似タイトルの page を `find` で検索（`30_wiki/` と `40_project/<案件>/` 両方）。既存なら「上書き / 別タイトル / update」のどれにするかユーザーに確認。確認なしに上書きしない。
   case-insensitive 衝突（macOS / Windows ファイルシステム）にも注意。例: `React.md` vs 既存 `ReAct.md` のように大文字小文字違いで衝突する場合は、別 page 扱いだが同一ファイルとして上書きされる。対処パターン: A) ファイル名識別子明示（例: `react-library.md`、title は元のまま）/ B) 既存ファイルを別名にリネーム / C) 別名 + 新規 title。ユーザーに確認して決める。
4. 案件固有出力の場合、`40_project/<案件>/` サブディレクトリが未存在ならユーザーに「mkdir or 既存案件選択」を確認。

提案条件（ユーザー確認の上で続行）:

1. 200 行を超える raw は 2 ページ分割を提案してユーザー確認を取る。

## Process（9 ステップ）

### 1. raw を完読

raw ファイル全体を Read する。
要点・導入される entity / concept 候補・既存 wiki / project との矛盾候補を内部状態として持つ。

### 2. wiki / project index を読む

`index.md`（ルート）と、raw の内容が属する type カテゴリ（concept / entity / source / synthesis / project）の関連 page を Read する。
`30_wiki/`（汎用）と `40_project/<案件>/`（案件固有）の両方を対象にする。
重複チェック対象と矛盾チェック対象のリストを作る。

### 3. 議論ステップ（ユーザー提示）

書き始める前にユーザーに次の固定フォーマットで提示し、**4 判断項目（出力先 / type / title / 関連 entity 置き場）** を確定する。
判定の前に、まだ読んでいなければ `.claude/rules/wiki.md` と `.claude/rules/project.md` を Read する。
各項目の判定根拠は `.claude/rules/wiki.md` の「type 一覧」セクション / `.claude/rules/project.md` の「case root と派生 page」セクション /「ファイル名」セクション /「関連 entity の置き場判断」セクションが持つ。

定型句には 4 判断項目に加え提示項目（ユーザー確認材料）も含む。
raw 外の関連概念（raw に未記載の上位概念や横断知識を entity 化したい場合、例: raw が `LocalBusiness JSON-LD` しか書いていなくても上位の `Schema.org` を提示できる）も提示してよい。
採否はユーザーが決め、採用した概念の調べ方と書き方は Process 5 に従う。
不採用なら本 render の範囲外で、次回また提案してよい。

`<...>` のプレースホルダは実際の値で埋めて出すこと。サンプルのまま提示しない。

```text
**Using /lw-render skill on `10_raw/<file>.md`.**

要点（3-5 bullets）:
- ...

提案：
- 出力先: `30_wiki/`（汎用）/ `40_project/<案件>/`（案件固有）
- type: <project | entity | concept | source | synthesis>
- title: `<title>.md`
  - source page の title は raw の生表現（「生ログ」「メモ」「対談ログ」等）を使わず、役割名・行為名で命名する（例: 「Gemini対談の生ログ」→「方針ブレスト」）
- 関連 entity 置き場（新規作成する entity のみ列挙、なければ「該当なし」）:
  - [[<name>]] → `30_wiki/`（横断で使い回せる）
  - [[<name>]] → `40_project/<案件>/`（案件文脈のみ）

導入される entity / concept（新規作成、なければ「該当なし」）:
- [[<name>]]: <一行説明>

既存 entity / synthesis への update（per-page、なければ「該当なし」）:
- [[<page>]]: <update 内容>

raw 外の関連概念で entity 化候補（採否をユーザー判断、なければ「該当なし」）:
- [[<concept>]]: <一行説明>（raw には未記載、横断知識として有用）

同時生成する synthesis（あれば、なければ「なし」）:
分解パターン（下記「生成パターン」で判定、3 ファイル分解しないなら「なし」）:
- [[<title>]] — <llm-wiki 内応用の方向性>

case root を書く順序（案件 render のみ、下記「生成パターン」で判定）: 方針 raw → case root → 派生 page / 派生 page → 最後に case root

既存 wiki / project との矛盾候補:
- [[<page>]] と <topic> で食い違う / なし

波及範囲見込み: 約 N ページ（5-10 が目安、10 超なら synthesis を別 render 化を検討）

強調すべき点 / 削るべき点を教えてください（`just render` で議論を skip）。
```

逃げ道: ユーザーが `just render` と返したら議論を skip して書き始める。
それ以外の返答は内容に反映してから書き始める。

### 4. 議論で決まった type で page を書く

議論ステップで確定した出力先と type で新規作成する（type は 5 種いずれもありうる、default は持たない）。

- 出力先: `30_wiki/<title>.md`（汎用）または `40_project/<案件>/<title>.md`（案件固有）
- `30_wiki/` に書く時は、まだ読んでいなければ先に `.claude/rules/wiki-style.md` を Read する（新規作成では書く先のファイルが無く、`paths` の rule が読み込まれないため）
- frontmatter: 5 fields（`type` / `tags` / `sources` / `created` / `updated`、`.claude/rules/wiki.md` の「frontmatter」セクション準拠）

```yaml
---
type: <議論で決定>
tags: [<tag1>, <tag2>, ...]
sources:
  - 10_raw/<file>.md
# contradictions: ["[[<conflicting-page-title>]]"]  # Process 6 で必要なら追加
created: YYYY-MM-DD
updated: YYYY-MM-DD
---
```

raw 引用は frontmatter `sources:` の path 列挙だけで出典追跡を完結させる。
本文中に `(raw L<行番号>)` や `(raw「<セクション>」セクション)` のような行・セクション参照は書かない（raw は基本永続だが行数 / セクション名は変動しうる、wiki 自立性のため）。
脚注形式（`[^1]`）も使わない。
raw を言い換えるだけの page を作らない。type が source / synthesis いずれであっても、自分の言葉で要約・再構成する（原文写経は source page でも禁止、出典ノートとしての価値しか生まない）。

### 5. 関連 entity / concept / synthesis を生成 or update

Process 4 で書いた page から張られる `[[link]]` の先を順に処理する。
既存 page があるものは Edit で in-place merge、なければ Write で新規作成（type は Process 3 で決めたもの、5 fields frontmatter）。

新規 entity / concept の出力先は **Process 3 議論結果を再判断せず適用**する（per-entity で `30_wiki/` か `40_project/<案件>/` を決定済み）。

生成パターンと case root を書く順序は下記「生成パターン」で決める。Process 3 の議論時に確定させ、ここでは再判断しない。

ルール:

- 時系列追記（`## YYYY-MM-DD 追記` セクションを増やす）はしない
- 既存セクションの該当箇所に追記、新概念は新規セクションを追加
- 蔵書・外部ソースを引用する時は、目次や記憶で書かず、一次ソース（`20_library/books/` の PDF 本文等）の該当箇所を Read してから書く
- source page を書いただけで終えない。source page は出典追跡の器で、既存 page への知識の反映がこのステップの主眼

entity の「<ワークスペース名> での参照」セクションの粒度（例: `my-wiki` ワークスペースなら「my-wiki での参照」）:

- 不変な事実のみ書く（例: `[[acme-corp]] で利用`）
- 流動情報を書かない（例: `[[acme-corp]] でテストケース 11 件 + 11 件で利用`）
- 流動 = テストケース数 / version / phase 番号 / 時系列ステータス、案件側変更で wiki 追従が要求される情報
- 判定: 「半年後に同じ記述で正しいか?」を問う、否なら案件側にだけ書く

raw 外の概念を entity 化する場合:

- Process 3 議論ステップでユーザー採否判断済みの場合のみ書く
- 採用判断後、公式ドキュメント等で内容調査必須、推測のみで本文を書かない
- ユーザー確認なしに勝手に entity 追加しない（hallucination）
- 調査の優先順位は raw / ユーザー直接情報 → 公式ドキュメント / 一次情報 → WebSearch。矛盾したら上位を採る
- WebSearch を引いたら entity の frontmatter `sources:` に URL を含める（古い情報と分かった時に削除しやすい）

### 6. 矛盾保持

既存 page と矛盾する記述を見つけても render 中に解決しない。
両方の page の frontmatter `contradictions:` フィールドに相手のタイトルを追記し、本文は両方残す。
解決は別 skill（`/lw-lint`）またはユーザー判断に委ねる。

```yaml
contradictions:
  - "[[<conflicting-page-title>]]"
```

---

ここから先（7-8）は書き終えた後の検査ステップ。render 対象 page の整合性を wiki / project 全体に対して走査する。

### 7. バックリンク走査

新出 entity / concept 名で `30_wiki/` と `40_project/` 両方を `grep` する。

`grep` の結果でリンクなしの参照箇所が見つかったらユーザーに提示し、`[[link]]` 化するかを per-file で確認する。
勝手に書き換えない。

### 8. 影響範囲報告

render で作成または編集した page を引用している他 page を `30_wiki/` と `40_project/` 両方から `grep` で取得して出力する。
作成・編集した page の数（「数値閾値」の波及範囲）が範囲外なら、ここで併せてユーザーに報告する。

形式:

```text
影響範囲:
- [[<other-page-title>]] — <該当行の前後 1 行>
```

### 9. 記録更新

render 完了後、同じセッションで次の 2 つを更新する。ユーザーの指示を待たず、ユーザーに委ねない。

1. index.md への追記（`.claude/rules/index-board.md` の記入規約に従う。確認のタイミングは CLAUDE.md「ターン終了前セルフチェック」セクション）
2. case root（`40_project/<案件>/<案件>.md`）の「関連 raw」セクション行を「（未 render）→（render 済み、[[<page-title>]]）」に更新

render 開始時に raw を `[[link]]` 候補として書いた場合は、完了後にラベルを切り替える運用。

## 生成パターン

生成パターンは raw の性質で決める:

- raw 単体素材で完結 → source + entity / concept のみ
- raw が llm-wiki 内 decision に逆流させる価値ある横断分析を含む → source + entity + synthesis を同時生成（議論ステップでユーザーと合意済みの場合のみ）
- 大型 raw（切り口が混在し、使い回しやすさのため分けたい） → 3 ファイルに分解する。A entity（汎用 `30_wiki/`、横断知識）/ B synthesis（`40_project/<案件>/`、戦略・ビジョン。A を根拠として参照）/ C source（`40_project/<案件>/`、A / B に分離した以外を圧縮保持）
- 波及が数値閾値の上限を超える見込み → synthesis を別 render に分割するかユーザーに確認

synthesis や分解後の page の出力先も Process 3 議論時に確定しておき、ここでは再判断しない。

案件 render で case root（`40_project/<案件>/<案件>.md`、type=project）を書く順序は既存 raw の構造で決める:

- 明示的な方針 raw がある → 方針 raw → case root → 派生 page
- 明示的方針なし、対談ログや断片的な raw のみ → 派生 page を順次 render → 最後に case root を書く（俯瞰）

## 数値閾値

| 項目             | 値          | 動作                                              |
| ---------------- | ----------- | ------------------------------------------------- |
| 本文長下限       | 1500 byte   | これ未満は render 拒否、ユーザーに raw 加筆を促す |
| ページ分割       | 200 行超    | 2 ページ分割を提案、ユーザー確認                  |
| 波及範囲の期待値 | 5-10 ページ | 範囲外ならユーザーに報告                          |

波及範囲は「新規作成 / 編集される wiki / project page の合計数」を指す（既存 page への backlink 化は含めない）。
