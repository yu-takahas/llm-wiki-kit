---
type: synthesis
tags: [claude-code, worktree, parallel-session, git, operations]
sources:
  - "[[git-worktree]]"
  - https://code.claude.com/docs/en/worktrees
  - conversation
created: 2026-05-30
updated: 2026-12-28
---

# Claude-Code並列セッション運用

[[git-worktree]] の上に Claude Code が提供する worktree 機能と、それを使って複数 session を物理的にぶつけずに並走させる運用。
狙いは編集ファイルが衝突しないこと、すなわち各 session に独立した作業ツリーを与えること。
[[Claude-Code-Agent-Teams]] が「1 つの作業ツリーを lead + teammates が共有して協調」する並列モデルなのに対し、worktree は「作業ツリーそのものをレーンごとに分ける」並列モデルで、両者は競合点の出方が逆になる。

## Claude Code の worktree 機能

`claude --worktree <name>`（`-w`）で worktree を自動生成し、隔離 session を立てる。
名前を省くと自動生成される（例: `bright-running-fox`）。
デフォルト配置は `.claude/worktrees/<name>/`、ブランチ名は `worktree-<name>`。
初回利用前に通常の `claude` を一度起動して workspace trust dialog を通す必要がある。

base branch は既定で `origin/HEAD`（remote の default branch）。
remote 未設定または fetch 失敗時はローカル `HEAD` にフォールバックする。
ローカル `HEAD` を常に base にするには `settings.json` の `worktree.baseRef` を `"head"` にする（取りうる値は `"fresh"` / `"head"` の 2 値のみ、任意の git ref は指定不可）。
PR から切る場合は `claude --worktree "#1234"` で `origin` から `pull/1234/head` を fetch し `.claude/worktrees/pr-1234` に配置する。

worktree は fresh checkout なので untracked / gitignored ファイル（`.env` 等）は持ち込まれない。
プロジェクト root に `.worktreeinclude` を置くと、`.gitignore` syntax にマッチしかつ gitignored なファイルだけが新規 worktree にコピーされる（tracked ファイルは複製しない）。
非 git VCS（SVN / Perforce / Mercurial 等）には `WorktreeCreate` / `WorktreeRemove` hook で対応するが、この経路では `.worktreeinclude` は処理されないのでファイルコピーは hook 内で実装する。

### subagent isolation

会話中に「use worktrees for your agents」と頼むか、custom subagent の frontmatter に `isolation: worktree` を付けると、subagent ごとに一時 worktree が作られる（[[Sub-Agent]]）。
変更がなければ subagent 終了時に自動削除される。

### 隔離 session で拒否される Bash

worktree に隔離された session では、Bash のコマンドが worktree の外の git を操作しないことを確かめられないと、実行前に拒否される。
python は実行時に組み立てたプログラムを渡せるので、次の形が拒否された。

- python と別のコマンドを `&&` でつなぎ、スクリプトのパスをシェル変数で渡す形
- brace 展開（`{a,b}.png`）と `&&` を組み合わせた形

`cp` と `python3` を別々の Bash 呼び出しに分け、スクリプトを絶対パスで直接渡すと通る。
worktree の外（scratchpad 等）に `cd` してから実行した場合は、`&&` でつないでも通った。
一方で、scratchpad に `cd` してヒアドキュメントでファイルを書き、`&&` で続けて実行する形は拒否された。ファイルは Write で書き、実行は別の Bash 呼び出しにすると通る。
隔離された session から立てた subagent にも同じ検査がかかり、`&&` でつないだコマンドが拒否された。subagent への指示には「1 呼び出し 1 コマンドで打つ」と書いておく。
どこまでが拒否の条件かの境界は未確認。

本体の checkout を対象にする git は、`cd <本体> && git …` でも `git -C <本体> …` でも拒否された。
ユーザーが `!` を付けて打った同じコマンドにも、同じ検査がかかって拒否された。
worktree の中から本体のブランチを読むだけのコマンド（`git log main` / `git show main:<path>` / `git merge-tree --write-tree main HEAD`）は通る。
統合先への merge は、隔離されていない別のターミナルで打つか、session を worktree から出してから打つ。
会話の途中で `EnterWorktree` を使って入った worktree なら、`ExitWorktree` を `keep` で呼ぶと、worktree とブランチを残したまま元のディレクトリに戻る。
戻った後は、同じ session から本体の git を操作できた。

add-dir で足した別のリポジトリを対象にする git は、`git -C <別リポジトリ> …` を 1 呼び出しに 1 コマンドで打つと通った（`status` / `diff` / `worktree add` / `apply` / `restore`）。
同じ git を `cd` やほかのコマンドと 1 行につないだ形は、検査で確かめきれないとして拒否された。
別のリポジトリにも worktree を切って作業できるので、kit のような別リポジトリの変更も本体の作業ツリーを汚さずに進められる。

### 途中で worktree に移っても、skill は始めた場所の版が動く

本体で始めて途中から worktree に移った session で project の skill を起動すると、worktree でなく本体の `SKILL.md` が読み込まれた（2 つの session で確認）。
worktree で直している skill を試すには、本体に取り込んでから起動する。
どの版が動いたかは、skill の冒頭に出る `Base directory` のパスで分かる。
worktree で始めた session で worktree の版が読み込まれるかは未確認。

### cleanup の挙動

- 変更なし & untracked なし & 新規 commit なし → 自動削除
- 名前付き session は確認 prompt
- 変更あり → 残すか削除するか確認
- `-p`（非対話実行）+ `--worktree` → 自動 cleanup されない。`git worktree remove` で手動削除

