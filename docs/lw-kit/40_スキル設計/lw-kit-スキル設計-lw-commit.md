---
type: synthesis
tags: [llm-wiki-kit, commit, skill-design, session-continuity, synthesis]
sources:
  - "[[lw-kit-スキル設計-lw-fix-review]]"
  - "[[lw-kit-スキル設計-lw-render]]"
  - "[[lw-kit-詳細設計-CLAUDE.md]]"
  - conversation
created: 2026-05-25
updated: 2026-12-27
---

# llm-wiki-kit の commit skill 設計

`/lw-commit` skill の設計書。
commit というユーザーが起動する区切りに「issue 最新化 + 状態遷移 + 記録 + add + commit」を一括で実行する、畳む（活用）に専念する skill。
現状の `commit plz` を 1 語に畳んだもの。束ねる範囲は SKILL.md の `description` が正本。
page / memory への書き戻しは持たない（「page や知見への書き戻しを持たない」セクション）。
何を書き戻すべきかを見つける探索と、畳む活用（commit）を分ける（探索・活用の分離、[[探索・活用ジレンマ]]）。
**本ページは決定根拠のみを持つ。**
実行手順・確定文言・エラーケースは `templates/.claude/skills/lw-commit/SKILL.md` が正本で、本ページに写さない。

型は [[lw-kit-スキル設計-lw-fix-review]]（why 集約）+ [[lw-kit-スキル設計-lw-render]]（project-local skill 設計書 + SKILL.md スケルトンの先例）に倣う。

## データフロー

図は入出力の要約。実際の読み書き対象は `templates/.claude/skills/lw-commit/SKILL.md` が正本。

```mermaid
graph LR
    skill(["/lw-commit"]) -->|"最新化・状態遷移"| issues[("00_issues/")]
    skill -->|"転記"| board[("1_issues.md<br/>2_done.md")]
    skill -->|"更新"| index[("index.md")]
    skill -->|"add + commit"| git[("git")]
```

## skill 名

`/lw-commit` 採用。
現状の `commit plz` の置き換えとして動作が最も素直で直感的。

| 候補         | 意味                     | 採否                                                                                       |
| ------------ | ------------------------ | ------------------------------------------------------------------------------------------ |
| `/lw-commit` | コミット（動作そのまま） | 採用。`commit plz` の直接の置き換え、何が起きるか名前で分かる                              |
| `/seal`      | 封をする（世界観案）     | 不採用。llm-wiki-kit の雨 / 制作工程の世界観には合うが「commit」より動作が一段わかりにくい |

[[lw-kit-スキル設計-lw-render]] の `/lw-render` は世界観名（wiki で絵を完成させる比喩）を採ったので命名方針が不揃いになるが、commit は副作用が重くユーザーが「いま何が起きるか」を取り違えると事故るため、世界観の統一より直感性を優先する。

## skill 配置

全 skill は project-local（`.claude/skills/` 配下）。

- 実体: SKILL.md（`.claude/skills/lw-commit/SKILL.md`）
- 設計書: 本ページ（`docs/lw-kit/40_スキル設計/`、[[lw-kit-スキル設計-lw-render]] が拓いた project-local skill の設計書 wiki 化の先例に倣う）
- ディレクトリ名 `lw-commit` と frontmatter `name: lw-commit` を揃える（`lw-` prefix は built-in skill との衝突回避、[[Claude-Code-Skillの書き方]]「配置場所」）

global 化しない理由: 手順の中身が llm-wiki-kit 固有規約に密結合している。

- `type(project)` の project を主旨で決めるルール（CLAUDE.md の Git 規約、[[lw-kit-詳細設計-CLAUDE.md]]）
- issue（`00_issues/`）の 💧 進行中 / 🌂 中断点 / ☔ TODO 更新
- index.md のターン終了前セルフチェック
- `1_issues.md` / `2_done.md` / `0_icebox.md` 運用

他プロジェクトに持ち出してもこれらが無く意味をなさない。

## 呼び出し制御

