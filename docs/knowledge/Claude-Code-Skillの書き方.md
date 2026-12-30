---
type: concept
tags: [claude-code, skill, SKILL.md, best-practice]
sources:
  - https://code.claude.com/docs/en/skills
  - https://code.claude.com/docs/en/permission-modes
  - https://code.claude.com/docs/en/permissions
  - https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
  - "[[探索・活用ジレンマ]]"
  - https://platform.claude.com/docs/ja/build-with-claude/prompt-engineering/prompting-claude-opus-5
  - https://platform.claude.com/docs/ja/build-with-claude/prompt-engineering/claude-prompting-best-practices
  - "[[ハーネスの刈り込み]]"
  - https://code.claude.com/docs/en/permissions
  - https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md
  - https://code.claude.com/docs/en/tools-reference
  - https://github.com/anthropics/claude-code/issues/52121#issuecomment-5305265243
created: 2026-02-11
updated: 2026-12-31
---

# Claude Code Skill の書き方

Claude Code のカスタム skill（SKILL.md）作成のベストプラクティス。
skill のロードタイミングや CLAUDE.md / rules との使い分けは [[Claude-Codeのメモリ階層]]、この page は skill の責務設計、配置と権限、SKILL.md 内部の書き方を扱う。

## 責務分割は探索 vs 活用で判定する

[[探索・活用ジレンマ]] が示すとおり、LLM は既定で活用（greedy）を選びやすい。
この偏りを、skill の責務を分けるかどうかの判定基準に使う。
1 skill に探索の所作（棚卸し / 候補列挙 / 既存一巡走査 / リファクタ要否判断）と活用の所作（候補を 1 つに決めて実行する）を同居させると、活用に引かれて探索の所作が「該当なし」で終わる（exploration collapse と同型）。

判定: 1 skill の責務に探索と活用が両方入っていたら分割する。

- 新規 skill 設計時のトリガー: 「やること多すぎ」と感じたら、探索フェーズと活用フェーズが両方含まれていないかを問い、含まれていれば分割をユーザーに提案する
- 既存 skill のリファクタ時も同じ基準で「分けたほうがよくないか」と提案する
- 事例: `/lw-commit`（活用）に「ちゃんと反映やりきったか」「リファクタ要否」（探索）を同居させたところ、探索側が毎回「該当なし」で終わった → `/lw-retro` を別 skill に分離して解消（その後、書き戻しを作業中のその場で行う運用に移り、`/lw-retro` は廃止した）
- 例外: 探索 → 活用が必ず連続発火し結果を直接消費するケース（review → fix の [[Self-Refine]] 型）は、1 skill 内で見出し分離（`## 探索` / `## 活用`）+ 引数 flag による mode 切替（`--fix` 等）で代替可。
  連続発火しないなら、分割せず、活用側の記述を skill から外す（修正しない skill が fix の話を持つ必要はない）

## 自由度を task に合わせる

指示の具体度は、対象の壊れやすさとばらつきで決める。

| 自由度 | 書き方                               | 使う場面                                            |
| ------ | ------------------------------------ | --------------------------------------------------- |
| 高     | 文章での指示                         | 複数のやり方が成立する / 判断が文脈に依存する       |
| 中     | 疑似コードやパラメータ付きスクリプト | 推奨パターンがある / ある程度のばらつきは許容できる |
| 低     | 具体的なスクリプト、パラメータは最小 | 操作が壊れやすい / 一貫性が要る / 手順が固定        |

公式の比喩は「崖に挟まれた細い橋」と「障害物のない野原」。
橋なら安全な道は 1 つしかないので、具体的なガードレールと正確な手順を与える（順序が決まっている DB マイグレーションのようなもの）。
野原なら多くの道が成功に通じるので、方向だけ示してモデルに任せる（文脈が最適解を決めるコードレビューのようなもの）。

kit の skill もこの軸で分かれる。
`lw-commit` の Process は低自由度（実行するコマンドをリテラルで書く）、`lw-doc-review` の観点は高自由度（何を見るかだけ示す）。
新しい skill を設計する時に、どちらへ寄せるかを先に決める。

## 評価を先に作る

公式の推奨は、詳しい手順を書く前に評価を作ること。
順序は「skill 無しで代表タスクを実行して失敗を記録する → その失敗を再現する評価を 3 つ作る → 基準値を測る → 評価を通る最小限の指示を書く → 反復する」。

