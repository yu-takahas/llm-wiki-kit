// issue の作業で触った page を、追加行数の多い順に列挙する。
//
// 使い方: node touched-pages.mjs <issue 名>
// 出力:   <追加行数>\t<page のパス>（該当なしなら何も出さない）
//
// 数えるのは、issue ファイルを変更した commit に入っている page と、未 commit の page。
// 3 本まで・100 行以上のような絞り込みは、呼び出す側が行う。
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const PAGE_DIRS = ["30_wiki", "40_project"];
// これより多くの issue をまとめて変更した commit は、どの issue の作業とも言えないので外す
const MAX_ISSUES_PER_COMMIT = 5;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const name = basename(process.argv[2] ?? "", ".md");
if (!name) fail("使い方: node touched-pages.mjs <issue 名>");

let root;
try {
  root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  fail("git リポジトリの中で実行してください");
}

// -z で受けるので、日本語のファイル名もそのまま取れる
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const list = (...args) =>
  git(...args)
    .split("\0")
    .filter(Boolean);
const numstat = (...args) =>
  list(...args).map((entry) => {
    const [added, , ...path] = entry.replace(/^\n+/, "").split("\t");
    return { path: path.join("\t"), added: Number(added) || 0 };
  });

const isPage = (path) => path.endsWith(".md") && PAGE_DIRS.some((dir) => path.startsWith(`${dir}/`));
const isIssue = (path) =>
  path.startsWith("00_issues/") && path.endsWith(".md") && !path.startsWith("00_issues/.guide/");

const hasHead = (() => {
  try {
    execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// issue は状態フォルダを移動するので、どのフォルダにあった時の commit も拾う
const pathspec = `:(glob)00_issues/**/${name.replace(/[\\*?[\]]/g, "\\$&")}.md`;
const commits = hasHead ? git("log", "--no-merges", "--format=%H", "--", pathspec).split("\n").filter(Boolean) : [];
if (
  commits.length === 0 &&
  list("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", pathspec).length === 0
) {
  fail(`issue が見つかりません: ${name}`);
}

const totals = new Map();
const add = ({ path, added }) => {
  if (isPage(path)) totals.set(path, (totals.get(path) ?? 0) + added);
};

for (const commit of commits) {
  const files = numstat("show", "--no-renames", "--numstat", "--format=", "-z", commit);
  const issues = new Set(files.filter((file) => isIssue(file.path)).map((file) => basename(file.path)));
  if (issues.size <= MAX_ISSUES_PER_COMMIT) files.forEach(add);
}
if (hasHead) numstat("diff", "HEAD", "--no-renames", "--numstat", "-z", "--", ...PAGE_DIRS).forEach(add);
const added = hasHead ? ["--others"] : ["--others", "--cached"];
for (const path of list("ls-files", "-z", ...added, "--exclude-standard", "--", ...PAGE_DIRS)) {
  if (!isPage(path) || !existsSync(join(root, path))) continue;
  const text = readFileSync(join(root, path), "utf8");
  add({ path, added: text.split("\n").length - (text.endsWith("\n") ? 1 : 0) });
}

[...totals]
  .filter(([path, count]) => count > 0 && existsSync(join(root, path)))
  .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  .forEach(([path, count]) => console.log(`${count}\t${path}`));