`disable-model-invocation: true` を付け、Claude の自動起動を禁止する（`/lw-commit` のユーザー明示起動のみ）。

根拠:

- commit は副作用が極めて大きい（複数ファイルの Edit + `git add` + `git commit`）
- 「commit は作業完了でユーザーの判断を委ねる」が大前提（`50_feedback/feedback-観察-作業スタイル.md`（ワークスペース側） の観察）。自動起動するとユーザーの判断の区切りを skill が奪う
- `/lw-commit` を叩く = 今の `commit plz` の置き換え、という運用に限定すれば自動 commit を避ける運用と完全整合
- 先例: 同じく副作用の大きい [[lw-kit-スキル設計-lw-fix-review]] / `/lw-render` も `disable-model-invocation: true`

SKILL.md の `description` は日本語のまま維持する。
[[Claude-Code-Skillの書き方]]「呼び出し制御」セクションが `disable-model-invocation: true` の skill に認めている例外に従う（description は model の自動起動判定 context に載らないので、英語化の実利がない）。
将来 model 自動起動を有効化する場合は英語・三単現に直す。

同じ制御が `/lw-update-issue` にも掛かっている。
`/lw-commit` から他 skill を呼び出す設計にはできないので、issue の最新化は `/lw-update-issue` の SKILL.md を読んで手順を得る（「他 skill の SKILL.md を読む形にした」セクション）。

## 許可ツールの最小化

汎用 `Bash` は使わず、コマンド単位で粒度を絞る（[[lw-kit-スキル設計-lw-render]] の `Bash(wc:*)` 限定と同方針）。

Read / Edit + コマンド単位に絞った Bash。
Write は持たない（page の新規作成は本 skill の範囲外で、触るのは既存ファイルの編集だけで、新規作成はしない）。
issue の一巡・状態遷移・add・commit と、日時の実測に要るコマンドだけを個別に許可する。
`/lw-update-issue` の `touched-pages.mjs` も許可に入れる。
閉じる時に、行数の増えた page を完了報告に出すのに使う。
許可リストの具体値は SKILL.md が正本。
設計書に写すと、SKILL.md 側で増減したときに気づかず乖離する。

### 狭さの根拠を「最小権限」と「当時の信用の水準」に分ける

初期の allowlist が狭かったのは、最小権限の原則だけが理由ではない。
当時の運用が生成 AI の出力を今ほど信用しておらず、`accept edits on` で動かして、まずそうなコマンドは毎回ユーザー確認に落としていた。
その後 Opus 4.7 から 5 の世代で水準が上がり `auto mode on` が常用になったので、この前提は失効している。

2 つを分けて書くのは、片方が時間で失効し、もう片方が失効しないため。
最小権限は今も成り立つが、信用の水準に由来する狭さは前提が変われば見直す対象になる。
書き分けないと、次に見た人が狭さ全体を不変の要件として扱う。

`Bash(git mv:*)` を後から足したのはこの見直しの結果。
issue の状態遷移はファイル移動なので実行手段が要るが、kit の skill は 1 つも mv を持っておらず、状態遷移に引き受け手がいない形になっていた。
`mv` でなく `git mv` を選ぶのは、rename がその場で staged になり、`git add -A` を禁じている制約下で旧パスと新パスを両方明示列挙せずに済むため。

この利点は、そのまま add の側の制約になる。
staged 済みの rename に旧パスを重ねて `git add` すると、作業ツリーにファイルが無いので `pathspec did not match any files` で落ちる。
実測で踏んだのは前段の `/lw-update-issue --fixed` が mv したケースで、本 skill から見ると自分が mv していないぶん旧パスが残っているように見える。
手順そのものは SKILL.md のステップ 2 が持つ。

### `git commit` を許可に入れる

`Bash(git commit:*)` は allowed-tools に含める。
`/lw-commit` はユーザーが自分で打つコマンドなので、起動そのものが commit の指示になる。
commit の前に確認を挟まない。

