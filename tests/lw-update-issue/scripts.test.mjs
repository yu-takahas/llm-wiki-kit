import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = join(dirname(fileURLToPath(import.meta.url)), "../../templates/.claude/skills/lw-update-issue/scripts");

const setup = (t, { init = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "lw-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd: dir, stdio: "pipe" },
    );
  if (init) git("init", "-q");
  const write = (path, lines) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof lines === "number" ? "行\n".repeat(lines) : lines);
  };
  const commit = () => {
    git("add", "-A");
    git("commit", "-q", "-m", "c");
  };
  const run = (script, ...args) => spawnSync("node", [join(scripts, script), ...args], { cwd: dir, encoding: "utf8" });
  return { dir, git, write, commit, run };
};

test("commit 済み・変更中・未追跡の page を、追加行数の多い順に出す", (t) => {
  const r = setup(t);
  r.write("00_issues/a.md", 1);
  r.write("30_wiki/日本語 page.md", 5);
  r.write("50_feedback/知見.md", 50);
  r.commit();
  r.write("30_wiki/日本語 page.md", 8);
  r.write("40_project/x/new.md", 20);
  assert.equal(r.run("touched-pages.mjs", "a").stdout, "20\t40_project/x/new.md\n8\t30_wiki/日本語 page.md\n");
});

test("issue が状態フォルダを移動しても、移動前の commit を拾う", (t) => {
  const r = setup(t);
  r.write("00_issues/.10_todo/a.md", 3);
  r.write("30_wiki/p.md", 4);
  r.commit();
  mkdirSync(join(r.dir, "00_issues/.90_fixed"), { recursive: true });
  renameSync(join(r.dir, "00_issues/.10_todo/a.md"), join(r.dir, "00_issues/.90_fixed/a.md"));
  r.commit();
  assert.equal(r.run("touched-pages.mjs", "a").stdout, "4\t30_wiki/p.md\n");
});

test("issue を 6 本以上変更した commit は外し、5 本までは数える", (t) => {
  const r = setup(t);
  for (const n of ["a", "b", "c", "d", "e"]) r.write(`00_issues/${n}.md`, 1);
  r.write("00_issues/.guide/g.md", 1);
  r.write("30_wiki/five.md", 5);
  r.commit();
  for (const n of ["a", "b", "c", "d", "e", "f"]) r.write(`00_issues/${n}.md`, 2);
  r.write("30_wiki/six.md", 6);
  r.commit();
  assert.equal(r.run("touched-pages.mjs", "a").stdout, "5\t30_wiki/five.md\n");
});

test("別の issue の commit と、今は無い page は出さない", (t) => {
  const r = setup(t);
  r.write("00_issues/a.md", 1);
  r.write("30_wiki/gone.md", 9);
  r.commit();
  r.write("00_issues/b.md", 1);
  r.write("30_wiki/other.md", 9);
  rmSync(join(r.dir, "30_wiki/gone.md"));
  r.commit();
  const { stdout, status } = r.run("touched-pages.mjs", "a");
  assert.deepEqual([stdout, status], ["", 0]);
});

test("commit が 1 つも無くても、page を出す", (t) => {
  const r = setup(t);
  r.write("00_issues/a.md", 1);
  r.write("30_wiki/p.md", 2);
  assert.equal(r.run("touched-pages.mjs", "a").stdout, "2\t30_wiki/p.md\n");
});

test("issue が無い・引数が無い・git の外では、理由を出して失敗する", (t) => {
  const r = setup(t);
  assert.match(r.run("touched-pages.mjs", "none").stderr, /issue が見つかりません/);
  assert.equal(r.run("touched-pages.mjs").status, 1);
  const outside = setup(t, { init: false }).run("touched-pages.mjs", "a");
  assert.equal(outside.status, 1);
  assert.match(outside.stderr, /git リポジトリの中/);
});

test("lost-lines: 移動・見出しの深さ・表の列幅は出さず、消えた行と増えた行を出す", (t) => {
  const r = setup(t, { init: false });
  r.write("p.md", "# T\n\n## A\n\n- 残る\n- 消える\n\n| a | b |\n| --- | --- |\n\n## B\n\n同じ行\n同じ行\n");
  const copy = r.run("lost-lines.mjs", "save", "p.md").stdout.trim();
  t.after(() => rmSync(dirname(copy), { recursive: true, force: true }));
  r.write("p.md", "# T\n\n### B\n\n同じ行\n\n## A\n\n  - 残る\n\n| a   | b    |\n| ----- | ---- |\n\n新しい行\n");
  assert.equal(r.run("lost-lines.mjs", "check", copy, "p.md").stdout, "- L6 - 消える\n- L14 同じ行\n+ 新しい行\n");
});

test("lost-lines: 2 本に分けた page をまとめて比べる", (t) => {
  const r = setup(t, { init: false });
  r.write("old.md", "あ\nい\n");
  r.write("1.md", "あ\n");
  r.write("2.md", "い\n");
  assert.equal(r.run("lost-lines.mjs", "check", "old.md", "1.md", "2.md").stdout, "");
  assert.equal(r.run("lost-lines.mjs", "check", "none.md", "1.md").status, 1);
});
