// page を組み直した時に、消えた行と増えた行を出す。移動しただけの行は出さない。
//
// 使い方: node lost-lines.mjs save <page>             控えを一時フォルダに作り、そのパスを出す
//         node lost-lines.mjs check <控え> <page...>  控えと今の page を比べる（分割した時は page を並べる）
// 出力:   消えた行は「- L<控えの行番号> <行>」、増えた行は「+ <行>」
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const [mode, ...paths] = process.argv.slice(2);

// 見出しの深さ、字下げ、表の列幅の違いは、中身の違いとして数えない
const normalize = (line) => {
  const text = line.trim().replace(/^#{1,6}\s+/, "");
  return text.startsWith("|") ? text.replace(/-{3,}/g, "---").replace(/\s+/g, " ") : text;
};
const read = (path) => readFileSync(path, "utf8").split(/\r?\n/);

try {
  if (mode === "save" && paths.length === 1) {
    const copy = join(mkdtempSync(join(tmpdir(), "lw-tidy-")), basename(paths[0]));
    copyFileSync(paths[0], copy);
    console.log(copy);
  } else if (mode === "check" && paths.length >= 2) {
    const [copy, ...pages] = paths;
    const rest = new Map();
    for (const line of pages.flatMap(read).map(normalize)) {
      if (line) rest.set(line, (rest.get(line) ?? 0) + 1);
    }
    read(copy).forEach((raw, index) => {
      const line = normalize(raw);
      if (!line) return;
      const count = rest.get(line) ?? 0;
      if (count > 0) rest.set(line, count - 1);
      else console.log(`- L${index + 1} ${raw.trim()}`);
    });
    for (const [line, count] of rest) {
      for (let i = 0; i < count; i++) console.log(`+ ${line}`);
    }
  } else {
    console.error("使い方: node lost-lines.mjs save <page> | check <控え> <page...>");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
