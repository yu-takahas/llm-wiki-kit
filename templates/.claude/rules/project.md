---
paths:
  - "40_project/**/*.md"
---

# project

`40_project/<案件>/` 配下の案件固有 wiki page の規約。
schema は `wiki.md` と共通、本ファイルは案件固有の命名と置き場判断に絞る。

## case root と派生 page

案件固有 wiki は 1 つの case root（案件全体の俯瞰）と、複数の派生 page（個別トピックの深掘り）で構成する。

- case root: type=project。1 案件に 1 つ置き、ロードマップ・現状・方針を集約する
- 派生 page: case root から派生する個別 page（個別 phase のアーキ設計、DNS 切替 synthesis 等）
- 案件固有 entity: 案件の文脈にしか出ない固有名詞の page（置き場の判断は「関連 entity の置き場判断」セクション）

どの page の名前も「ファイル名」セクションに従う。

## ファイル名

段を増やしても名前がぶつからず、名前だけで page が分かるように、ファイル名はディレクトリから独立させる。

どの page も、ファイル名だけを見ても何の page か分かり、ワークスペース全体で一意な名前にする（`[[link]]` はファイル名だけで解決する）。
日付プレフィックスと文字種の規約は `wiki.md`「ファイル名」セクションが持つ。

page ごとの形:

- case root: `<案件名>.md`（例：`40_project/acme-corp/acme-corp.md`。`[[acme-corp]]` と短く書ける）
- 派生 page: `<案件名>-<段名>-…-<派生 title>.md`（例：`acme-corp-要件定義-画面一覧.md`）。段の外に置く page は段名を持たない（例：`acme-corp-DNS切替依頼設計.md`）
- 段の入口 page: その段に置く page の名前から `-<派生 title>` を除いたもの（例：`10_要件定義/` の入口 page は `acme-corp-要件定義.md`）。名前に入れない段は入口 page を持たず、親の段の入口 page が説明する
- 案件固有 entity: prefix を付けず、固有名詞のままの名前にする（`OldCMS.md` / `example.com.md` 等）

`<案件名>` は `40_project/` 直下のディレクトリ名で、パス中の `<案件>` と同じもの。
prefix を `<案件名>-` で揃えるのは、案件をまたいで名前がぶつかるのを防ぐため（`Phase 1` のような汎用語は、別の案件でも同じ名前になりうる）。

段名を名前に入れるかは、次の順で決める。

- 段名を外すと何の page か分からなくなるか、ほかの page と名前がぶつかるなら入れる（工程名やまとまりの名前など、中身を表す段）。迷ったら入れる
- 入れる段名は、上の段から順にすべて並べる。番号付きの段は番号を落とす（`10_要件定義/` → `要件定義`）
- page が段の間を移る段（状態。`drafts/` → `articles/` など）の段名は入れない（入れると、移すたびに rename が要る）

`.doc-review.md` と、wiki page を持たないディレクトリ（`assets/` / `codes/` 等）の中身は wiki page ではないので、ファイル名と frontmatter の規則の対象外とする。

## サブディレクトリ運用

- 案件ごとに `40_project/<案件>/` を 1 つ作る

### ディレクトリの切り方

page が増えて案件の直下では所在が追えなくなったら、ディレクトリ（段）を切ってよい。
段の深さに上限は設けない。

切り方には、たとえば次のものがある（括弧の末尾は、段名をファイル名に入れるか。判断の仕方は「ファイル名」セクション）。

- まとまり別（`40_project/study/fp3/`、入れる）
- 工程別（`10_要件定義/` / `20_基本設計/`、番号は 10 刻み、入れる）
- 状態別（`40_project/blog/drafts/` → `40_project/blog/articles/`、入れない）

### 段の入口 page

段には、その段が何をまとめたものかを書く入口 page を置いてよい（名前は「ファイル名」セクション）。
type は中身で決める（`wiki.md`「type 一覧」セクション）。

### 非 wiki リソース（assets / codes 等）

PDF / 画像 / 実装コード等の非 wiki page リソースは、案件の直下にも段の中にも `<purpose>/` ディレクトリとして置ける。

- `assets/` — PDF / 画像 / その他資料（例: `40_project/my-project/assets/`）
- `codes/` — 実装コード（例: `40_project/my-project/codes/`）

`assets/` の下は、ファイル名からカテゴリが判別しにくい時にカテゴリ別のディレクトリを切ってよい（例: `assets/契約書類/` + `assets/申請資料/`）。
深さに上限は設けない。

wiki page を持たないディレクトリ（HTML やスクリプトだけを置くもの等）は段に数えない。

## 案件固有での type の典型例

判定の境界は `wiki.md`「type 一覧」セクションを参照。
ここでは案件文脈で各 type がどう現れるかの典型例だけを示す。

- project：案件本体ページ（case root）
- entity：案件固有の固有名詞（客先会社 / 案件固有ドメイン / 案件固有組織・人物）
- concept：案件特有の概念（多くは汎用化して `30_wiki/` に置くので、案件固有に残るものは少ない）
- source：案件 raw を要約した page
- synthesis：案件内の複数 source / entity を統合した page（例：DNS 切替 vs apex リダイレクト比較）

## 関連 entity の置き場判断

`40_project/<案件>/` から張る `[[link]]` 先の置き場は、entity ごとに判断する。

- 他案件 / llm-wiki 横断で使い回せそう → 汎用（`30_wiki/`）
- 案件文脈にしか出ない → 案件固有（`40_project/<案件>/`）

判断順:

1. まず「他案件で使う見込みがあるか?」を entity ごとに問う
   - 汎用プロダクト / SaaS / ライブラリ（`Resend` / `Vercel` / `zod` 等）→ 他案件でも使う見込みあり → 汎用
   - 案件固有の旧 CMS / 旧ドメイン / 客先固有プロダクト（`OldCMS` / `example.com` 等）→ 他案件で使わない → 案件固有
2. 判断がつかなければ汎用（`30_wiki/`）に置く（最初から汎用に置けば、他案件の page から参照する時に移し替えが要らない）。

この置き場判断は entity に限らず、concept など派生 page 全般に当てはめる。
ワークスペース自身の設計概念（`issue` / `render` 等）は、ワークスペース自身を扱う案件（`40_project/<ワークスペース名>/`）に置く。

## render 方向

raw を素材にして、`/lw-render` で wiki page にする。

```text
10_raw/<案件>/<file>.md
  └─→ /lw-render（議論ステップで出力先を判断）
        ├─→ 30_wiki/<title>.md                          （汎用知識のとき）
        └─→ 40_project/<案件>/<案件名>-<派生 title>.md   （案件固有のとき）
```

詳細は `$KIT/docs/lw-kit/30_詳細設計/lw-kit-詳細設計-rules.md` / `$KIT/docs/lw-kit/40_スキル設計/lw-kit-スキル設計-lw-render.md` 参照。
