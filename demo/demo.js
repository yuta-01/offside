// index.html(デモのページ)のためだけの script です。ライブラリではありません。
// テーマの切り替え・読み込みのコードのコピー・イージングの見本を動かします。

// クラブの一覧は scripts/clubs.mjs をそのまま読みます(書き写さないので、ずれません)。
import { CLUBS } from "../scripts/clubs.mjs";

// 読み込みの2行に出す版です。タグを切ったら、ここを "v0.1.0" のように変えます。
// 今はタグがないので、main の最新を指します。
const VERSION = "main";
const CDN = `https://cdn.jsdelivr.net/gh/yuta-01/offside@${VERSION}`;

// 名前と説明は offside.css の :root のコメントと同じです。
const EASINGS = [
  ["counter", "カウンター", "奪った瞬間に一気に出て、ゴール前でふわっと止まる"],
  ["bus", "バスを停める", "ゴール前に居座ってなかなか動かず、最後に慌てて動く"],
  ["dive", "ダイブ", "一度ためてから大げさに倒れ込み、勢いあまって転がる"],
  ["pass", "パス", "素直に出して素直に止める。いちばん普通の動き"],
  ["header", "ヘディング", "当てて少し行き過ぎ、すっと戻る"],
  ["dribble", "ドリブル", "細かいタッチで刻んで進む"],
  ["var", "VAR", "同じ速さで淡々とリプレイする"],
];

const $ = (id) => document.getElementById(id);
const root = document.documentElement;

// --- 読み込みの2行 ----------------------------------------------------------

const installCode = [
  `<link rel="stylesheet" href="${CDN}/offside.css" />`,
  `<script src="${CDN}/offside.js" defer></script>`,
].join("\n");
$("install-code").firstElementChild.textContent = installCode;
$("install-note").textContent =
  VERSION === "main"
    ? "まだ版のタグがないので、@main(いちばん新しい形)を指しています。タグができたら @v0.1.0 のような形に変わります。"
    : `@${VERSION} の版を指しています。`;

$("copy").addEventListener("click", async () => {
  const status = $("copy-status");
  try {
    await navigator.clipboard.writeText(installCode);
    status.textContent = "コピーしました。";
  } catch {
    // クリップボードが使えないときは、コードを選んだ状態にします。
    const range = document.createRange();
    range.selectNodeContents($("install-code"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    status.textContent = "コピーできませんでした。選んだ状態にしたので、手でコピーしてください。";
  }
});

// --- テーマ -----------------------------------------------------------------

const select = $("club");
const divisionButtons = [...document.querySelectorAll("[data-division]")];

const setClub = (slug) => {
  if (slug) root.dataset.club = slug;
  else delete root.dataset.club;
  $("club-slug").textContent = slug || "kashima";
};

const showDivision = (division, slug) => {
  for (const b of divisionButtons) {
    b.setAttribute("aria-pressed", String(b.dataset.division === division));
  }
  if (!division) {
    select.replaceChildren(new Option("区分を選ぶとクラブが出ます", ""));
    select.disabled = true;
    setClub("");
    return;
  }
  const clubs = CLUBS.filter((c) => c.league === division);
  select.replaceChildren(...clubs.map((c) => new Option(c.name, c.slug)));
  select.disabled = false;
  select.value = clubs.some((c) => c.slug === slug) ? slug : clubs[0].slug;
  setClub(select.value);
};

for (const b of divisionButtons) {
  b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") !== "true") showDivision(b.dataset.division);
  });
}
select.addEventListener("change", () => setClub(select.value));

// ?club=kashiwa のように付けると、そのクラブで開きます(スクリーンショット用)。
const initial = CLUBS.find((c) => c.slug === new URLSearchParams(location.search).get("club"));
if (initial) showDivision(initial.league, initial.slug);

// --- 部品の動きをもう一度 -------------------------------------------------------

// 部品を入れ直して、出るときの動き(カード・旗・掲示板)をもう一度見せます。
$("replay").addEventListener("click", () => {
  const parts = $("parts");
  parts.replaceWith(parts.cloneNode(true));
});

// --- イージング ---------------------------------------------------------------

const lanes = $("lanes");
lanes.replaceChildren(
  ...EASINGS.map(([key, name, text]) => {
    const li = document.createElement("li");
    li.className = "lane";
    li.innerHTML = `
      <div class="lane__label">
        <code>--j-ease-${key}</code>
        <span><strong>${name}</strong>: ${text}</span>
      </div>
      <div class="lane__pitch"><span class="lane__ball"></span></div>`;
    li.querySelector(".lane__ball").style.setProperty("--ease", `var(--j-ease-${key})`);
    return li;
  }),
);

// ボールの行き先(レーンの幅)を測ります。
const measure = () => {
  const pitch = lanes.querySelector(".lane__pitch");
  lanes.style.setProperty("--lane-width", `${pitch.clientWidth}px`);
};
measure();
addEventListener("resize", measure);
$("kick").addEventListener("click", () => lanes.classList.toggle("kicked"));