外して commit の時だけ確認に落とす形は採らない。
外しても確認が出るのは permission mode が確認を出す設定の時だけで、auto mode では skill の側だけで確認を作れない（[[Claude-Code-Skillの書き方]]「allowed-tools」セクション）。
commit の前で止めたい利用者は、同じセクションのとおり settings の `permissions.ask` に `Bash(git commit *)` と `Bash(git -C * commit *)` を置く。

## 既存 commit 規約との関係（参照と転記のレイヤー分け）

commit 関連の記述は、規約と実行の実物 4 つと、その why を持つ設計書 2 本に分かれている。
`/lw-commit` はこれを束ねるが、全部コピーはしない。

| 実物                                                                                    | 内容                                                                                                          | 性質                   | why の所在                       |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------- |
| `~/.claude/CLAUDE.md`（kit の配布対象外）                                               | git 運用（commit は明示指示があるまで実行しない）/ メッセージの書き方（Conventional Commits 風 / 本文日本語） | 利用者個人の普遍ルール | —                                |
| `.claude/CLAUDE.md` Git 節                                                              | `type(project)` 形式 / type 一覧 / project 決定ルール（主旨優先）                                             | llm-wiki-kit 固有規約  | [[lw-kit-詳細設計-CLAUDE.md]]    |
| `lefthook.yml`                                                                          | pre-commit: format（`prettier --write` + `git add`）/ lint:md（`markdownlint-cli2`）                          | 実行コマンドの実体     | [[lw-kit-詳細設計-Markdown環境]] |
| `50_feedback/feedback-観察-作業スタイル.md`（利用側で蓄積する観察ファイル。配布版は空） | commit type 好み / add・commit 別コマンド / 「commit は作業完了でユーザーの判断を委ねる」                     | 観察データ             | —                                |

why 列が指す設計書 2 本は規約そのものを持たない。
[[lw-kit-詳細設計-CLAUDE.md]] は type 選好・project 命名の根拠を、[[lw-kit-詳細設計-Markdown環境]] は hook を pre-commit のみ 2 ジョブにした判断を持つ。

例外が 1 つある。remote push 禁止は実物側に規約文が無く、[[lw-kit-詳細設計-CLAUDE.md]] の判断と、`setup.sh` が remote を設定しないので push 先が存在しない。

### レイヤーで分ける（全コピーでも全参照でもない）

- 規約の why → SSOT は [[lw-kit-詳細設計-CLAUDE.md]]（CLAUDE.md グローバル / プロジェクト双方を含む）。SKILL.md は参照を向けるだけ。手動 commit でも従う普遍ルールを skill にコピーすると、skill を使わない commit で規約が二重管理になり実態と乖離する
- type 一覧と project の決め方 → SKILL.md に転記せず、`.claude/CLAUDE.md`「Git」セクションを指す。CLAUDE.md は常にロードされているので commit の時点で手元にあり、転記すると規約の改訂時に 2 箇所の更新が要る
- `Co-Authored-By:` trailer → 転記も手書きもしない。根拠は「trailer を付けない」セクション

## trailer を付けない

`Co-Authored-By:` trailer は commit message に付けない。
方針そのものであり、本節が正本。

理由は 2 つ。

- kit を public リポジトリとして公開しており、commit 履歴に attribution を残す実利が薄い
- 誰がどう書いたかは commit の内容と issue の 🪣 経緯が持つ。trailer は同じ情報を弱い形で重複させる

SKILL.md 側の対応は「message に手書きしない」。
環境側で付与を止めるなら `settings.json` の `attribution.commit` を空文字列にする（[[Claude-Code-settings.json]]）。
設定が無くても方針は成立するので、設定は必須にしない。

**旧根拠を撤回した。** かつては「trailer は手書きしない。Claude Code の attribution が自動付与するから」と書いていた。
この前提は kit のリポジトリでも利用側ワークスペースでも成立していない（実測でどちらも付与されない）。
対策（手書きしない）は変わらず、根拠が「自動で付くから書く必要がない」から「方針として付けない」に変わっている。
再検討の前に、attribution が実際に付与される環境かどうかを測ること。
前提を測らずに「自動付与される」と書いたことが齟齬の原因だった。

