---
type: synthesis
tags: [llm-wiki-kit, skill-design, issue, create-issue, synthesis]
sources:
  - conversation
  - "[[lw-kit-スキル設計-lw-commit]]"
  - "[[lw-kit-詳細設計-issue]]"
created: 2026-07-03
updated: 2026-11-29
---

# llm-wiki-kit の lw-create-issue skill 設計

`/lw-create-issue` skill の設計書。
手作業では「ファイルは作るが `1_issues.md` / `log.md` への登録を忘れる」非対称が起きる。
これを起票 3 点セット（ファイル生成 + インデックス 3 ファイルへの登録 + `log.md` 追記）で塞ぐ。
**本ページは決定根拠のみを持つ。**
手順・エラーハンドリング表・よくあるミスは `templates/.claude/skills/lw-create-issue/SKILL.md` が正本で、本ページに写さない。

## データフロー

図は入出力の要約。実際の読み書き対象は `templates/.claude/skills/lw-create-issue/SKILL.md` が正本。

```mermaid
graph LR
    args[("$ARGUMENTS")] -->|"素材"| skill(["/lw-create-issue"])
    existing[("00_issues/**/")] -->|"重複確認"| skill
    skill -->|"作成"| issue[("00_issues/&lt;name&gt;.md")]
    skill -->|"登録"| board[("1_issues.md<br/>0_icebox.md")]
    board -->|"登録位置の決定"| skill
    skill -->|"追記"| log[("log.md")]
```

## skill 名

`/lw-create-issue` 採用。

