---
name: lw-commit
effort: medium
description: commit という区切りで「issue 最新化 + 状態遷移 + 1_issues / 2_done + index + add + commit」を一括で実行する skill。手動 /lw-commit のみ起動。
argument-hint: "[--fixed|--faded] [issue 名（複数可） / 補足メモ]"
allowed-tools:
  [
    Read,
    Edit,
    "Bash(git add:*)",
    "Bash(git commit:*)",
    "Bash(git status:*)",
    "Bash(git mv:*)",
    "Bash(grep:*)",
    "Bash(find:*)",
    "Bash(LANG=ja_JP.UTF-8 date:*)",
    "Bash(node .claude/skills/lw-update-issue/scripts/touched-pages.mjs:*)",
  ]
disable-model-invocation: true
---

# lw-commit

commit というユーザーが起動する区切りに、issue 最新化 + 状態遷移 + 盤面への転記 + index + add + commit を一括で実行する skill。
設計判断の why は `$KIT/docs/lw-kit/40_スキル設計/lw-kit-スキル設計-lw-commit.md`、本ファイルは実行手順の how。

入力: `$ARGUMENTS` は任意。`--fixed` / `--faded` で対象 issue の状態遷移を指示する（自然文の「FIXED にして」「閉じて」も同じ意味で受ける）。残りは対象 issue の名前（複数可）または補足メモ（commit 範囲のヒント等）として読む。

触ってよいのは、対象 issue（ステップ 1 の 3 項目と、その更新で `/lw-update-issue` の手順が書く 🪣 経緯）/ `1_issues.md` / `2_done.md` / `index.md` まで。
page や知見への書き戻しは本 skill の範囲外。閉じる指示は仕分け済みの意思表示として受ける（`.claude/rules/issue.md`「完了 / 廃棄時の規律」）。

## Process 概観

```text
1. issue 最新化 → 2. index を更新して git add → 3. commit → 完了報告
```

## Process（3 ステップ）

### 1. issue 最新化

commit 前に issue を最新化する。
更新ロジックの正本は `/lw-update-issue` で、同 skill は Claude から起動できない（`disable-model-invocation: true`）。
手順が context に無ければ `.claude/skills/lw-update-issue/SKILL.md` を Read して手に入れる。

手順:

1. worktree 名と会話文脈で、今セッションの対象 issue を決める。決めきれない時は `find 00_issues/ 00_issues/.10_todo/ 00_issues/.00_icebox/ -maxdepth 1 -name "*.md"` で閉じていない issue を列挙し、`grep -rl "<作業対象の語>" 00_issues/` で候補を機械的に絞る（`$ARGUMENTS` に commit 範囲のヒントがあればその語を使う）。起票した直後の issue は TODO にいることがあるので、WIP だけを見て決めない
   - ユーザーが複数の issue を名指ししている場合は絞らず、名指しされた各 issue について手順 2 と 3 を繰り返す。推定で複数に広げるのは禁止で、対象が絞れない時はエラーハンドリングのとおり列挙して停止する
2. 対象 issue で次の 3 つを見る。これ以外は編集しない（その更新で `/lw-update-issue` の手順が書く 🪣 経緯を除く）
   - ☔ TODO: 今セッションで完了した項目を `[x]` にする。この区切りの `- [ ] /lw-commit` 行も含む。区切りの作業行がまだ残っている時の commit は途中の commit なので、終端の `/lw-commit` 行は `[ ]` のまま残す（区切りの終わりは `.claude/rules/issue.md`「いつ書くか」が定める）
   - 💧 進行中 / 🌂 中断点: 今セッションの作業を反映しているか。未反映なら `/lw-update-issue` の手順に従って更新する。従うのはステップ 1〜7 までで、page には書かない（状態遷移は下の 3 が行い、報告は完了報告に含める）
   - 状態遷移: `$ARGUMENTS` に `--fixed` / `--faded`（または同義の自然文）があれば実行する。無ければしない
3. 状態遷移を指示されていれば、`.claude/rules/issue.md`「FIXED / FADED 化時の終端形」に従って 4 セクションを書き換えてから `git mv` する。書き戻しの要否はここで判断しない（冒頭のとおり）
   - `find 00_issues/ -name "<name>.md"` で対象の現在のパスを取る（タイトルは全体で一意なので 1 件に決まる）。移動元を `00_issues/<name>.md` と決め打ちしない。FADED はどの状態からでも遷移でき、対象が `.10_todo/` / `.00_icebox/` にいることがある
   - FIXED → `git mv <find の出力> 00_issues/.90_fixed/`
   - FADED → `git mv <find の出力> 00_issues/.99_faded/`
   - mv したら `node .claude/skills/lw-update-issue/scripts/touched-pages.mjs <name>` で触った page を列挙し、追加行数（出力の 1 列目）が 100 行以上の page を完了報告に出す。🪣 に「[[<page>]] の見直し」の行があり、追加行数がその行と同じ page は除く。前段の `/lw-update-issue` が閉じた issue は、そちらで報告済みなので列挙しない