## 全 3 ステップの実行順と why

ステップの並びと文言は SKILL.md が正本。
以下はその順序にした根拠。

| #   | ステップ             | 順序の根拠                                                                                                                                                                                        |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | issue 最新化         | 先頭に置く。issue と盤面（`1_issues.md` / `2_done.md`）の整合が付いていない状態で add に進むと、commit の単位と issue の記録がずれる。転記は issue の状態変化に完全従属するので同じステップに置く |
| 2   | index を更新して add | 更新してから add すると、その更新自体が同じ commit に入る。分けると index だけ次の commit に落ちる                                                                                                |
| 3   | commit               | 最後。起動が commit の指示なので確認を挟まない（「`git commit` を許可に入れる」セクション）                                                                                                       |

補強: issue の更新は `/lw-update-issue` の SKILL.md を読んで手順を得る（「他 skill の SKILL.md を読む形にした」セクション）。

## 責務の範囲

### 他 skill の SKILL.md を読む形にした

ステップ 1 は `/lw-update-issue` の SKILL.md を直接読む。
他 skill への path 参照は [[Claude-Code-Skillの書き方]]「参照を解決可能に保つ」が避けよと言う形だが、同セクションが対象にしているのは「関連」セクションや網羅リストで、rename のたびに直す必要が出るもの。

こちらは性質が違う。
両 skill とも `disable-model-invocation: true` で互いに起動できないという構造的制約があり、手順を手に入れる経路が読む以外に無い。
網羅リストではなく機能上必須の単一参照なので、外すと skill が動かなくなる。

手順が context に無くても止まらずに読む。
止めたいのは更新そのものではなく、手順を持たない更新だから。`/lw-update-issue` は 🪣 経緯に何を書くかの選別基準と書式を持っており、それを持たないまま推測で更新すると、書式は揃っていても選別で落とすべき記録が積まれる。読んで手に入れれば同じ基準で更新できる。
止めると、既定の運用（`/lw-update-issue` → `/lw-commit`）では手順が context にあって通り、`/lw-commit` を単独で起動した時だけ止まるので、ユーザーから見ると同じ操作が起動順で通ったり止まったりする。

### page や知見への書き戻しを持たない

page / memory への書き戻しは `/lw-commit` が持たない。
commit フローは畳む動作だけを持つ。

書き戻しは気づいたその場で行い、会話に残った分は `/lw-update-issue` が拾う。
閉じる時には済んでいる前提で受ける（`templates/.claude/rules/issue.md`「完了 / 廃棄時の規律」）。
以前は振り返り専用の skill（`/lw-retro`）に寄せていたが、起動が途絶え、書き戻しは作業中の書き込みと `/lw-fix-review` の知見の蓄積が担っていたので、skill を廃止した。
commit の側から書き戻しを促す仕組みは置かない（促すと、探索の所作が活用フローに引き戻されて exploration collapse が再発する）。

完了報告に、書いていない候補の名前と、行数の増えた page を出すのは、この「促す仕組み」に当たらない。
候補は、未反映の issue を更新する手順の中で既に挙がったもので、報告のために新しく探さない。
page の列挙はスクリプトの出力を写すだけで、見直すかどうかを判定しない。
どちらも commit を止めず、書くか見直すかはユーザーが決める。
出さずに閉じると、page に書かなかったことにユーザーが気づく機会が無くなる。

ステップ 1 が issue を更新することはこれと衝突しない。
持たないのは page / memory への書き戻しで、issue の最新化は commit フローが元から持つ責務にあたる。
線は「commit の単位に対応する記録か」に引く。
issue は今回の commit が何をしたかの記録なので中に入り、page と memory は蓄積の対象なので外に出る。

同じ理由で、ステップ 1 が見る範囲は列挙で閉じる。
「issue を見て直したほうがよさそうなら直す」と書くと範囲が開き、背景セクションの書き直しのような探索の所作が commit フローに入り込む。
何を見るかを列挙しておけば、判定に解釈が要らず、省略も過剰実行も条件で止まる。