| 候補               | 意味                 | 採否                                                                                                                                                     |
| ------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/issue`           | issue を開く         | 不採用。`issue` はシェル側の入口（issue を選んで worktree 付きで Claude を起動する）の名前と重なりやすい。名前だけでは「起票」か「入場」か区別がつかない |
| `/lw-create-issue` | issue を新規作成する | 採用。`lw-` prefix で llm-wiki-kit skill 群と揃い、`create` で「新規起票」が名前で分かる                                                                 |

`/lw-commit`（畳む）/ `/lw-render`（wiki 化）/ `/lw-create-issue`（起票）と並ぶことで、skill ファミリーの意図が一目で読める。

## skill 配置

全 skill は project-local（`.claude/skills/` 配下）。

- 実体: `SKILL.md`（`.claude/skills/lw-create-issue/SKILL.md`）
- 設計書: 本ページ（project-local skill の設計書を wiki page にした最初の例である [[lw-kit-スキル設計-lw-commit]] に倣う）

global 化しない理由: 手順の中身が llm-wiki-kit 固有運用に密結合している。

- `00_issues/` のディレクトリ構造（WIP / `.10_todo/` / `.00_icebox/` 等）
- `1_issues.md` の見出しとネストによる分類
- `log.md` の `checkpoint` type 規約
- 命名規則（`<project>-<subproject>-<verb>-<object>` kebab-case）

他プロジェクトに持ち出してもこれらが無く意味をなさない。

## 呼び出し制御

`disable-model-invocation: true` を付け、手動 `/lw-create-issue` 起動のみにする。

根拠:

- issue 起票はユーザーの意図ある開始判断であり、Claude が自動で起票すると「知らないうちに `1_issues.md` に増えていた」という副作用になる
- Write（新規ファイル作成）を含むため副作用が大きい
- 先例: 同じく副作用の大きい [[lw-kit-スキル設計-lw-commit]] / [[lw-kit-スキル設計-lw-render]] も `disable-model-invocation: true`

description は日本語のまま維持する（`disable-model-invocation: true` で description は model の自動起動判定 context に載らないため、英語化の実利がない）。

## 許可ツールの最小化

許可ツールの一覧は `SKILL.md` の `allowed-tools` が正本。
重複確認を `Glob` でなく `find` で行うのは、単体バイナリ版には `Glob` が無く、ある環境でも結果が 100 件で打ち切られるため（[[Claude-Code-Skillの書き方]]「走査は find / grep を前提に書く」セクション）。
`find` の許可を `Bash(find:*)` に絞り、汎用 Bash は持たない（最小権限の原則）。

## 責務の境界（worktree を持たない根拠）

`/lw-create-issue` は「起票」に専念し、worktree の操作（issue 用の worktree を作って入る / いまの worktree が issue と対応しているかを確かめる）は持たない。

分担の根拠:

- issue を選んで worktree 付きで Claude を起動する入口は、シェル側に置く。kit はこの入口を配布せず、ユーザーの環境で用意する（作者の環境では zsh の alias が担っている）
- worktree は Claude を起動した時点で決まる。
  実行中の session の中からは切り替えられず、切り替えは session を起動するシェル層で行う。
  session の中の Claude ができるのは案内まで

よって `/lw-create-issue` が worktree の確認を持つと責務が重複する。
kit の rules は worktree の案内を持たず、worktree の入口はシェル側の運用に委ねる。

## 3 点セットの実行順と why

手順の並びと各手順の中身は `SKILL.md` の「Process」が正本。
ここには、3 点セット（Write / 登録 / `log.md` 追記）の前に内容解釈と骨子確認を置く理由と、3 点セットを分けない理由だけを書く。

- 内容解釈を先に置くのは、骨子の入力（素材と配置先）を固めてから名前と登録位置を決めるため
- 骨子確認を Write の前に置くのは、新規 issue ファイルが `pre-flight` 規約で骨子確認の必須対象だから。
  名前と登録位置もここで一緒に提示し、ユーザーは違和感があれば直すだけにする
- `log.md` への追記を skill に含めるのは、ファイル作成を記録する規約（`CLAUDE.md` のターン終了前セルフチェック）の対象を、起票の中で済ませるため

3 点セットを分割・後回しにしない設計にする。
登録と `log.md` への追記を後回しにすると、ファイルだけ作られて `1_issues.md` と `log.md` に載らない状態が、手作業の時と同じように起きる。

## 命名生成の判断

名前の入力はユーザーに求めない。
Claude が内容から生成し、ユーザーは骨子の提示時に直す。
命名の決め方と確認手順は `templates/.claude/rules/issue.md`「作成」セクションが正本。
4 要素に割った理由は [[lw-kit-詳細設計-issue]]「ファイル名規約」セクションが持つ。

## 登録位置の判断

登録位置（見出しと、その下の親の行）は、登録先（`1_issues.md` / `0_icebox.md`）を読んで決める。
手順に固有の見出し名を持たせないのは、見出しが各ワークスペースの足すもので、配布物の一覧は見出しを持たないため（[[lw-kit-詳細設計-issue]]「カテゴリ」セクション）。
配布物の手順に見出し名を書いても、どのワークスペースの見出しとも一致しない。
決めた位置は名前と一緒に提示するので、ユーザーの確認の往復は増えない。
ネストの切り方の根拠は [[lw-kit-詳細設計-issue]]「一覧をネストで出す理由」セクションが持つ。

## 保守規律

- 本設計書と `SKILL.md` の同期: `SKILL.md` を変更したら本設計書の `updated:` も更新する
- 命名規則変更時の追従: `templates/.claude/rules/issue.md`「作成」セクションが変わったら、`SKILL.md` の命名を生成する手順も合わせて直す
- カテゴリとネストの規定変更時の追従: [[lw-kit-詳細設計-issue]]「カテゴリ」「一覧をネストで出す理由」セクションが変わったら、`SKILL.md` の登録位置を決める手順も合わせて直す

## 関連

- [[lw-kit-詳細設計-issue]] — issue 概念 + 命名規則 + カテゴリの軸とネストの根拠
- [[lw-kit-スキル設計-lw-commit]] — 設計書の型（why 集約）+ 呼び出し制御の先例

本設計書の検討過程と issue 運用全体設計（skill ファミリー構想）は、ワークスペース側の issue で扱われた。