4. `git status --short 00_issues/ | grep -E "\.(90_fixed|99_faded)/"` で、この commit 範囲で閉じられた issue を拾う。前段の `/lw-update-issue --fixed` が mv したものと、この実行の 3 で mv したものが両方出る（`git mv` なら `R` 行、手動 `mv` なら `??` 行）。そのうえで状態が確定しているものを `1_issues.md` / `2_done.md` に転記する
   - TODO を全 `[x]` にした（全完了）→ `1_issues.md` の対応行も `[x]` に
   - FIXED 化した（`.90_fixed/` に出た）→ `1_issues.md` から該当行を削除 + `2_done.md` FIXED セクションに追記
   - FADED 化した（`.99_faded/` に出た）→ `1_issues.md` から該当行を削除 + `2_done.md` FADED セクションに追記
   - 削除で子の無くなった親の行（project / subproject / 中間の段の行）は、一緒に削除する。見出しは残す

関連 issue が無ければ次へ進む。

指示が無いのに FIXED / FADED 化しない。
閉じてよいと判断した時は、ユーザーに確認するところで止める（`.claude/rules/issue.md`「ユーザー確認」セクション）。

### 2. index を更新して git add

`30_wiki/` / `40_project/` の page 増減 / rename があれば `index.md` を更新する。
記入の具体は `.claude/rules/index-board.md` が正本。

そのうえで `git status` で対象を確認し、関連ファイルを明示列挙して `git add` する。
`git add -A` / `git add .` は使わない（無関係な未追跡ファイルを巻き込まないため）。
mv 済みの issue は新パスだけを列挙する。`git mv` が旧新の両方を staged にしているので、旧パスを足すと `pathspec did not match any files` で落ちる（前段の `/lw-update-issue --fixed` が mv した場合も同じ）。
staged のファイルに、`[[link]]` で書くべき参照がパスで書かれていたら（`30_wiki/Foo.md` 等。`.claude/CLAUDE.md`「文書規約」が挙げる例外は除く）、commit の前にユーザーに伝える。page の修正は本 skill の範囲外。
確かめは staged のファイルごとに 1 回ずつ `grep -nE "(00_issues|20_library|30_wiki|40_project|50_feedback)/[^ ]+\.md" <ファイル>` で行う。
このステップは自走してよい。

### 3. commit

`type(project)` 形式で message を生成して `git commit` する。
`/lw-commit` の起動を commit の指示として受け、commit の前に確認を挟まない（`Bash(git commit:*)` は `allowed-tools` に入れてある）。

commit の実行中に pre-commit hook の `format` ジョブが prettier をかけ、整形結果を staged に戻す。
ステップ 2 で add した内容と実際に commit される内容が format 分ずれるが、format 差分だけなら止めずに通す。

message は `.claude/CLAUDE.md`「Git」セクションの形式で、本文も日本語で書く。
`Co-Authored-By:` 等の trailer は書かない（根拠は設計書「trailer を付けない」セクション）。

commit 後、3 ステップの結果を 1 行にまとめて完了報告を 1 回出す（例: 「issue 最新化: 済み / index: 更新 / commit: `<hash>` `<message>`」）。

その下に、次のうち当てはまる行だけを足す。

```text
書いていないもの: <候補> — <page に書いていない理由と、書き先の案>。🪣: <書いた / 書かない理由>
落としたもの: <候補> — <理由>
該当なし: <候補が無かった分類>
増えた page: [[<page>]]（+<行数> 行）。構成を見直すなら `/lw-update-issue --tidy <page>`
会話の途中で要約が入ったため、それより前の分は要約に残ったものしか拾えていない
```

「増えた page」以外の行は、ステップ 1 で未反映の issue を更新した時だけ出る。
どの候補を出すかは `/lw-update-issue` の SKILL.md「起動せずに Read して使う時」が持つ。
「増えた page」は、ステップ 1 の手順 3 で閉じた時だけ出る。

## エラーハンドリング

| ケース                                | 方針                                                                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| commit 対象なし                       | 「commit 対象がありません」と報告して停止（空 commit しない）                                                                              |
| issue が未反映で手順も context に無い | `.claude/skills/lw-update-issue/SKILL.md` を Read して手順を得る（推測で補わない、止まらない）                                             |
| 対象 issue が複数あって絞れない       | 候補を列挙してユーザーに選択を促す。状態遷移の指示がある場合は特に、推定で閉じない                                                         |
| `git mv` が not under version control | 起票直後の issue はまだ追跡されていない。`git add <path>` してから `git mv` を再実行する                                                   |
| `git add` が pathspec did not match   | mv 済みの issue の旧パスを列挙している。旧パスを外して新パスだけで再実行する                                                               |
| `touched-pages.mjs` が失敗する        | ワークスペースの根で実行しているかを確かめて 1 回だけやり直す。それでも失敗したら列挙を飛ばし、理由を完了報告に出す。commit は止めない     |
| markdownlint エラー（commit 時 hook） | hook が commit を止める。対象が冒頭の触ってよい範囲なら修正 → 再 add → 再 commit。それ以外のファイルならエラー箇所を提示してユーザーに渡す |

リトライ / 自動回復は持たない（ユーザー投げで十分）。
