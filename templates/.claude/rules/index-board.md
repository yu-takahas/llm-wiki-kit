---
paths:
  - "index.md"
  - "0_icebox.md"
  - "1_issues.md"
  - "2_done.md"
---

# index-board

`index.md`（wiki カタログ）と、issue の盤面 3 本（`0_icebox.md` / `1_issues.md` / `2_done.md`）の更新トリガーと記入規約。
記入時の具体は本ファイルが正本。

## 更新トリガー

| 操作                         | 更新するもの                          |
| ---------------------------- | ------------------------------------- |
| `30_wiki/` に新 page 追加    | `index.md` の該当セクションに追加     |
| `30_wiki/` から page 削除    | `index.md` の該当セクションから削除   |
| `30_wiki/` page の rename    | `index.md` の `[[link]]` 更新         |
| `40_project/` に新 page 追加 | `index.md` の該当セクションに追加     |
| `40_project/` から page 削除 | `index.md` の該当セクションから削除   |
| `40_project/` page の rename | `index.md` の `[[link]]` 更新         |
| `00_issues/` 切り出し        | `1_issues.md` の該当カテゴリに追加    |
| `00_issues/` 完了・廃棄      | `1_issues.md` から `2_done.md` に移動 |

page の改訂だけなら、どちらも更新しない。

issue は `index.md` の対象外（`index.md` は wiki page のカタログ）。
issue のインデックスは `1_issues.md` / `0_icebox.md` / `2_done.md` が担う。

## index.md の記入

`30_wiki/` と `40_project/` 配下の全 page を type 別カテゴリで列挙する MOC。

セクション構成:

- `## concept` / `## entity` / `## source` / `## synthesis` / `## project`: 各 type の page を `- [[title]] — 一行説明` で列挙
- `## メタ`: `00_issues/` / `.claude/rules/` / `0_icebox.md` / `1_issues.md` / `2_done.md`

各 type 内はテーマ別に隣接配置する（サブ見出しを作らず flat な list のまま、同テーマの page が連続することで構造を表現する）。
新規 page は既存の隣接グループに合うか判断し、合わなければ末尾に追加する。

ルート `index.md` はメタファイルで、wiki page の frontmatter schema は適用しない。
`type` を持たず `title` / `tags` / `sources` / `created` / `updated` の 5 fields で運用する。
