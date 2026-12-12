// offside.js を確かめる。依存なし(node の標準と、あれば手元の Chrome だけ)。
// scripts/check-css.mjs から読み込まれ、npm test で一緒に動きます。
// 動きの確かめは scripts/check-js.html を headless Chrome で開きます。
// Chrome が見つからないときは、その確かめだけ飛ばします(CHROME=パス で指定できます)。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const js = read("offside.js");
// コメントを外してから読む。
const code = js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");

test("offside.js は依存なし(import も require もない)", () => {
  assert.doesNotMatch(code, /\bimport\b/);
  assert.doesNotMatch(code, /\brequire\s*\(/);
  assert.doesNotMatch(code, /\bexport\b/, "export があると普通の <script> で読めません");
});

test("offside.js は素の Custom Elements で3つの部品を決める", () => {
  for (const tag of ["j-shoot", "j-var", "j-promotion"]) {
    assert.match(code, new RegExp(`define\\("${tag}"`), `${tag} がありません`);
  }
  assert.match(code, /extends HTMLElement/);
  assert.match(code, /customElements\.get\(/, "二度読み込んでも壊れないように、定義済みかを見ます");
});

test("シャドウ DOM を使わない(offside.js がなくても表示が同じになるように)", () => {
  assert.doesNotMatch(code, /attachShadow/);
});

test("出すイベントの名前はすべて j- で始まる", () => {
  const names = [...code.matchAll(/emit\([^,]+,\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(names.length > 0);
  assert.deepEqual(names.filter((n) => !n.startsWith("j-")), []);
  for (const n of ["j-show", "j-after-show", "j-hide", "j-after-hide", "j-request-close", "j-page-change"]) {
    assert.ok(names.includes(n), `${n} がありません`);
  }
});

test("JS で足す動きは prefers-reduced-motion を見る", () => {
  assert.match(code, /prefers-reduced-motion: reduce/);
  const animates = [...code.matchAll(/\.animate\(/g)].length;
  const guards = [...code.matchAll(/if \(reducedMotion\(\)/g)].length;
  assert.ok(animates > 0 && guards >= animates, `animate ${animates} 回に対し、止める確かめが ${guards} 回`);
});

test("examples/reactions.html が offside.css と offside.js を1行ずつ読み込む", () => {
  const html = read("examples/reactions.html");
  assert.match(html, /<link[^>]+href="\.\.\/offside\.css"/);
  assert.match(html, /<script[^>]+src="\.\.\/offside\.js"[^>]*><\/script>/);
  for (const tag of ["j-shoot", "j-var", "j-promotion"]) {
    assert.match(html, new RegExp(`<${tag}[\\s>]`), `<${tag}> がありません`);
  }
});

test("examples/components.html は offside.js を読み込まない(JS なしの見本)", () => {
  assert.doesNotMatch(read("examples/components.html"), /<script[^>]+offside\.js/);
});

// --- ブラウザでの動き --------------------------------------------------------

function findChrome() {
  const candidates = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

const chrome = findChrome();

test("ブラウザで offside.js が動く(scripts/check-js.html)", { skip: chrome ? false : "Chrome が見つかりません" }, () => {
  const profile = mkdtempSync(join(tmpdir(), "offside-check-"));
  let out;
  try {
    out = execFileSync(
      chrome,
      [
        "--headless",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--allow-file-access-from-files",
        // 書体(Google Fonts)は読みに行かない。ネットにつながらなくても同じ結果になるように。
        "--host-resolver-rules=MAP fonts.googleapis.com ~NOTFOUND, MAP fonts.gstatic.com ~NOTFOUND",
        `--user-data-dir=${profile}`,
        "--virtual-time-budget=20000",
        "--dump-dom",
        pathToFileURL(join(root, "scripts/check-js.html")).href,
      ],
      { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "ignore"] },
    );
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
  const m = out.match(/<pre id="result">([\s\S]*?)<\/pre>/);
  assert.ok(m, "結果が読めません");
  const text = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  assert.notEqual(text, "running", "確かめが終わりませんでした");
  const results = JSON.parse(text);
  assert.ok(results.length >= 40, `確かめが ${results.length} 件しかありません`);
  const failed = results.filter((r) => !r.ok).map((r) => `${r.name}${r.info ? `(${r.info})` : ""}`);
  assert.deepEqual(failed, []);
});