対象の数も同じく指示で閉じる。
名指しされた issue が複数あればその数だけ処理し、名指しが無い時だけ絞り込みに入る。
複数を閉じる場面は実在する（[[lw-kit-基本設計-チュートリアル]] の 03 は受講者が切った issue と 03 本体の 2 本を閉じる）ので、単数に決め打つと打ち手が無くなる。
逆に名指しの外へ推定で広げるのは「自発的に閉じない」（`templates/.claude/rules/issue.md`「ユーザー確認」）に反するので禁じる。

### 盤面の転記は commit 側に残す

`1_issues.md` / `2_done.md` への転記は `/lw-commit` が持ち、`/lw-update-issue` には持たせない。
盤面は issue の状態の写しなので、状態が確定する commit の単位でまとめて写す。
`/lw-update-issue` は 1 つの commit までに何度も起動されるので、そちらにも持たせると、同じ行を書く場所が 2 つになる。

副作用として、`/lw-update-issue` で状態遷移だけを指示した場合、盤面と issue の状態が一時的にずれる。
ステップ 1 の手順 4 が `git status` の未 commit 差分から閉じられた issue を拾って転記するので、次の `/lw-commit` で解消する。
盤面は commit 単位の記録なので、commit しない限りずれたままでよいという整理でもある。

判定を `git status` に置くのは、「次の commit までは未 commit の差分として残っている」という前提そのものを見る手段だから。
閉じた issue はディレクトリが変わるので、ステップ 1 で対象を決める走査（閉じていない状態のディレクトリだけを `find` で見る）の視界から外れる。
`find -newer` で拾う案は採らない。基準時刻の置き場が要るが、`/lw-commit` は複数セッションをまたぐので「前回からの差」を skill 側で保持できず、基準の選び方が実行者の解釈になる。

既知の限界が 1 つある。
mv を `/lw-commit` を通さず手動で commit した場合、未 commit の窓を過ぎているので拾えない。
盤面の `[[link]]` 全件を実ファイルと突き合わせる一巡なら拾えるが、毎 commit の手数に見合わないので採らない。

## 完了報告（暗黙完了しない）

ステップ 1 は該当なしが普通（軽い commit では issue が動いていないことが多い）。
該当なしを個別に報告させると、軽い commit ほど中身のない報告が並ぶ。

報告は skill 全体の完了報告 1 回に寄せ、個別ステップの「該当なし」は出さない。

- ユーザーが skip を検出できる可視性は完了報告が担う
- 手順を駆動するのは Process がステップを列挙している構造であって、個別報告ではない（個別の「該当なし」は自己申告で、見た証拠にならない）
- 暗黙完了しない原則は維持する（[[lw-kit-スキル設計-lw-fix-review]] の「採用 0 件もサマリーを出す」と同じサマリー 1 回型で、構造が揃う）

## commit 時の検査は lefthook に委ねる

pre-commit hook のジョブ定義は `lefthook.yml` が正本で、設計判断は [[lw-kit-詳細設計-Markdown環境]] が持つ。
整形は自動で staged に戻り、lint 違反は commit を止める。

`/lw-commit` はこの検査を先回りして叩かない。
commit 実行時に hook が走り、それが唯一の検査点になる。

副作用を 2 つ許容している。

- **format 差分が add の後に入る。** `format` ジョブは prettier の整形結果を `git add` で staged に戻すので、ステップ 2 で add した内容と実際に commit される内容が format 分ずれる
- **lint エラーの発覚が commit 実行時になる。** markdownlint エラーは commit を実行した時に hook が出す

どちらも実行時の扱い（通すか止めるか、止まった後の手順）は SKILL.md が持つ。

### 先叩きと差分確認 gate を撤回した

以前は commit の前に同じ検査を `npm run format:fix` / `npm run lint:md` で先に走らせ（先叩き）、そこで出た整形差分を独立ステップの gate でユーザーに見せて待つ設計だった。
どちらも撤回した。
理由は 2 つ。

