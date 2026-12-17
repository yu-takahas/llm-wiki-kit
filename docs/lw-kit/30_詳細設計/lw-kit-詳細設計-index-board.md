---
type: synthesis
tags: [index, schema, design, llm-wiki-kit]
sources:
  - "[[wiki-skills]]"
  - "[[claude-obsidian]]"
  - "[[karpathy-wiki]]"
  - "[[llmwiki]]"
  - https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
created: 2026-05-14
updated: 2026-12-17
---

# llm-wiki-kit の index と盤面の運用

ルート `index.md`（wiki カタログ）と、issue の盤面 3 本（`0_icebox.md` / `1_issues.md` / `2_done.md`）の運用設計。

本ページは決定根拠だけを持つ。
記入時の具体（更新トリガーの表 / 盤面への登録位置の決め方 / `index.md` の構成と列挙形式）は `templates/.claude/rules/index-board.md` が正本で、本ページに写さない。

## rule への配置

記入時の具体は `templates/.claude/rules/index-board.md` に置き、`CLAUDE.md` には更新の判断基準とセルフチェックだけを残す。

`CLAUDE.md` は常時ロードで全セッションに課金されるのに対し、更新トリガーの表は `index.md` や盤面を実際に編集する時にしか要らない。
rule の `paths` でその 4 ファイルに絞れば、無関係なセッションでは読み込まれない。

ターン終了前セルフチェックだけは `CLAUDE.md` に残す。
「更新が必要だと気づく」こと自体が常時ロードに依存しており、rule に移すと `index.md` や盤面を開くまで発火しないため。

## index.md の運用

`index.md` は全 page を列挙する MOC。

`30_wiki/` / `40_project/` の page の増減を更新トリガーに入れるのは、1 本でも漏れると MOC として機能しないため。

issue を `index.md` の対象外にしているのは、issue が状態遷移で置き場所を変える一時的な存在で、wiki page のカタログとは寿命が違うため。

サブ見出しを作らず flat な list に保つのは、検索性（名前で「だいたいこの辺」と探せる）と関連性（隣の page が同じ文脈）のバランスを取るため。
サブ見出しで分類すると、分類自体が page の増加とともに陳腐化して保守負債になる。

ルート `index.md` に wiki page の frontmatter schema を適用しないのは、wiki page ではなくメタファイルだから。

## 起票時の登録

起票の規約は skill でなく rule に置く。
起票は、会話での依頼や派生作業のように、コマンドを通らない経路でも起きる。
手で呼ぶ skill に置くと、その経路には規約が届かない。
命名と骨子は `issue.md`「作成」、盤面への登録位置は `index-board.md` が持つ。

登録位置を `issue.md` に置かないのは、読み込まれる場面が違うため。
登録する時は盤面を Read するので、`index-board.md` が必ずロードされる。
`issue.md` は issue を開くほぼすべてのセッションでロードされるが、登録位置が要るのは盤面を触る時だけになる。

`issue.md` は、書く先のファイルがまだ無い起票の時点ではロードされていない。
そのため、書く前に書く先の `paths` の rule を読ませる規定を、常時ロードの `pre-flight.md`（「骨子確認の流れ」の手順 1）に置く。

登録位置の決め方には、特定のカテゴリ見出しの名前を書かない。
カテゴリの見出しは各ワークスペースが足すもので、配布物の盤面には無いため（[[lw-kit-詳細設計-issue]]「カテゴリ」セクション）。

## ターン終了前セルフチェック

`index.md` と盤面の更新は、Edit のたびでなく、ユーザーへの報告の直前に 1 回まとめて確認する。
理由（実行する条件が明確 / 判定が 1 回にまとまる）は [[プロンプト設計原則]]「外部規約の消化をターン終了前に確認する」セクションが持つ。

チェック項目は `CLAUDE.md` が持つ。
rule でなく `CLAUDE.md` に置く理由は「rule への配置」セクション参照。

## log.md を置かない理由

操作履歴の `log.md` は置かない。

もとは [[LLM-Wiki]] の gist が `index.md` と並べて勧めていたもので、取り込み・問い合わせ・lint の操作を時系列で残し、LLM が直近の動きを掴むために読む想定だった。
llm-wiki-kit の運用では、記録の中身がファイルの変更になり、`git log` が持つ情報と重なった。
作業を再開する時の入口も、issue の 🌂 と `git log` が持っている。
`log.md` を入力として読む skill も無かった。

一方で、運用では次の問題が続いた。

- 追記専用なので育ち続け、1MB を超えて Read で開けなくなった
- 似た行が増え、Edit で置き換え先を 1 か所に決められずに失敗した
- 並列の worktree が同じ末尾に追記するので、merge で衝突や並びの崩れが起き、手当てが要ることがあった
- 変更のたびに追記と末尾の確認が要り、手順と context を使った

`log.md` にしか無い情報で後から助かった場面は、ほぼ無かった。
代わりの持ち場は次のとおり。

| 知りたいこと             | 持ち場                                    |
| ------------------------ | ----------------------------------------- |
| issue をいつ始めたか     | issue の frontmatter `created:`           |
| issue をいつ閉じたか     | `.90_fixed/` / `.99_faded/` への `git mv` |
| 何を変えたか             | commit message と `git log`               |
| 判断の経緯               | issue の 🪣 経緯                          |
| 調べ物の結果、使った道具 | raw / wiki page（書き漏れなら直す）       |

失うのは、1 commit の中の細かい変更ごとの理由の 1 句だけになる。

## 設計の根拠

`index.md` は [[karpathy-wiki]] 方式の小さな MOC にする。
[[claude-obsidian]] の overview.md は、初期生成の後に自動で更新する仕組みが無く、`updated` が生成日のまま止まっていたため、同じ形は避ける。

各実装の index / log の仕様は [[wiki-skills]] / [[claude-obsidian]] / [[karpathy-wiki]] / [[llmwiki]] の各 entity page を参照。

## 関連

- [[LLM-Wiki]] — `index.md` の役割
- [[lw-kit-詳細設計-issue]] — issue の状態遷移と盤面
- [[lw-kit-詳細設計-CLAUDE.md]] — CLAUDE.md からの誘導と分担
- [[lw-kit-詳細設計-rules]] — rules の構成（wiki schema 等）