想像した要件ではなく実際に起きた失敗から書き始めるので、使われない記述が減る。

試運転で見つかった失敗から skill を直すのも、実際の失敗から書く点は同じだが、こちらは skill を書いた後の改善サイクルにあたる。
書く前の段階に評価を置くと、最初から短く書ける。
後から直す時も、失敗への反論を表にして足すのでなく、その失敗を再現する入力で直した版を確かめる（表を足す形は「手順省略を仕組みで防ぐ」セクションが外す対象にしている）。

## 基本構造

skill 名はディレクトリ名で決まる。
ディレクトリ内に SKILL.md を配置する。
単体の .md ファイルは認識されない。

```text
my-skill/
├── SKILL.md           # メイン
├── reference.md       # 詳細（必要時のみ load）
├── examples.md
└── scripts/
    └── helper.py      # 実行スクリプト、context に入らない
```

参照は 1 段階まで（SKILL.md → reference.md）。
ネストすると、Claude が `head -100` のようなコマンドで部分的にプレビューして全文を読まないことがあり、情報が欠ける。

100 行を超える reference ファイルには冒頭に目次を置く。
部分読みされた場合でも、何が書いてあるかの全体像は見える。

何を SKILL.md に残して何を別ファイルへ逃がすかの判断基準は [[Progressive-Disclosure]]「何を分離するか」セクション。

## 命名

`name` の制約は 64 文字以内、小文字英数とハイフンのみ、XML タグ不可、予約語（`anthropic` / `claude`）不可。

公式が勧めるのは動名詞形（`processing-pdfs` / `analyzing-spreadsheets`）で、その skill が何をする活動なのかが名前で分かる。
名詞句（`pdf-processing`）や動詞形（`process-pdfs`）も許容される。
避けるのは曖昧な名前（`helper` / `utils` / `tools`）と広すぎる名前（`documents` / `data` / `files`）。

kit は `lw-` prefix で統一し、名前の形は動詞形（`lw-render` / `lw-commit`）と名詞句（`lw-doc-review` / `lw-code-review`）が混在する。
prefix は bundled skill との衝突回避も兼ねる（「配置場所」セクション参照）。

## 配置場所

| 場所       | path                               | 適用範囲         |
| ---------- | ---------------------------------- | ---------------- |
| Enterprise | managed settings                   | 組織全体         |
| Personal   | `~/.claude/skills/<name>/SKILL.md` | 全プロジェクト   |
| Project    | `.claude/skills/<name>/SKILL.md`   | そのプロジェクト |
| Plugin     | `<plugin>/skills/<name>/SKILL.md`  | プラグイン有効時 |

同名衝突の解決順は enterprise > personal > project。
Claude Code が予約している名前（`ship` / `steward` 等）を除き、どのレベルに置いた skill も、同名の bundled skill を上書きする（project の `.claude/skills/code-review/` は bundled の `/code-review` を置き換える）。
plugin skill は `plugin-name:skill-name` の名前空間を持つので他のレベルとは衝突しない。
`.claude/commands/` のファイルも同じ扱いで、skill と command が同名なら skill が優先される。

Claude Code は `/doctor` / `/code-review` / `/debug` / `/loop` / `/batch` 等を bundled skill として配布している。
`disableBundledSkills` で一括無効にできる（`/doctor` だけは残る）。

prefix を付けておけば衝突自体が起きない（llm-wiki では `lw-` prefix を採用）。

## frontmatter

全フィールドが optional だが `description` は推奨。

```yaml
---
name: my-skill                 # 表示名（省略時はディレクトリ名）
description: ...               # 推奨、Claude が自動起動を判断
when_to_use: ...               # 起動条件を補足、description に付加される

disable-model-invocation: true # Claude の自動呼び出しを禁止（手動のみ）
user-invocable: false          # ユーザーの /name 起動を禁止

allowed-tools: [Read, Edit]    # 起動中、確認なしで使えるツール
context: fork                  # 指定時のみ独立 context、省略で inline
agent: Explore                 # context: fork 時の subagent タイプ
model: sonnet                  # /model が受け付ける値 | inherit
effort: high                   # low | medium | high | xhigh | max（モデルによる）
shell: bash                    # bash | powershell

argument-hint: "[filename]"    # autocomplete ヒント
arguments: [arg1, arg2]        # 名前付き引数

paths: "src/**, tests/**"      # glob、該当ファイル編集時のみ自動起動候補
hooks: ...                     # skill 固有 hook
---
```