- 先叩きは pre-commit hook と同じ検査を二度走らせる構造で、権威は常に hook 側にあった
- 差分確認 gate の目的（整形差分を commit 前にユーザーが見る）が実運用で果たされていない。ユーザーは差分確認を行わなくなっており、gate は待ち時間だけを生んでいた

撤回した明文は 3 つ。
いずれも本設計書が持っていた判断で、消すと同じ議論が再燃するのでここに残す。

- 「format のみは自動 / 内容変更は確認」のような if 分岐は作らない。差分が出たら一律ユーザー確認に倒す
- ユーザーの ok を待つまで再 add に進まない
- 先叩き 2 ジョブでユーザー確認の重みを変える（`format:fix` は自走 / `lint:md` は内容確認）

**同種の gate を撤去するのは 2 度目になる。**
過去にも差分確認 gate を独立ステップから撤去し、その後復活させて元の形に戻している。
3 度目に置き直す前に、gate が要求する確認が実際に行われるかを先に測ること。
gate の価値は「差分が出たときにユーザーが見るか」で決まり、見ないなら置いても待ち時間が増えるだけになる。

## エラーハンドリング

具体的なケース表は SKILL.md を参照。
方針: リトライ / 自動回復は持たない（ユーザー投げで十分）。

## Skill 化を採る根拠

手順を CLAUDE.md に数行書いて済ませる案は採らない。根拠:

1. commit という区切りの定型作業を 1 語に束ねられ、毎回の手作業の漏れ（index や盤面の更新忘れ等）を防げる
2. `commit plz` の置き換えとして起動が素直で、触ってよいコマンドを skill の allowed-tools として宣言できる

## 保守規律

- 本設計書と SKILL.md の同期: SKILL.md を変更したら本設計書の `updated:` も揃える。why が変われば設計書、how が変われば SKILL.md、どちらかが変わったら他方も確認
- `lefthook.yml` 変更時の追従: pre-commit のジョブが増減したら「commit 時の検査は lefthook に委ねる」セクションの記述と SKILL.md のエラーハンドリング表を更新する。コマンド文言そのものは `lefthook.yml` が SSOT なので写さない
- commit 規約変更時の追従: CLAUDE.md の type 一覧 / project 決定ルール（[[lw-kit-詳細設計-CLAUDE.md]]）が変わっても SKILL.md は参照なので直さなくてよい（trailer は「trailer を付けない」セクションが正本）
- ミスドリブン更新: `/lw-commit` を回して失敗が見つかったら、該当する設計セクションか SKILL.md の手順に平坦に溶かし込む（Boris Cherny 方式）。発見の日付や commit 履歴を積み上げる形では書かない。撤回した判断を再議論の防止に残す時は、撤回した中身と理由だけを書く（日付は issue の 🪣 が持つ）
- `/lw-commit` 自身が触ってよい範囲は commit フローに閉じる（page / memory への書き戻しは本 skill の外）。具体的な範囲は SKILL.md の冒頭が正本

## 関連

- [[探索・活用ジレンマ]] — 観察の掘り起こし（探索）と畳む動作（活用）を分ける理論的裏づけ（exploration collapse）
- [[lw-kit-スキル設計-lw-fix-review]] — 設計書の型（why 集約）+ 呼び出し制御 + 自走採否の先例
- [[lw-kit-スキル設計-lw-render]] — project-local skill の設計書 wiki 化 + SKILL.md スケルトンの先例
- [[lw-kit-詳細設計-CLAUDE.md]] — commit 規約の why（type 選好 / project 命名の根拠 / push 禁止理由）+ ターン終了前セルフチェック
- [[lw-kit-詳細設計-Markdown環境]] — lefthook の設計判断
- [[Claude-Code-settings.json]] — `attribution.commit` の設定（「trailer を付けない」の環境側）
- `50_feedback/feedback-観察-作業スタイル.md`（ワークスペース側） — commit type 好み / add・commit 別コマンド / ユーザーの判断委譲の観察データ
- `lefthook.yml` — pre-commit の実行コマンド実体
- [[lw-kit-アーキテクチャ設計]] — skill 群全体での位置づけ（「issue 管理」セクションの「畳む」段）
