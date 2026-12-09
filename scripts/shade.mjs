// ブランドガイドの「Gradient Shade」を出す式。
// 2色目が1色だけのクラブに、公式の頁(brand.jleague.jp の Club Color Gradients)が
// 画面に出す値と同じ式です。頁の JS を写しました(2026-12-09)。
// Primary を OKLCH にして、明るさ L を 0.15 下げ、sRGB に戻します。
export function gradientShade(hex) {
  const h = hex.replace(/^#/, "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const [lr, lg, lb] = [r, g, b].map(lin);
  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const C = Math.sqrt(A * A + B * B);
  let H = (180 / Math.PI) * Math.atan2(B, A);
  if (H < 0) H += 360;
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;

  const L2 = Math.max(0, Math.min(1, L - 0.15));
  const a = C * Math.cos((H * Math.PI) / 180);
  const bb = C * Math.sin((H * Math.PI) / 180);
  const l3 = (L2 + 0.3963377774 * a + 0.2158037573 * bb) ** 3;
  const m3 = (L2 - 0.1055613458 * a - 0.0638541728 * bb) ** 3;
  const s3 = (L2 - 0.0894841775 * a - 1.291485548 * bb) ** 3;
  const enc = (c) => {
    const t = Math.max(0, Math.min(1, c));
    return t <= 0.0031308 ? 12.92 * t : 1.055 * Math.pow(t, 1 / 2.4) - 0.055;
  };
  const out = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ].map(enc);
  return "#" + out.map((v) => Math.round(255 * v).toString(16).toUpperCase().padStart(2, "0")).join("");
}