クラッシュや中断で orphan 化した subagent worktree は `cleanupPeriodDays` 経過後に sweep される（変更なし条件）。
`--worktree` で作った named worktree はこの sweep の対象外。
依存関係のインストール（`npm install` / `bun install` / venv 作成等）は worktree ごとに必要になる。

## subagent の報告と終了が届かないことがある

名前付き subagent を Task ツールで立てて作業させる運用では、完了報告と終了要求の両方が素通りすることがある。

- 作業を終えた subagent が報告を返さず、idle 通知だけを出す。指示書に「必ず指定フォーマットで報告を返す」と明記しても改善しない
- `shutdown_request` を送っても応答せず idle 通知が続く。`shutdown_response` を `approve: true` で返すよう明示すると通る
- 催促すると、新しい指示への応答ではなく前回と同じ報告をそのまま再送することがある。再送を「作業した証拠」と読むと、指示が届いていない事実を見落とす

対処:

- idle 通知を受けたら催促で待つより、`git diff` と全テスト実行で成果を直接検証する方が速い。report を待つ設計に依存しない
- 検証は lead 側でやる前提にする。subagent の自己申告（テストが通った等）は証拠として扱わず、コマンドと exit code を lead が再取得する
- 再送を受けたら、指示した変更がファイルに入っているかを直接確認する。報告の有無と作業の有無は独立に判定する

## lead と subagent が同じ作業ツリーを同時に触らない

作業ツリーを共有する並列モデルでは、subagent が稼働している間に lead が同じツリーへ手を出すと結果が汚染される。
報告が返らない subagent に痺れを切らした lead が「自分でやった方が速い」と踏み込む形で起きやすい。

起きること:

- 編集の衝突。lead が編集した直後に subagent が同じファイルを書き換え、どちらの意図とも違う状態になる。編集ツールが「ファイルがディスク上で変更されている」と警告してくれるとは限らない
- 検証結果の汚染。lead と subagent が同時に検証コマンドを走らせると、専有資源（待ち受けポート、ビルド成果物のディレクトリ、テスト用データベース）を奪い合って失敗する。症状はコードの不具合と区別が付かず、原因究明に時間を取られる

対処:

- subagent が稼働中は、lead 側で同じ作業ツリーの検証コマンドを走らせない。成果の確認は読み取り専用の操作にとどめる
- lead が直接編集すると決めたら、その前に subagent を終了させる。「終わったはずだから大丈夫」で並走させない
- 検証コマンドが専有資源を使うかを事前に把握しておく。使うなら、それ自体が並列実行できない直列区間になる

## 並列運用の指針

[[git-worktree]] 一般の指針（モジュール単位で切る / rebase / session 境界 commit / 並列数 2-4）に加え、Claude Code 特有の運用:

- `.claude/worktrees/` を `.gitignore` に追記し、メイン checkout 側で worktree 内ファイルが untracked として見えないようにする。
- レビュー session の heartbeat: 並列で走らせる時、定期的に `git fetch --all` を打って sibling worktree の新規 commit を引き込む session を別建てすると、相互参照のずれが減る。

## llm-wiki での適用

並列レーンで本当に競合するのは「両レーンが書く同じファイル」だけ。
SSOT ファイルの衝突耐性は性質によって分かれる。

- `index.md`: 両レーンが同じ箇所に行を足すと衝突するので、統合（rebase / merge）時に手で見る。
- wiki page 本体 / `issue.md`: 意味的衝突になり自動マージ不可。同じ page を 2 レーンに触らせないレーン設計で守る側。

レーン分けの判定軸はファイル衝突だけでなくユーザーの認知負荷も入れる。
毛色の近い作業（例: skill ドキュメント現役化と worktree 運用試運転のような「運用メタ」同士）を並列にすると、ファイルが分かれていてもユーザーの頭の中で混線し、同じ SSOT を両レーンが触る事故も起きやすい。
意味的に遠い作業同士を並列に置く。

本体の作業ツリーで、merge が触るファイルに別の session の commit していない変更が残っていると、merge は `Your local changes to the following files would be overwritten by merge` で止まる。
本体の未 commit を stash してから merge し、pop で戻すと通る。
worktree は `HEAD` から fresh checkout されるので、untracked / 未 commit の素材（`/lw-render` 対象の raw 等）は worktree に来ない。
並列レーンに渡したい変更は先に commit してから worktree を切る。
本体で書いた未 commit の変更を既にある worktree へ移す時は、worktree を `git merge --ff-only <統合先>` で本体の commit にそろえてから、対象のファイルを指定した `git diff` の出力を `git apply` で当て、未追跡のファイルは `cp` する。
両方の中身が一致したのを `cmp` で確かめてから本体側を戻すと、別の session の変更を巻き込まずに移せた。
依存物コピーの観点では llm-wiki は `.env` 等の untracked 設定が薄く、`.worktreeinclude` の活用余地は少ない。

統合後の後片付けは `git worktree remove` で行う（llm-wiki は merge commit で統合する。PR 単位の区切りが log に残る）。

## 関連

- [[git-worktree]] — 土台となる git 機構
- [[Sub-Agent]] — `isolation: worktree` で同じ機構を subagent ごとに使う
- [[Claude-Code-Agent-Teams]] — 作業ツリー共有型の並列モデル（worktree とは競合点の出方が逆）
- [[Agent-Teams運用パターン]] — 共有型並列を回すときの実践パターン
