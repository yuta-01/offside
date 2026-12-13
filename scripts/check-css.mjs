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
    // 波かっこのない文(@import など)は飛ばす。
    if (c === ";" && depth === 0) {
      start = i + 1;
    } else if (c === "{") {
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
// 部品の中だけで決める変数(--j-shoot-pad など)。
const localVars = new Set(
  all.filter((r) => r.selector !== ":root").flatMap((r) => [...r.body.matchAll(/(--j-[\w-]+)\s*:/g)].map((m) => m[1])),
);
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
  ]) {
    assert.ok(vars.has(name), `${name} がありません`);
  }
});

test("既定の色はJリーグのリーグカラー", () => {
  const hex = (n) => resolve(vars.get(n)).toLowerCase();
  assert.equal(hex("--j-black"), "#000000");
  assert.equal(hex("--j-white"), "#ffffff");
  assert.equal(hex("--j-primary"), "#000000");
  assert.equal(hex("--j-on-primary"), "#ffffff");
});

test("--j-gradient はどこにもない(部品・examples・demo は単色)", () => {
  assert.doesNotMatch(css, /--j-gradient/, "offside.css");
  for (const p of ["index.html", "demo/demo.css", "demo/demo.js", "examples/base.html", "examples/components.html", "examples/reactions.html", "examples/easing.html", "examples/themes.html"]) {
    assert.doesNotMatch(read(p), /--j-gradient/, p);
  }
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

test("書体は Inter → Noto Sans JP の順で、丸ゴシックの指定がない", () => {
  const font = vars.get("--j-font");
  assert.ok(font, "--j-font がありません");
  assert.match(font, /^Inter\s*,\s*"Noto Sans JP"\s*,/);
  assert.match(font, /sans-serif$/);
  for (const r of all) {
    const f = decl(r.body, "font-family");
    if (f && f !== "var(--j-font)" && f !== "var(--j-font-mono)") {
      assert.ok(r.selector.startsWith("@font-face"), `${r.selector} の font-family: ${f}`);
    }
  }
  assert.doesNotMatch(css, /rounded|Maru|丸/i, "丸ゴシックの指定が残っています");
});

test("頭で Google Fonts の Inter(500・700・900)と Noto Sans JP(500・800・900)を読み込む", () => {
  const first = css.trim().match(/^@import url\("([^"]+)"\);/)?.[1] ?? "";
  assert.match(first, /^https:\/\/fonts\.googleapis\.com\/css2\?/, "最初の規則が Google Fonts の @import ではありません");
  assert.match(first, /family=Inter:wght@500;700;900/);
  assert.match(first, /family=Noto\+Sans\+JP:wght@500;800;900/);
  assert.equal((css.match(/@import/g) ?? []).length, 1);
});

test("Inter は size-adjust で 110%、ベースラインは -4%", () => {
  const faces = all.filter((r) => r.selector === "@font-face");
  const inter = faces.find((r) => /^"?Inter"?$/.test(decl(r.body, "font-family") ?? ""));
  assert.ok(inter, "Inter の @font-face がありません");
  assert.equal(decl(inter.body, "size-adjust"), "110%");
  // Inter の元の値(ascent 96.9%・descent 24.2%)から、ベースラインを 4%(110% の大きさで)下げる。
  const pct = (p) => Number(decl(inter.body, p)?.replace("%", ""));
  assert.ok(Math.abs((pct("ascent-override") - 96.9) * 1.1 - 4) < 0.1, "ascent-override");
  assert.ok(Math.abs((24.2 - pct("descent-override")) * 1.1 - 4) < 0.1, "descent-override");
  assert.match(decl(inter.body, "src"), /fonts\.gstatic\.com\/s\/inter\//);
});

test("日本語の組み方(line-break・palt・見出しの auto-phrase と balance)", () => {
  const ja = ruleFor(":lang(ja)").find((r) => decl(r.body, "line-break"));
  assert.ok(ja, ":lang(ja) がありません");
  assert.equal(decl(ja.body, "line-break"), "strict");
  assert.match(decl(ja.body, "font-feature-settings"), /"palt"/);
  for (const sel of ["h1", "h2", "h3"]) {
    const r = ruleFor(sel).find((x) => decl(x.body, "word-break"));
    assert.ok(r, `${sel} に word-break がありません`);
    assert.equal(decl(r.body, "word-break"), "auto-phrase");
    assert.equal(decl(r.body, "text-wrap"), "balance");
  }
});

test("ボタンは端が丸い形", () => {
  const [r] = ruleFor("button");
  assert.ok(r, "button の規則がありません");
  const radius = decl(r.body, "border-radius");
  assert.ok(radius, "button に border-radius がありません");
  assert.ok(px(radius) >= 999, `button の角丸が丸い端になりません: ${radius}`);
});

test("素の要素の形と書体", () => {
  for (const sel of ["button", "input"]) {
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

test("規則の中で使う変数は、すべて :root か、その部品の中にある", () => {
  const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const missing = [...used].filter((n) => !vars.has(n) && !localVars.has(n));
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

// --- イージング ---------------------------------------------------------------

test("--j-ease-* は5〜8本で、counter・bus・dive がある", () => {
  const eases = [...vars.keys()].filter((k) => k.startsWith("--j-ease-"));
  assert.ok(eases.length >= 5 && eases.length <= 8, `--j-ease-* が ${eases.length} 本です`);
  for (const name of ["counter", "bus", "dive"]) {
    assert.ok(vars.has(`--j-ease-${name}`), `--j-ease-${name} がありません`);
  }
});

test("examples/easing.html が全部の --j-ease-* を使っている", () => {
  const html = read("examples/easing.html");
  const eases = [...vars.keys()].filter((k) => k.startsWith("--j-ease-"));
  const unused = eases.filter((k) => !new RegExp(`var\\(${k}\\)`).test(html));
  assert.deepEqual(unused, []);
});

// --- クラブのテーマ -------------------------------------------------------------

const { CLUBS } = await import("./clubs.mjs");
const { gradientShade } = await import("./shade.mjs");
const themes = await import("./build-themes.mjs");

const clubRules = all.filter((r) => /^\[data-club="[^"]+"\]$/.test(r.selector));
const slugOf = (r) => r.selector.match(/"([^"]+)"/)[1];
const varsOf = (r) =>
  new Map([...r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

test("クラブのテーマは60で、J1・J2・J3 が20ずつ", () => {
  assert.equal(CLUBS.length, 60);
  assert.equal(clubRules.length, 60);
  for (const league of ["J1", "J2", "J3"]) {
    assert.equal(CLUBS.filter((c) => c.league === league).length, 20, `${league} の数`);
  }
});

test("スラッグに重なりがない", () => {
  const dup = (list) => list.filter((s, i) => list.indexOf(s) !== i);
  assert.deepEqual(dup(CLUBS.map((c) => c.slug)), []);
  assert.deepEqual(dup(clubRules.map(slugOf)), []);
  assert.deepEqual(
    clubRules.map(slugOf).sort(),
    CLUBS.map((c) => c.slug).sort(),
    "offside.css と scripts/clubs.mjs のスラッグが合いません",
  );
  for (const c of CLUBS) assert.match(c.slug, /^[a-z0-9]+$/, `スラッグの形: ${c.slug}`);
});

test("各クラブは --j-primary と、--j-secondary か --j-shade の一方だけを持つ", () => {
  const hex = /^#[0-9a-f]{6}$/;
  for (const r of clubRules) {
    const v = varsOf(r);
    const c = CLUBS.find((x) => x.slug === slugOf(r));
    assert.match(v.get("--j-primary") ?? "", hex, `${c.slug} の --j-primary`);
    assert.equal(v.get("--j-primary"), c.primary.toLowerCase());
    assert.ok(v.has("--j-secondary") !== v.has("--j-shade"), `${c.slug} は2色目が1つではありません`);
    assert.ok(Boolean(c.secondary) !== Boolean(c.shade), `${c.slug} のデータの2色目`);
    if (c.secondary) assert.equal(v.get("--j-secondary"), c.secondary.toLowerCase());
    else assert.equal(v.get("--j-shade"), c.shade.toLowerCase());
    assert.ok(v.has("--j-on-primary"), `${c.slug} の --j-on-primary`);
    assert.ok(!v.has("--j-gradient"), `${c.slug} に --j-gradient があります`);
  }
});

test("--j-on-primary は白が基本で、Primary が黄色のクラブだけ黒", () => {
  const black = clubRules.filter((r) => varsOf(r).get("--j-on-primary") === "var(--j-black)").map(slugOf);
  const white = clubRules.filter((r) => varsOf(r).get("--j-on-primary") === "var(--j-white)").map(slugOf);
  assert.equal(black.length + white.length, 60);
  assert.deepEqual(black.sort(), ["chiba", "kashiwa", "kitakyushu", "sendai", "tochigi"]);
  for (const slug of black) assert.ok(themes.isYellow(CLUBS.find((c) => c.slug === slug).primary), slug);
  // 黒にしたクラブは、黒のほうが読める(白より黒のコントラスト比が高い)。
  for (const slug of black) {
    const p = CLUBS.find((c) => c.slug === slug).primary;
    assert.ok(themes.contrast(p, "#000000") > themes.contrast(p, "#ffffff"), slug);
  }
});

test("J1 の値は、プロジェクトの決定事項の表と同じ", () => {
  // ブランドガイドの頁に文字で載っている値(2026/27 Season)。
  const table = {
    kashima: ["#B8193F", null, "#830017"],
    mito: ["#1D2088", "#005CA2", null],
    urawa: ["#ED1A3B", null, "#B60006"],
    chiba: ["#FFDD00", null, "#CEAC00"],
    kashiwa: ["#FFF200", null, "#CEC000"],
    ftokyo: ["#000A6E", null, "#0A0040"],
    tokyov: ["#046A38", null, "#003F10"],
    machida: ["#0061AF", null, "#00347F"],
    kawasakif: ["#25B9FE", null, "#0089CB"],
    yokohamafm: ["#034EA2", null, "#002072"],
    shimizu: ["#FF8709", "#004067", null],
    nagoya: ["#D80C18", "#F8B500", null],
    kyoto: ["#72246C", null, "#450041"],
    gosaka: ["#003287", "#000000", null],
    cosaka: ["#D0005C", "#1E2380", null],
    kobe: ["#A9002E", "#000000", null],
    okayama: ["#B10342", null, "#7C001B"],
    hiroshima: ["#583F99", "#FFFFFF", null],
    fukuoka: ["#002159", null, "#00002E"],
    nagasaki: ["#17479E", "#EA6000", null],
  };
  const j1 = CLUBS.filter((c) => c.league === "J1");
  assert.deepEqual(j1.map((c) => c.slug).sort(), Object.keys(table).sort());
  for (const c of j1) {
    assert.deepEqual([c.primary, c.secondary ?? null, c.shade ?? null], table[c.slug], c.slug);
  }
});

test("Shade は、公式の頁と同じ式で Primary から出した値", () => {
  for (const c of CLUBS.filter((x) => x.shade)) {
    assert.equal(c.shade, gradientShade(c.primary), c.slug);
  }
});

test("offside.css と examples/themes.html は scripts/build-themes.mjs の書き出しと同じ", () => {
  assert.ok(rawCss.includes(themes.themesCss()), "node scripts/build-themes.mjs を動かしてください");
  assert.equal(read("examples/themes.html"), themes.themesHtml());
});

test("指定がないときはリーグカラーのまま(:root は上書きしない)", () => {
  for (const r of all.filter((x) => x.selector.includes("data-club"))) {
    assert.ok(!selectorsOf(r).includes(":root"), r.selector);
  }
  assert.equal(resolve(vars.get("--j-secondary")).toLowerCase(), "#ffffff");
  assert.equal(resolve(vars.get("--j-shade")).toLowerCase(), "#656565");
});

test("examples/themes.html に全テーマが J1・J2・J3 の区分で並んでいる", () => {
  const html = read("examples/themes.html");
  assert.match(html, /<link[^>]+href="\.\.\/offside\.css"/);
  const sections = [...html.matchAll(/<section id="(j[123])">([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.map((m) => m[1]), ["j1", "j2", "j3"]);
  for (const [, id, body] of sections) {
    const shown = [...body.matchAll(/<li class="card" data-club="([^"]+)"/g)].map((m) => m[1]);
    const want = CLUBS.filter((c) => c.league.toLowerCase() === id).map((c) => c.slug);
    assert.deepEqual(shown, want, id);
  }
});

// --- 部品 ---------------------------------------------------------------------

const PARTS = ["j-shoot", "j-card", "j-var", "j-added-time", "j-offside", "j-promotion"];
// 部品の規則(セレクタが部品のタグで始まるもの)。@media の中は数えない。
const partRules = (tag) =>
  all.filter((r) => selectorsOf(r).some((s) => s === tag || s.startsWith(tag + ":") || s.startsWith(tag + "[") || s.startsWith(tag + " ") || s.startsWith(tag + "::")));
const keyframes = new Map(
  all
    .filter((r) => r.selector.startsWith("@keyframes"))
    .map((r) => [r.selector.replace("@keyframes", "").trim(), r.body]),
);
const animationNames = (body) => {
  const v = decl(body, "animation");
  if (!v || v === "none") return [];
  return v
    .split(",")
    .map((part) => part.trim().split(/\s+/).find((w) => keyframes.has(w)))
    .filter(Boolean);
};

test("6つの部品に、それぞれ規則がある", () => {
  for (const tag of PARTS) {
    assert.ok(partRules(tag).length > 0, `${tag} の規則がありません`);
    const base = ruleFor(tag).find((r) => decl(r.body, "display"));
    assert.ok(base, `${tag} に display がありません(素のままでは inline になります)`);
  }
});

test("各部品は、テーマの変数とイージングの変数を使っている", () => {
  const theme = /var\(--j-(primary|on-primary|secondary|on-secondary|shade)\)/;
  for (const tag of PARTS) {
    const body = partRules(tag).map((r) => r.body).join("\n");
    if (tag !== "j-card") assert.match(body, theme, `${tag} がクラブの色を使っていません`);
    assert.match(body, /var\(--j-(bg|text|surface|radius-[\w]+|font)\)/, `${tag} が地の変数を使っていません`);
    assert.match(body, /var\(--j-ease-[\w]+\)/, `${tag} がイージングの変数を使っていません`);
  }
});

test("j-card・j-offside・j-added-time は CSS のアニメーションで動く", () => {
  for (const tag of ["j-card", "j-offside", "j-added-time"]) {
    const names = partRules(tag).flatMap((r) => animationNames(r.body));
    assert.ok(names.length > 0, `${tag} にアニメーションがありません`);
  }
  assert.ok(keyframes.has("j-card-show"), "カードを出す動きがありません");
  assert.ok(keyframes.has("j-offside-raise"), "旗が上がる動きがありません");
  assert.ok(keyframes.has("j-added-time-linger"), "終わりそうで終わらない動きがありません");
  const card = ruleFor("j-card::before")[0];
  assert.match(decl(card.body, "animation"), /var\(--j-ease-/);
});

test("使っている @keyframes は、すべてある", () => {
  for (const r of all) {
    const v = decl(r.body, "animation");
    if (!v || v === "none" || r.selector.startsWith("@")) continue;
    for (const part of v.split(",")) {
      const name = part.trim().split(/\s+/).find((w) => /^j-/.test(w));
      assert.ok(name && keyframes.has(name), `${r.selector}: ${part.trim()}`);
    }
  }
});

test("prefers-reduced-motion のとき、部品の動きを全部止める", () => {
  const media = all.filter((r) => /prefers-reduced-motion:\s*reduce/.test(r.selector));
  const inner = media.flatMap((m) => rules(m.body));
  const stopped = new Set(
    inner
      .filter((r) => decl(r.body, "animation") === "none" || decl(r.body, "display") === "none")
      .flatMap(selectorsOf),
  );
  const moving = all
    .filter((r) => !r.selector.startsWith("@") && animationNames(r.body).length > 0)
    .flatMap(selectorsOf);
  assert.ok(moving.length > 0);
  const left = moving.filter((s) => !stopped.has(s));
  assert.deepEqual(left, [], "止まらない動きがあります(同じセレクタで animation: none か display: none を書きます)");
});

test("クラブの色の上の文字は --j-on-* を使う(黄色のクラブでも読めるように)", () => {
  for (const r of all) {
    if (r.selector.startsWith("@")) continue;
    assert.notEqual(decl(r.body, "color"), "var(--j-primary)", `${r.selector} の文字が --j-primary です`);
    if (decl(r.body, "background") === "var(--j-primary)") {
      assert.equal(decl(r.body, "color"), "var(--j-on-primary)", `${r.selector} の文字色`);
    }
  }
});

test("examples/components.html に6つの部品と、黄色のクラブを含むテーマの切り替えがある", () => {
  const html = read("examples/components.html");
  assert.match(html, /<link[^>]+href="\.\.\/offside\.css"/);
  for (const tag of PARTS) assert.match(html, new RegExp(`<${tag}[\\s>]`), `<${tag}> がありません`);
  assert.match(html, /<j-card[^>]+type="yellow"/);
  assert.match(html, /<j-card[^>]+type="red"/);
  const clubs = [...html.matchAll(/value="([a-z0-9]+)"/g)].map((m) => m[1]);
  const slugs = new Set(CLUBS.map((c) => c.slug));
  assert.ok(clubs.filter((c) => slugs.has(c)).length >= 3, "テーマが3つ以上ありません");
  assert.ok(clubs.includes("kashiwa") || clubs.includes("chiba"), "黄色のクラブがありません");
});

// --- offside.js -----------------------------------------------------------------

await import("./check-js.mjs");

// --- 押せるものの大きさ -----------------------------------------------------------

test("ボタンなど押せるものの高さは 44px 以上", () => {
  const pressable = /^(button|input|j-shoot|j-promotion > \*)(\[[^\]]+\])*$/;
  const checked = new Set();
  for (const r of all) {
    if (r.selector.startsWith("@")) continue;
    for (const sel of selectorsOf(r).filter((s) => pressable.test(s))) {
      if (sel.startsWith("input[type=")) continue;
      const h = decl(r.body, "min-height");
      if (h) {
        assert.ok(px(h) >= 44, `${sel} の min-height: ${h}`);
        checked.add(sel.replace(/\[.*$/, ""));
      }
      const height = decl(r.body, "height");
      if (height) assert.ok(px(height) >= 44, `${sel} の height: ${height}`);
    }
  }
  assert.deepEqual([...checked].sort(), ["button", "input", "j-promotion > *", "j-shoot"]);
  const p = ruleFor("j-promotion > *")[0];
  assert.ok(px(decl(p.body, "min-width")) >= 44, "j-promotion の番号の幅");
});

// --- ダーク(夜のスタジアム) -------------------------------------------------------

const varMap = (body) =>
  new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]));
const osDark = all.find((r) => /^@media\s*\(prefers-color-scheme:\s*dark\)$/.test(r.selector));
const osDarkRoot = osDark && rules(osDark.body).find((r) => r.selector === ':root:where(:not([data-mode="light"]))');
const modeDark = ruleFor('[data-mode="dark"]')[0];
const modeLight = ruleFor('[data-mode="light"]')[0];
// 変数を解いて色にする(ダークの値は、ダークの組の中で先に探す)。
const colorIn = (set, name) => {
  const v = set.get(name) ?? vars.get(name);
  const m = v.match(/^var\((--[\w-]+)\)$/);
  return (m ? colorIn(set, m[1]) : v).toLowerCase();
};

test("OS の設定と data-mode でダーク・ライトを切り替えられる", () => {
  assert.ok(osDarkRoot, "@media (prefers-color-scheme: dark) の中に :root の規則がありません");
  assert.ok(modeDark, '[data-mode="dark"] の規則がありません');
  assert.ok(modeLight, '[data-mode="light"] の規則がありません');
  assert.match(osDarkRoot.body, /color-scheme:\s*dark;/);
  assert.match(modeDark.body, /color-scheme:\s*dark;/);
  assert.match(modeLight.body, /color-scheme:\s*light;/);
});

test("OS の設定のダークと data-mode=\"dark\" は同じ値", () => {
  assert.deepEqual([...varMap(osDarkRoot.body)], [...varMap(modeDark.body)]);
});

test("ダーク・ライトの組は :root と同じ名前の変数だけを変え、ライトの組は :root と同じ値", () => {
  const dark = varMap(modeDark.body);
  const light = varMap(modeLight.body);
  assert.deepEqual([...dark.keys()].sort(), [...light.keys()].sort(), "ダークとライトで変える変数が違います");
  for (const name of dark.keys()) assert.ok(vars.has(name), `${name} が :root にありません`);
  for (const name of light.keys()) {
    assert.equal(colorIn(light, name), resolve(vars.get(name)).toLowerCase(), name);
  }
  for (const name of ["--j-bg", "--j-surface", "--j-panel", "--j-border", "--j-text", "--j-text-muted"]) {
    assert.ok(dark.has(name), `ダークに ${name} がありません`);
  }
});

test("ダークの色は見本(Dark.html)の値", () => {
  const dark = varMap(modeDark.body);
  const want = {
    "--j-bg": "#000000",
    "--j-surface": "#15181b",
    "--j-panel": "#1d2125",
    "--j-border": "#2a2f35",
    "--j-text": "#f2f4f5",
    "--j-text-muted": "#a3aab1",
    "--j-primary": "#ffffff",
    "--j-on-primary": "#000000",
  };
  for (const [name, hex] of Object.entries(want)) assert.equal(colorIn(dark, name), hex, name);
  assert.equal(colorIn(dark, "--j-board-digit"), "#5cff8a");
  assert.match(dark.get("--j-offside-pitch"), /fill='%231F5C33'/, "404 のピッチが芝の緑ではありません");
  assert.notEqual(dark.get("--j-board-glow"), "transparent", "電光ボードの数字が光りません");
  assert.notEqual(dark.get("--j-glow"), "0px", "カードが光りません");
});

test("地の上の文字は、ライトでもダークでもコントラスト比 4.5 以上", () => {
  for (const [mode, set] of [["light", varMap(modeLight.body)], ["dark", varMap(modeDark.body)]]) {
    for (const bg of ["--j-bg", "--j-surface", "--j-panel"]) {
      for (const fg of ["--j-text", "--j-text-muted", "--j-text-subtle"]) {
        const ratio = themes.contrast(colorIn(set, fg), colorIn(set, bg));
        assert.ok(ratio >= 4.5, `${mode}: ${fg} / ${bg} = ${ratio.toFixed(2)}`);
      }
    }
    const ratio = themes.contrast(colorIn(set, "--j-primary"), colorIn(set, "--j-on-primary"));
    assert.ok(ratio >= 4.5, `${mode}: リーグカラーの Primary の上の文字 ${ratio.toFixed(2)}`);
  }
});

test("ダークはクラブの色を変えず、クラブのテーマより前に書く", () => {
  const at = (s) => css.indexOf(s);
  assert.ok(at('[data-mode="dark"] {') < at("[data-club] {"));
  assert.ok(at('[data-mode="light"] {') < at("[data-club] {"));
  assert.ok(at("@media (prefers-color-scheme: dark)") < at("[data-club] {"));
  // クラブの中の data-mode は、外のクラブの Primary を引き継ぐ。
  const inherit = ruleFor("[data-club] [data-mode]:not([data-club])")[0];
  assert.ok(inherit, "クラブの中の data-mode の規則がありません");
  assert.equal(decl(inherit.body, "--j-primary"), "inherit");
  assert.equal(decl(inherit.body, "--j-on-primary"), "inherit");
});