## description のコツ

次は自動起動する skill の description に当てはまる。
`disable-model-invocation: true` の skill は description が context に載らないので、英語化も三人称も要らない（「呼び出し制御」セクション）。

- 三人称（third person）で書く（`I can help...` / `You can use...` は NG）
  - 何をするかを表す三人称単数の動詞で始める（`Explains` / `Renders` / `Validates`）
  - `Use when ...` 単体は命令形で三人称の視点を満たさないため、何をするかの説明と組み合わせる
- `description` 単体は 1,024 文字以内。
  frontmatter のバリデーション上限で、超えると通らない
- `description` + `when_to_use` の合算にはこれとは別の上限があり、skill 一覧で切り詰められる（数値と設定キーは「コンテキスト消費」セクション）。
  上限が 2 種類あるので混同しない
- 英語で書く（context 効率）
- ユーザーが言いそうなフレーズを含める

### third person の根拠

公式 [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) は明示的に "Always write in third person" を要求している。

> The description is injected into the system prompt, and inconsistent point-of-view can cause discovery problems.

description はシステムプロンプトに注入されるので、視点が揺れると Claude の自動起動の判断（discovery）を誤らせる。
1 文目で「何をするか」、2 文目で「いつ起動するか」を分けるのが安定した形。

### 良い例

```yaml
description: Explains code with visual diagrams and analogies. Use when explaining how code works, teaching about a codebase, or when the user asks "how does this work?"
description: Renders a raw source into the llm-wiki. Triggers when the user adds a new raw source and needs it propagated as 5-10 wiki pages.
```

### 悪い例

- `description: Code helper tool` — 何をするか不明
- `description: I can help you with X` — 一人称
- `description: You can use this to X` — 二人称
- `description: Use when adding X` — 命令形のみ、何をするかの説明と組み合わせるべき

### コンテキスト消費

description は毎回 system prompt に積まれる。

```text
全 skill 合計の予算 = context window の 1%（skillListingBudgetFraction、環境変数 SLASH_COMMAND_TOOL_CHAR_BUDGET で変更可）
1 skill の表示上限 = 1,536 文字（description + when_to_use 合算、予算とは別、skillListingMaxDescChars で変更可）
```

一覧には skill 名が常に全件載る。
予算を超えると、呼び出しの少ない skill から description が落ち、よく使う skill は全文が残る。
`skillOverrides` で `"name-only"` にした skill は、description なしで載る。

## 呼び出し制御

| 設定                             | Claude 自動 | ユーザー `/name` | description が context に入る |
| -------------------------------- | ----------- | ---------------- | ----------------------------- |
| デフォルト                       | Yes         | Yes              | Yes                           |
| `disable-model-invocation: true` | No          | Yes              | No（軽量化）                  |
| `user-invocable: false`          | Yes         | No               | Yes                           |

`disable-model-invocation: true` は deploy / commit 等タイミングを自分で制御したい操作に使う。
副次効果で description も context に入らなくなり軽量化される。
context に積まれない以上、description を英語化する実利もない。
日本語記述で十分。

## allowed-tools

`allowed-tools` は、skill の起動中に確認なしで使えるツールの事前許可で、使えるツールを制限するものではない。
許可は、skill を起動したターンが終わり、ユーザーが次の発言をした時点で切れる（公式の skills の文書）。
骨子を見せて返事を待つような skill で、返事の後に使うコマンドは、`settings.json` の `permissions.allow` に置く。
列挙しなかったツールも、permission settings に従って呼べる。
列挙から外しても、確認が出るのは permission mode が確認を出す設定の時だけになる。
auto mode では、allow / ask / deny の規則に当たらないコマンドを分類器が判定し、通常の `git commit` のような操作は確認なしで通る。
確認を必ず出したいコマンドは settings の `permissions.ask` に置く。
ask の規則は書いた形にしか一致しない（`git -C <パス> commit` は `Bash(git commit *)` に一致しない）。
使わせたくないツールは `disallowed-tools` か settings の deny で外す。
列挙は必要なツールだけにする（許可が広いほど、確認なしで通る操作が増える）。

