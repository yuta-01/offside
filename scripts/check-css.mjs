// offside.css の中身を確かめる。依存なし(node の標準だけ)。
// 使い方: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");

const rawCss = read("offside.css");
// コメントを外してから読む(コメントの中の言葉に引っかからないように)。
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");

// 「セレクタ { 中身 }」を並べる。入れ子(@media)の中は外側の1件として扱う。
function rules(source) {
  const out = [];
  let depth = 0;
  let start = 0;
  let selector = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "{") {
      if (depth === 0) {
        selector = source.slice(start, i).trim();
        start = i + 1;
      }
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        out.push({ selector, body: source.slice(start, i) });
        start = i + 1;
      }
    }
  }
  return out;
}

const all = rules(css);
const selectorsOf = (r) => r.selector.split(",").map((s) => s.trim());
const ruleFor = (sel) => all.filter((r) => selectorsOf(r).includes(sel));
const decl = (body, prop) => {
  const m = body.match(new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
};

const rootRule = ruleFor(":root")[0];
const vars = new Map(
  [...(rootRule?.body ?? "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(
    (m) => [m[1], m[2].replace(/\s+/g, " ").trim()],
  ),
);

// 変数を最後まで解いて、px の数にする(rem は 16px とみる)。
function resolve(value, seen = new Set()) {
  return value.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    assert.ok(!seen.has(name), `${name} が自分を参照しています`);
    assert.ok(vars.has(name), `${name} が :root にありません`);
    return resolve(vars.get(name), new Set([...seen, name]));
  });
}
function px(value) {
  const v = resolve(value).trim();
  const m = v.match(/^([\d.]+)(px|rem)$/);
  assert.ok(m, `長さとして読めません: ${value} → ${v}`);
  return Number(m[1]) * (m[2] === "rem" ? 16 : 1);
}

test(":root がある", () => {
  assert.ok(rootRule, ":root の規則がありません");
});

test("変数の頭はすべて --j-", () => {
  const bad = [...vars.keys()].filter((k) => !k.startsWith("--j-"));
  assert.deepEqual(bad, []);
});

test("色の変数が並んでいる", () => {
  for (const name of [
    "--j-primary",
    "--j-secondary",
    "--j-shade",
    "--j-black",
    "--j-white",
    "--j-gradient",
  ]) {
    assert.ok(vars.has(name), `${name} がありません`);
  }
});

test("既定の色はJリーグのリーグカラー", () => {
  const hex = (n) => resolve(vars.get(n)).toLowerCase();
  assert.equal(hex("--j-black"), "#000000");
  assert.equal(hex("--j-white"), "#ffffff");
  assert.equal(hex("--j-primary"), "#000000");
  const grad = resolve(vars.get("--j-gradient")).toLowerCase();
  assert.match(grad, /#656565/);
  assert.match(grad, /#e5e5e5/);
});

test("角丸・書体・余白の変数が並んでいる", () => {
  for (const group of ["--j-radius-", "--j-font", "--j-space-"]) {
    const found = [...vars.keys()].filter((k) => k.startsWith(group));
    assert.ok(found.length > 0, `${group}* の変数がありません`);
  }
  assert.ok(vars.has("--j-radius-pill"), "--j-radius-pill がありません");
});

test("角丸は大きめ", () => {
  assert.ok(px(vars.get("--j-radius-sm")) >= 6, "--j-radius-sm が小さすぎます");
  assert.ok(px(vars.get("--j-radius-lg")) >= 16, "--j-radius-lg が小さすぎます");
  assert.ok(px(vars.get("--j-radius-pill")) >= 999, "--j-radius-pill が丸い端になりません");
});

test("書体は ui-rounded から始まる system の並び", () => {
  const font = vars.get("--j-font");
  assert.ok(font, "--j-font がありません");
  assert.match(font, /^ui-rounded\s*,/);
  assert.match(font, /system-ui/);
  assert.match(font, /sans-serif$/);
});

test("Web フォントを読み込んでいない", () => {
  assert.doesNotMatch(css, /@import/i, "@import があります");
  assert.doesNotMatch(css, /@font-face/i, "@font-face があります");
  assert.doesNotMatch(css, /url\(/i, "url() があります");
  assert.doesNotMatch(css, /fonts\.googleapis|fonts\.gstatic/i);
});

test("ボタンは端が丸い形", () => {
  const [r] = ruleFor("button");
  assert.ok(r, "button の規則がありません");
  const radius = decl(r.body, "border-radius");
  assert.ok(radius, "button に border-radius がありません");
  assert.ok(px(radius) >= 999, `button の角丸が丸い端になりません: ${radius}`);
});

test("素の要素が丸っこく見える", () => {
  for (const sel of ["button", "input", "a"]) {
    const r = ruleFor(sel).find((x) => decl(x.body, "border-radius"));
    assert.ok(r, `${sel} に border-radius がありません`);
    assert.ok(px(decl(r.body, "border-radius")) >= 8, `${sel} の角丸が小さすぎます`);
  }
  for (const sel of ["body", "h1", "h2", "h3"]) {
    const r = ruleFor(sel).find((x) => decl(x.body, "font-family"));
    assert.ok(r, `${sel} に font-family がありません`);
    assert.equal(decl(r.body, "font-family"), "var(--j-font)");
  }
  for (const sel of ["h1", "h2", "h3"]) {
    const r = ruleFor(sel).find((x) => decl(x.body, "font-size"));
    assert.ok(r, `${sel} に font-size がありません`);
  }
});

test("規則の中で使う変数は、すべて :root にある", () => {
  const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const missing = [...used].filter((n) => !vars.has(n));
  assert.deepEqual(missing, []);
});

test("波かっこの数が合っている", () => {
  const open = (css.match(/{/g) ?? []).length;
  const close = (css.match(/}/g) ?? []).length;
  assert.equal(open, close);
});

test("package.json の dependencies は空", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.equal(pkg.devDependencies, undefined, "devDependencies があります");
});

test("examples/base.html が offside.css を読み込み、素の要素を並べている", () => {
  const html = read("examples/base.html");
  assert.match(html, /<link[^>]+href="\.\.\/offside\.css"/);
  for (const tag of ["button", "input", "h1", "h2", "h3", "a"]) {
    assert.match(html, new RegExp(`<${tag}[\\s>]`), `<${tag}> がありません`);
  }
});
