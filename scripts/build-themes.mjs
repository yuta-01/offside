// クラブのテーマを書き出す。依存なし(node の標準だけ)。
// 使い方: node scripts/build-themes.mjs
//   offside.css の「クラブのテーマ」の印の間と、examples/themes.html を書き直します。
//   色を直すときは scripts/clubs.mjs を直して、これを動かします。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CLUBS } from "./clubs.mjs";

export const LEAGUES = ["J1", "J2", "J3"];
export const BEGIN = "/* @club-themes:begin — scripts/build-themes.mjs が書きます。手で直さない。 */";
export const END = "/* @club-themes:end */";

const root = fileURLToPath(new URL("..", import.meta.url));

// WCAG の相対輝度。
function luminance(hex) {
  const h = hex.replace(/^#/, "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
// 色の上の文字色。黒と白で、コントラスト比の高いほうを選ぶ(同じなら白)。
export function onColor(hex) {
  return contrast(hex, "#000000") > contrast(hex, "#ffffff") ? "black" : "white";
}

// HSL の色相(0〜360)と彩度(0〜1)。
export function hueSat(hex) {
  const h = hex.replace(/^#/, "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let hue = 0;
  if (d !== 0) {
    if (max === r) hue = 60 * (((g - b) / d) % 6);
    else if (max === g) hue = 60 * ((b - r) / d + 2);
    else hue = 60 * ((r - g) / d + 4);
  }
  return { hue: (hue + 360) % 360, sat: s };
}

// 黄色か。HSL の色相が 40°〜70° で、彩度が 50% 以上の色を黄色とみます。
// (オレンジの清水 31°・愛媛 33° は入らず、黄緑の湘南 88° も入りません。)
export function isYellow(hex) {
  const { hue, sat } = hueSat(hex);
  return hue >= 40 && hue <= 70 && sat >= 0.5;
}

// Primary の上の文字色。白が基本で、Primary が黄色のクラブだけ黒にします。
export function onPrimary(hex) {
  return isYellow(hex) ? "black" : "white";
}

const lc = (hex) => hex.toLowerCase();

export function themesCss() {
  const out = [BEGIN, ""];
  out.push(
    "/* どのクラブでも、2色目は一度リーグカラーに戻してから上書きします",
    " * (入れ子にしたとき、外のクラブの2色目が残らないように)。 */",
    "[data-club] {",
    "  --j-secondary: var(--j-white);",
    "  --j-on-secondary: var(--j-black);",
    "  --j-shade: var(--j-gray-dark);",
    "}",
  );
  for (const league of LEAGUES) {
    out.push("", `/* --- ${league} ${"-".repeat(66)} */`);
    for (const c of CLUBS.filter((x) => x.league === league)) {
      out.push("", `/* ${c.name} */`, `[data-club="${c.slug}"] {`);
      out.push(`  --j-primary: ${lc(c.primary)};`);
      out.push(`  --j-on-primary: var(--j-${onPrimary(c.primary)});`);
      if (c.secondary) {
        out.push(`  --j-secondary: ${lc(c.secondary)};`);
        out.push(`  --j-on-secondary: var(--j-${onColor(c.secondary)});`);
      } else {
        out.push(`  --j-shade: ${lc(c.shade)};`);
      }
      out.push("}");
    }
  }
  out.push("", END);
  return out.join("\n");
}

const LEAGUE_NAMES = { J1: "J1リーグ", J2: "J2リーグ", J3: "J3リーグ" };

export function themesHtml() {
  const card = (c) => {
    const second = c.secondary
      ? `<dt>Secondary</dt><dd><code>${c.secondary}</code></dd>`
      : `<dt>Shade</dt><dd><code>${c.shade}</code></dd>`;
    return `          <li class="card" data-club="${c.slug}">
            <div class="band"><span class="chip"></span><span class="chip chip--second"></span></div>
            <div class="info">
              <h3>${c.name}</h3>
              <p><code>data-club="${c.slug}"</code></p>
              <dl><dt>Primary</dt><dd><code>${c.primary}</code></dd>${second}</dl>
              <button type="button">応援する</button>
            </div>
          </li>`;
  };
  const sections = LEAGUES.map((league) => {
    const clubs = CLUBS.filter((x) => x.league === league);
    return `      <section id="${league.toLowerCase()}">
        <h2>${LEAGUE_NAMES[league]}(${clubs.length}クラブ)</h2>
        <ul class="grid">
${clubs.map(card).join("\n")}
        </ul>
      </section>`;
  }).join("\n\n");

  return `<!doctype html>
<!-- このファイルは scripts/build-themes.mjs が書きます。手で直さない。 -->
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>offside — クラブのテーマ</title>
    <link rel="stylesheet" href="../offside.css" />
    <!-- 下の style は見本の並べ方だけ。色は offside.css の [data-club] で決まります。 -->
    <style>
      main {
        max-width: 72rem;
        margin: 0 auto;
        padding: var(--j-space-xl) var(--j-space-md);
      }
      section {
        margin-block: var(--j-space-2xl);
      }
      nav {
        display: flex;
        flex-wrap: wrap;
        gap: var(--j-space-sm);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
        gap: var(--j-space-md);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .card {
        overflow: hidden;
        border: var(--j-border-width) solid var(--j-border);
        border-radius: var(--j-radius-lg);
        background: var(--j-bg);
      }
      .band {
        display: flex;
        gap: var(--j-space-xs);
        align-items: flex-end;
        height: 5rem;
        padding: var(--j-space-sm);
        background: var(--j-primary);
      }
      .chip {
        width: 1.75rem;
        height: 1.75rem;
        border: 2px solid var(--j-white);
        border-radius: 50%;
        background: var(--j-primary);
      }
      .chip--second {
        background: var(--j-secondary);
      }
      [data-club] .chip--second {
        display: none;
      }
      .info {
        padding: var(--j-space-sm) var(--j-space-md) var(--j-space-md);
      }
      .info h3 {
        margin-bottom: var(--j-space-2xs);
        font-size: var(--j-font-size-md);
      }
      .info p {
        margin: 0;
        color: var(--j-text-muted);
        font-size: var(--j-font-size-sm);
      }
      .info code,
      dl code {
        font-family: var(--j-font-mono);
      }
      dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 0 var(--j-space-sm);
        margin: var(--j-space-xs) 0 var(--j-space-sm);
        font-size: var(--j-font-size-sm);
      }
      dt {
        color: var(--j-text-muted);
      }
      dd {
        margin: 0;
      }
${CLUBS.filter((c) => c.secondary)
  .map((c) => `      [data-club="${c.slug}"] .chip--second`)
  .join(",\n")} {
        display: block;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>offside のクラブのテーマ</h1>
      <p>
        要素に <code>data-club="&lt;スラッグ&gt;"</code> を付けると、その中の
        <code>--j-primary</code> と、<code>--j-secondary</code> か <code>--j-shade</code> が、
        クラブの色に切り替わります。スラッグは jleague.jp のクラブの URL と同じです。
      </p>
      <p>
        色は <a href="https://brand.jleague.jp/en/visual-identity/color/club-colors-gradient/">J.League Brand Guide の Club Color Gradients</a>
        (2026/27 Season)の値です。
      </p>
      <nav>
${LEAGUES.map((l) => `        <a href="#${l.toLowerCase()}">${LEAGUE_NAMES[l]}</a>`).join("\n")}
      </nav>

      <section id="default">
        <h2>指定がないとき(リーグカラー)</h2>
        <ul class="grid">
          <li class="card">
            <div class="band"><span class="chip"></span><span class="chip chip--second"></span></div>
            <div class="info">
              <h3>Jリーグ</h3>
              <p><code>data-club</code> なし</p>
              <dl><dt>Primary</dt><dd><code>#000000</code></dd><dt>Secondary</dt><dd><code>#FFFFFF</code></dd></dl>
              <button type="button">応援する</button>
            </div>
          </li>
        </ul>
      </section>

${sections}
    </main>
  </body>
</html>
`;
}

export function spliceCss(css, block) {
  const a = css.indexOf(BEGIN);
  const b = css.indexOf(END);
  if (a < 0 || b < 0 || b < a) throw new Error("offside.css に @club-themes の印がありません");
  return css.slice(0, a) + block + css.slice(b + END.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cssPath = root + "offside.css";
  writeFileSync(cssPath, spliceCss(readFileSync(cssPath, "utf8"), themesCss()));
  writeFileSync(root + "examples/themes.html", themesHtml());
  console.log(`${CLUBS.length} クラブを書きました`);
}