```yaml
allowed-tools: [Read, Glob, "Bash(find:*)", "Bash(grep:*)"]  # 読み取り走査
allowed-tools: [WebFetch, WebSearch, Write, Read]            # Web 調査
allowed-tools: ["Bash(gh:*)"]                                # GitHub CLI のみ
```

1 行目で `Grep` / `Glob` だけに頼らない理由は「走査は find / grep を前提に書く」セクション。

Bash はパターンで範囲を絞れる（`Bash(npm:*)` / `Bash(git commit:*)`）。
パターンはコマンド全体と照合し、`*` は任意の文字列に一致する（先頭・途中にも置ける）。

サブコマンドより前に `*` を置いた形（`Bash(git -C * status *)` 等）は避ける。
その `*` は `-c` のようなオプションにも一致し、git に任意のプログラムを実行させる形まで確認なしに通る（起動時にも警告が出る）。
対象のリポジトリを `-C` で指す git は、パターンでは読み取り系に絞れないので許可に入れず、実行のたびに確認を出してユーザーが内容を見る。

`Bash(find:*)` を許可しても、`-exec` / `-delete` を含む形は確認なしには通らない（許可のパターンがこの形を覆わない）。
クォートしていない glob を `find` / `grep` に渡すと、glob が書き換え系のフラグに展開されうるので確認が出る。

許可はコマンド単位で照合される。
`;` / `&&` / `|` でつないだ形は、つないだ部分のすべてが許可に当たらないと確認が出る。
`for` の繰り返しや `$(…)` の埋め込みは部分に分解されず、確認が出る。
手順には「1 回の呼び出しに 1 コマンド」と、打つコマンドの形そのものを書く。
形を示さないと、実行時にモデルがつないだ形を書いて確認が多発する。

### 走査は find / grep を前提に書く

skill の走査手順は `Bash(find:*)` / `Bash(grep:*)` を前提に書く。
`find` には件数の上限が無く、`ls` の既定出力に出ない dot ディレクトリ配下も拾う。
`allowed-tools` に `Glob` を併記してよいが、それだけに依存する手順は書かない。

理由は 2 つある。
以下のうち版を添えていない挙動は 2.1.267 で確認したもの。

1 つは、macOS / Linux / WSL の native build（単体バイナリで配布される版。npm 配布版と対）で `Glob` と `Grep` がツール一覧に無いこと。
Claude Code 2.1.117 で埋め込みの `bfs` / `ugrep` に置き換えられ、`Bash` の `find` / `grep` がシェル関数経由でそれらを呼ぶようになった。
シェル関数は `-S dfs`（深さ優先）や `--ignore-files`（`.gitignore` を守る）等の既定フラグを足すので、素の `find` / `grep` と完全に同じ挙動ではない。
不具合ではなく仕様なので、将来の版で戻る前提の手順は書かない。
自分の環境がどちらの build かは、ツール一覧に `Glob` が出るかで判定できる。

もう 1 つは、`Glob` が使える環境でも結果が更新時刻の古い順に並んで先頭 100 件で打ち切られること。
古いファイルが多いディレクトリを走査対象に含めると、新しいファイルが出力から消える。
重複確認のように網羅が要る用途では取りこぼす。

skill の `allowed-tools` や `settings.json` の `permissions.allow` に書いても `Glob` は戻らない。
戻す手段は起動オプションのほか、`Bash` を deny する、subagent の `tools` に `Glob` を入れて `Bash` を外す、がある（公式の tools-reference）。
`claude --allowedTools Glob` と書くと `Glob` と `Grep` の両方が戻り、`Bash` の permit prompt は従来どおり。
`claude --tools Grep Glob Bash Read ...`（2.1.162 以降）は列挙しなかった組み込みツールを外す（MCP ツールは残る）ので、`Glob` を戻すだけなら `--allowedTools` を使う。

## Permissions

意味はパターンをどの配列に置くかで決まる。

```json
{
  "permissions": {
    "allow": ["Skill(commit)", "Skill(review-pr *)"],
    "deny": ["Skill(deploy *)"]
  }
}
```

`deny` に `Skill` だけを置くと全 skill が無効になる。
`*` は前方一致に使える（`Skill(review-pr *)`）。

