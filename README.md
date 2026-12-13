# offside

ギャグのJリーグ UI ライブラリです。CSS を1行読み込むだけで、チーム別の色と丸っこい見た目の部品が使えます。依存はありません。

デモ: GitHub Pages で `index.html` を出します(設定の手順は「開発者向け」にあります)。

> **これは Jリーグや各クラブの公式のものではありません。** ファンが作ったギャグのライブラリです。ロゴ・エンブレム・マスコットは含みません。使っているのは、Jリーグ ブランドガイドに載っているクラブカラーの値だけです。

## 読み込む

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/yuta-01/offside@v0.1.0/offside.css" />
<script src="https://cdn.jsdelivr.net/gh/yuta-01/offside@v0.1.0/offside.js" defer></script>
```

- 見た目・色・CSS の動きは `offside.css` の1行だけで出ます
- `offside.js` は足すと、クリックなどの反応(キーボード操作・モーダルの開閉・イベント)が付きます。なくても表示は同じです
- タグ `v0.1.0` を切るまでは、`@v0.1.0` を `@main` に変えれば動きます

## テーマ(クラブの色)

何も付けないと、Jリーグのリーグカラー(黒と白)です。`data-club` にスラッグを付けると、その中の色がクラブの色になります。J1・J2・J3 の60クラブがあります。

```html
<body data-club="niigata">…</body>
<section data-club="kashiwa">…この中だけ柏の色…</section>
```

- スラッグは jleague.jp のクラブの URL(`https://www.jleague.jp/club/<スラッグ>/`)と同じです。一覧は `scripts/clubs.mjs` にあります
- クラブの色は、`--j-primary`・`--j-secondary`・`--j-shade` の変数になります。自分の CSS でも `var(--j-primary)` で使えます
- 色の上の文字は `--j-on-primary` を使います。黒と白のうち、コントラスト比の高いほうを選んでいます(黄色のクラブでも読めます)
- 色の値は [Jリーグ ブランドガイド](https://brand.jleague.jp/en/visual-identity/color/club-colors-gradient/)のものです。J2・J3 のクラブで Secondary Color がないところは、Shade を公式の頁と同じ式で出しています

## 6つの部品

部品は `j-` で始まるタグです。属性とスロットの名前は Web Awesome に合わせています。

| 部品 | 属性 | スロット | 見た目 |
|---|---|---|---|
| `<j-shoot>` | `appearance="accent\|outlined\|plain"`、`size="small\|medium\|large"`、`without-ball`、`disabled` | 既定、`start`、`end` | 押すとボールが飛ぶボタン |
| `<j-card>` | `type="yellow\|red"` | 既定、`label` | 審判がカードを出す |
| `<j-var>` | `open`、`label` | 既定、`label`、`footer` | 「VAR確認中」のモーダル |
| `<j-added-time>` | `minutes`(既定 3) | 既定(読み上げ用の文) | 「+3」の掲示板。終わりそうで終わらない |
| `<j-offside>` | `code`(例: 404) | 既定、`label`、`footer` | 旗が上がるエラー画面 |
| `<j-promotion>` | `aria-current="page"`、`aria-disabled="true"`(子に付ける) | 既定、`previous`、`next` | 昇格・降格のページ送り |

```html
<j-shoot>シュート</j-shoot>
<j-card type="red"><span slot="label">退場</span>やりすぎです。</j-card>
<j-added-time minutes="5"></j-added-time>
```

`offside.js` を読み込むと、次の反応が付きます。

- `<j-shoot>`: Enter と Space で押せます
- `<j-var>`: `show()` / `hide()` / `open`。Esc と外側のクリックで閉じます。イベントは `j-show`・`j-after-show`・`j-hide`・`j-after-hide`・`j-request-close` です
- `<j-promotion>`: `page`。送ると `j-page-change` が出ます

`prefers-reduced-motion: reduce` のときは、動きを止めます。

## イージングの変数

名前はサッカー用語です。`transition` や `animation` の速さの変化に使えます。

```css
.card {
  transition: transform var(--j-duration) var(--j-ease-counter);
}
```

| 変数 | 動き |
|---|---|
| `--j-ease-counter` | 一気に出て、ゴール前でふわっと止まる |
| `--j-ease-bus` | ゴール前に居座り、最後に慌てて動く |
| `--j-ease-dive` | ためてから大げさに倒れ込み、転がる |
| `--j-ease-pass` | 素直に出して素直に止める。いちばん普通 |
| `--j-ease-header` | 当てて少し行き過ぎ、すっと戻る |
| `--j-ease-dribble` | 細かく刻んで進む(`steps(6, end)`) |
| `--j-ease-var` | 同じ速さで淡々と(`linear`) |

`--j-duration`(160ms)は、動きの長さの基準です。

## 開発者向け

```sh
npm test    # scripts/check-css.mjs。変数・テーマ・部品・色のコントラストを確かめます
```

- `offside.css` のクラブのテーマの節は、`scripts/build-themes.mjs` が `scripts/clubs.mjs` から書きます。手で直しません
- デモは `index.html`(リポジトリ直下)です。読み込む版は `demo/demo.js` の `VERSION` の1か所で決まります
- `examples/` に、各機能の見本のページがあります

### GitHub Pages でデモを出す

1. GitHub のリポジトリで **Settings → Pages** を開きます
2. **Build and deployment** の Source を **Deploy from a branch** にします
3. Branch を `main`、フォルダを `/ (root)` にして **Save** します
4. 数分後、`https://yuta-01.github.io/offside/` で `index.html` が開きます

### リリース

1. `package.json` の `version` を確かめます(今は 0.1.0)
2. `git tag v0.1.0 && git push origin v0.1.0` でタグを切ります
3. `demo/demo.js` の `VERSION` を `"v0.1.0"` にします
4. 読み込みのURLが開くことを確かめます: `https://cdn.jsdelivr.net/gh/yuta-01/offside@v0.1.0/offside.css`

jsDelivr は、タグを切ればそのまま配ります(登録は要りません)。npm には、反応を見てから出します。

## ライセンス

[MIT](LICENSE)