## context: fork

`context: fork` で会話履歴にアクセスしない独立 context で skill を実行する。
fork は ToolUse 扱いで [[ReAct]] ループが 1 回余計に回る。
設定・Fork モード（フィーチャーフラグ）・Sub Agent との関係は [[context-fork]] 参照。

## 文字列置換

skill 本文中で使える変数は次のとおり（`utils/argumentSubstitution.ts` の順序）。

```text
1. $arg_name           ← arguments: [arg_name] で定義した名前
2. $ARGUMENTS[0]       ← 0 ベース index
3. $0 / $1             ← $ARGUMENTS[N] のショート
4. $ARGUMENTS          ← 全引数文字列
5. ${CLAUDE_SKILL_DIR} ← skill のディレクトリパス
   ${CLAUDE_SESSION_ID}
6. !`command`          ← Dynamic Context Injection（後述）
```

名前付き引数は純粋な数字を名前にできない（`$0` 等のショートと衝突）。

### 本文に `$N` を含むスクリプトを直書きしない

置換は skill 本文全体に走るため、awk / bash のコード例に含まれる `$` が置換に当たると、スクリプトが壊れた状態で本文が展開される。
壊れる条件は 2 つある（公式の skills の文書）。

- 引数を付けて起動すると、その位置に引数がある `$N` が引数の値に置き換わる（`$2` に対応する引数が無ければ、`$2` はそのまま残る）
- `arguments` で宣言した名前と同じ `$name` は、引数が無いと空文字になる

`$ARGUMENTS` も同じく置き換わる。
`$NF` / `$(command)` / `$'\t'` はどの変数にも一致しないので残る。

対策: スクリプトは `scripts/` 配下の補助ファイルに置き、本文からは `bash ${CLAUDE_SKILL_DIR}/scripts/<name>.sh` で参照する（補助ファイルは置換対象外）。
本文に短く書くだけなら、`\$1` のようにバックスラッシュで `$` をエスケープできる（`${CLAUDE_*}` には効かない）。

## Dynamic Context Injection

SKILL.md 本文中の `` !`command` `` を skill 起動前にシェル実行し、出力を本文に注入する機能。
Claude が実行するのではなく前処理。
MCP server 経由の skill では無効化される（local skill のみ機能）。
構文・例・使い分けは [[Dynamic-Context-Injection]] 参照。

## 本文の推奨構造

```markdown
# Skill Title

## Inputs
- `$arg_name`: 入力の説明

## Goal
明確な目的の記述

## Steps

### 1. ステップ名
やること。

Success criteria: このステップ完了の基準
Rules: 守るべきルール
```

## 本文の書き方

### 簡潔さ

SKILL.md にハードなサイズ制限はないが、起動時に全文が context に積まれる。
各情報について「Claude はこれを知っているか」「このトークンコストに見合うか」を問う。

良い例（~50 token）:

````markdown
## PDF テキスト抽出
pdfplumber を使用:
```python
import pdfplumber
with pdfplumber.open("file.pdf") as pdf:
    text = pdf.pages[0].extract_text()
```
````

悪い例（~150 token）: 「PDF とは Portable Document Format の略で...」← Claude は知っている。

### 時間依存の情報を書かない

「2025 年 8 月より前なら旧 API を使う」のような書き方をしない。
時間が経つと誤りになり、しかも誤りだと気づかれにくい。

現行の手順だけを本文に書き、過去の方式が要るなら「旧方式」の節に隔離する。
折りたたみ（`<details>`）に入れれば、履歴を残しつつ本文は現行だけになる。

### 選択肢を並べすぎない

複数のやり方を並べるとモデルが迷う。
既定を 1 つ示し、必要なら例外だけ添える。

```text
NG: pypdf でも pdfplumber でも PyMuPDF でも pdf2image でもよい
OK: テキスト抽出には pdfplumber を使う。スキャン PDF で OCR が要る場合だけ pdf2image + pytesseract に切り替える
```

### 言語選択

| 部分        | 推奨言語  | 理由                                                                       |
| ----------- | --------- | -------------------------------------------------------------------------- |
| frontmatter | 英語      | 自動起動する skill の description のみ（「description のコツ」セクション） |
| 本体        | 日本語 OK | `language: japanese` 設定があれば問題なし                                  |

### 命令は断定的に

```text
NG: You might want to consider using the Read tool...
OK: Use the Read tool to read files. Do NOT use cat or head.
```

### 肯定形を既定にする

スタイルや挙動の誘導は肯定形で書く。
公式のプロンプティング指針は、してはいけないことではなくすべきことを伝えるよう勧めている。
望むコミュニケーションスタイルの肯定的な例は、何をしないかについての指示よりも効果的である傾向がある、という説明。

否定形を使うのは、破壊的操作や安全にかかわる禁止事項に限る。
その場合も理由を添える（理由があると、書いていない場面にも同じ判断が及ぶ）。

```text
Do not create documentation files unless explicitly requested.
```

公式が挙げる対比例は、省略記号を使うなと書くより、読み上げエンジンが発音できないので使わないと理由を書く方が守られる、という形。
禁止の字面だけ書くより、なぜそうしてほしいかを添える方が他の場面にも一般化する。

禁止であることと例外を持つことは両立する。
例外条件の書き方は「例外条件を `unless` で」セクション。

### 例外条件を `unless` で

禁止ルールだけだとモデルが過度に保守的になる。
指示に文字通り従うので、例外条件を書いておかないと必要な場面でも実行しない。

```text
Do not skip hooks unless the user explicitly requests it.
```

### 制約は具体的な操作を列挙

抽象的な「変更しないで」より、具体的な操作を並べる。

```text
IMPORTANT: This skill is read-only. Do not:
- Create new files
- Modify existing files
- Delete files
- Use redirect operators (>, >>, |)
```

禁止する操作は箇条書きで列挙し、強調は付けない（理由は「強調マーカー」セクション）。

### 強調マーカー

既定は普通の書き方にする。
公式のプロンプティング指針は、`CRITICAL: You MUST use this tool when...` を `Use this tool when...` に和らげるよう勧めている。
Opus 4.5 / 4.6 以降のモデルはシステムプロンプトに以前より強く反応するので、ツールや skill が呼ばれにくかった頃に足した強調が、必要以上の呼び出しを生む。

強調の代わりに理由を書く。
Claude は理由から一般化するので、`NEVER` を重ねるより「なぜそうしてほしいか」を 1 文添える方が、書いていない場面にも同じ判断が及ぶ。

強い禁止の語が残るのは、取り返しのつかない操作（削除・上書き・外部への送信）を止める場面だけ。
その場面でも、理由を添えた普通の文で足りないかを先に考える。
公式のサンプルプロンプトにも `NEVER` が残っており、語そのものが禁じられているわけではない。

トリガー条件と頻度指示には使わない。
「迷ったら使う」「デフォルトで使う」の型は、公式のプロンプティング指針が過剰トリガーを招くものとして名指ししている。
装飾バナー（`=== CRITICAL: ===`）も使わない。

### 出力量を制御する

SKILL.md は下限側（省略させない）の指示に偏りやすく、上限側の規定を置き忘れる。
Opus 5 は既定の応答が以前のモデルより長く、作業中のナレーションも増える。
effort を下げても目に見える応答は確実には短くならないので、量はプロンプトで明示的に指示する（[[Claude-effort]]「何を制御して、何を制御しないか」セクション）。

書く対象は 3 種類で、置き場が分かれる（層分けの根拠は [[プロンプト設計原則]]「出力量の上限を規定する」セクション）。

- 応答の簡潔さ — 主要な回答に分量を割き、前置きと留保を短くする（常時ロード層）
- 作業中のナレーション — 重要な発見と方向転換のときだけ更新する（常時ロード層）
- 成果物ドキュメントの長さ — 実質に見合う分量にし、詰め物をしない（SKILL.md）

SKILL.md が持つのは 3 つ目と、その skill 自身が出す報告の分量。
応答とナレーションを skill 単位で書くと、その skill を起動していない間は適用されない。

長い指示文では、末尾近くに短いリマインダーを置いて本文の指示と対にする。

出力を減らすことと、探索や走査を省略させないことは別の軸で扱う。
走査が行われるのは手順が対象を列挙しているからであって、「該当なしでも報告する」という個別報告ではない（個別報告は自己申告で、見た証拠にならない）。
量を減らすときは個別報告を消し、skill 全体の完了報告 1 回に寄せる。

削る対象は、ステップの完了を告げるだけの報告。
次のステップが入力として使う中間出力（候補リストの列挙など）は報告でなく手順の一部なので、該当なしを含めて残す。

### 完了時の出力形式を指定する

出力の形式と粒度を明示すると結果が安定する。

```text
When you complete the task, respond with a concise report covering
what was done and any key findings — the caller will relay this to
the user, so it only needs the essentials.
```

Claude Code 組み込みの Plan agent のシステムプロンプトは、末尾に必ず `### Critical Files for Implementation` + ファイルリストを出力させている。

ユーザーに判断を求める項目は、「あれば添える」でなく、無い時も「なし」と件数を出す形にする。
「あれば添える」だと、本当に無かったのか、途中で落ちたのかが報告から分からない。
`lw-update-issue` の `--tidy` では、subagent が挙げた食い違いが、報告に出ないまま落ちた。
走査した証拠として「該当なし」を書かせるのとは目的が違い、前の工程から渡された件数と突き合わせられるようにするための行にあたる。

### ツールの使い分けを明示する

使うツールを先に書き、置き換え対象を `instead of` で添える。

```text
- To read files use Read instead of cat, head, tail, or sed
- To edit files use Edit instead of sed or awk
- To search for files use find and grep through Bash instead of Glob or Grep
```

## 手順省略を仕組みで防ぐ

段取りを書く前に、その段取りが今のモデルにも要るかを問う。
agent は書かれた指示をよく守るので、要らなくなった段取りも毎回実行され、ステップとコストを使う。
指示の数や入力が増えるほど、個々の指示が守られなくなることも（2024〜2025 年のモデルで）測られている（[[ハーネスの刈り込み]]）。

要ると判断した手順は、言い直しを重ねるより、解釈の余地が残らない形に変える。

- 自然言語指示をコマンドリテラルに置き換える。
  範囲・対象を語で指定すると解釈で狭まる（「直下 + サブディレクトリ」→ 一部が漏れる）。
  実行するコマンドそのものを書けば解釈の余地がなくなる
- 規約に書くだけで済ませず、実行する場に行を立てる。「区切りごとに回す」と規約にあっても、issue の ☔ TODO に行が無ければ実行されない
- 参照先の名前でなく動作を渡す。「`wiki-style.md` を参照する」は開かれず、「`wiki-style.md` を開いてから一巡する」は実行される
- 順序が肝心な操作には、Claude が写して消していけるチェックリストを渡す（自由度を低くする場面、「自由度を task に合わせる」セクション）
- 層を分ける。
  SKILL.md のチェックリストは強制力を持たない（順番を忘れないための指針）。
  モデルが従わないと困る制約は、モデルの判断を経ずに強制される層（hooks、settings の deny、`disallowed-tools`）に置く

同じ指示を別の箇所（全体像・言い訳への反論の表・末尾の必須動作）に重ねて置くのは、古いモデルが手順を飛ばすのを防ぐための形で、今のモデルには使わない。
公式は繰り返しをやめ、指示を 1 箇所に置く方針を取っている。

## 参照を解決可能に保つ

SKILL.md / rule 本文に他 rule / Skill / wiki page への path 列挙や 「関連」セクションを並べると、参照先の rename / split / merge で解決しなくなる。
他の rule や wiki page は、`paths` 条件付きロード / 常時ロード / wiki link 解決で別に読み込まれる。
SKILL.md / rule の本文には、他ファイルを指さなくても成立する指示だけを書く。

具体的な書き方:

- 「関連」セクションは最小化（根拠 / 反証ケースの 1-2 件のみ、対象範囲を示すための網羅リストは載せない）
- 対象ファイル種別ごとの参照リストを書かない（rules 構成が変わるたびに直す必要が出る）
- 必要な詳細フォーマット（frontmatter / セクション構成 / 命名規約）は「対象ファイルの規約に従う」と抽象的に書き、列挙しない

SKILL.md だけでなく rules / CLAUDE.md にも同じく適用される。

## 関連

- [[Claude-Codeのメモリ階層]]: CLAUDE.md / rules / skills の使い分け、ロードタイミング
- [[ハーネスの刈り込み]]: モデルの世代が変わった時に、古いモデル向けの指示や手順を外す基準
