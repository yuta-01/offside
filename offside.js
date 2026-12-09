/* offside.js — offside.css の部品に、クリックなどの反応を足します。
 *
 * <link rel="stylesheet" href="offside.css" />
 * <script src="offside.js" defer></script>   (type="module" でも動きます)
 *
 * 依存はありません。素の Custom Elements です。
 * シャドウ DOM は使いません。見た目は offside.css だけで決まり、この JS を
 * 読み込まなくても表示は同じです。JS は属性(role・tabindex・aria-*)と動きだけを足します。
 *
 * 部品とイベント(名前は Web Awesome の付け方に合わせ、頭を j- にしています):
 *   <j-shoot>      押すとボールが飛ぶ。Enter と Space で押せる。click はそのまま使える。
 *   <j-var>        モーダル。show() / hide() / open。Esc と外側のクリックで閉じる。
 *                  j-show・j-after-show・j-hide・j-after-hide・j-request-close
 *   <j-promotion>  ページ送り。page。送ると j-page-change を出す。
 *
 * prefers-reduced-motion のときは、JS で足す動きも出しません。 */

(() => {
"use strict";

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const emit = (el, name, detail = {}, cancelable = false) =>
  el.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, cancelable, detail }));

// <head> で読み込むと、部品の子はまだ読まれていません。読み終わってから動かします。
const whenParsed = (fn) => {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fn, { once: true });
  } else {
    fn();
  }
};

const define = (name, cls) => {
  if (!customElements.get(name)) customElements.define(name, cls);
};

// Tab で止まれる要素。
const TABBABLE = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "[contenteditable]:not([contenteditable=false])",
  "[tabindex]",
].join(",");

const tabbables = (root) =>
  [...root.querySelectorAll(TABBABLE)].filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.hasAttribute("disabled") &&
      !el.closest("[inert]") &&
      el.getClientRects().length > 0,
  );

/* --- j-shoot: ボタン ------------------------------------------------------ */

class JShoot extends HTMLElement {
  static observedAttributes = ["disabled"];

  connectedCallback() {
    if (!this.hasAttribute("role")) this.setAttribute("role", "button");
    this.#syncDisabled();
    if (this.#ready) return;
    this.#ready = true;
    this.addEventListener("keydown", this.#onKeydown);
    this.addEventListener("keyup", this.#onKeyup);
    this.addEventListener("click", this.#onClick, true);
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#syncDisabled();
  }

  get disabled() {
    return this.hasAttribute("disabled");
  }

  set disabled(value) {
    this.toggleAttribute("disabled", Boolean(value));
  }

  #ready = false;
  #spaceDown = false;

  #syncDisabled() {
    if (this.disabled) {
      this.setAttribute("aria-disabled", "true");
      this.setAttribute("tabindex", "-1");
    } else {
      this.removeAttribute("aria-disabled");
      if (this.getAttribute("tabindex") === "-1" || !this.hasAttribute("tabindex")) {
        this.setAttribute("tabindex", "0");
      }
    }
  }

  // ボタンと同じく、Enter は押したとき、Space は離したときに押す。
  #onKeydown = (e) => {
    if (e.target !== this || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) this.click();
    } else if (e.key === " ") {
      e.preventDefault(); // ページが下に流れないように
      this.#spaceDown = true;
    }
  };

  #onKeyup = (e) => {
    if (e.target !== this || e.key !== " " || !this.#spaceDown) return;
    this.#spaceDown = false;
    e.preventDefault();
    this.click();
  };

  // 使えないときは click を止める。使えるときは、ボールを飛ばすだけで click は通す。
  #onClick = (e) => {
    if (this.disabled) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    this.#kick();
  };

  // ボール(::after)が右上へ飛んでいき、少しして足元に戻る。
  #kick() {
    if (reducedMotion() || this.hasAttribute("without-ball")) return;
    if (typeof this.animate !== "function") return;
    try {
      this.animate(
        [
          { transform: "translate(0, 0) rotate(0)", opacity: 1, offset: 0 },
          { transform: "translate(0.6em, -1.4em) rotate(240deg)", opacity: 1, offset: 0.25 },
          { transform: "translate(3.2em, -2.6em) rotate(720deg) scale(0.4)", opacity: 0, offset: 0.6 },
          { transform: "translate(0, 0.6em) scale(0.6)", opacity: 0, offset: 0.61 },
          { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 1 },
        ],
        {
          pseudoElement: "::after",
          duration: 900,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)", // --j-ease-counter と同じ
        },
      );
    } catch {
      // ::after を動かせない古いブラウザでは、動きなしで押せるだけにします。
    }
  }
}

/* --- j-var: モーダル ------------------------------------------------------ */

// 開いている j-var。最後に開いたものだけが Esc と外側のクリックを受けます。
const openVars = [];
const topVar = () => openVars[openVars.length - 1];

let globalListeners = false;
const listenGlobally = () => {
  if (globalListeners) return;
  globalListeners = true;
  document.addEventListener("keydown", (e) => topVar()?.handleKeydown(e));
  // capture で受けるので、開いたときのクリックそのものでは閉じません。
  document.addEventListener("click", (e) => topVar()?.handleOutsideClick(e), true);
  document.addEventListener("focusin", (e) => topVar()?.handleFocusin(e), true);
};

class JVar extends HTMLElement {
  static observedAttributes = ["open", "label"];

  connectedCallback() {
    if (!this.hasAttribute("role")) this.setAttribute("role", "dialog");
    if (!this.hasAttribute("aria-modal")) this.setAttribute("aria-modal", "true");
    if (!this.hasAttribute("tabindex")) this.setAttribute("tabindex", "-1");
    whenParsed(() => this.#syncLabel());
    listenGlobally();
    if (this.open) this.#opened();
  }

  disconnectedCallback() {
    this.#forget();
  }

  attributeChangedCallback(name, before, after) {
    if (!this.isConnected) return;
    if (name === "label") return this.#syncLabel();
    if ((before === null) === (after === null)) return;
    if (after !== null) this.#opened();
    else this.#closed();
  }

  get open() {
    return this.hasAttribute("open");
  }

  set open(value) {
    this.toggleAttribute("open", Boolean(value));
  }

  /** 開きます。 */
  show() {
    this.open = true;
  }

  /** 閉じます。 */
  hide() {
    this.open = false;
  }

  // 「VAR確認中」が終わって、中身が出たか。
  get checking() {
    return this.getAttribute("aria-busy") === "true";
  }

  #returnFocus = null;
  #checkTimer = 0;

  #syncLabel() {
    const slotted = this.querySelector(':scope > [slot="label"]');
    if (slotted) {
      if (!slotted.id) slotted.id = `j-var-label-${Math.random().toString(36).slice(2, 8)}`;
      if (!this.hasAttribute("aria-label")) this.setAttribute("aria-labelledby", slotted.id);
    } else if (this.hasAttribute("label") && !this.hasAttribute("aria-labelledby")) {
      this.setAttribute("aria-label", this.getAttribute("label"));
    }
  }

  #opened() {
    if (openVars.includes(this)) return;
    openVars.push(this);
    const active = document.activeElement;
    this.#returnFocus = active && active !== document.body && !this.contains(active) ? active : null;

    emit(this, "j-show");
    // 中のフォーカスは、まず箱そのものに置きます(中身は「VAR確認中」の下にあるため)。
    const auto = this.querySelector("[autofocus]");
    (auto ?? this).focus({ preventScroll: true });

    this.setAttribute("aria-busy", "true");
    clearTimeout(this.#checkTimer);
    this.#waitForCheck().then(() => {
      if (!this.open) return;
      this.removeAttribute("aria-busy");
      emit(this, "j-after-show");
    });
  }

  // offside.css の「VAR確認中」(j-var-check)が終わるのを待ちます。
  #waitForCheck() {
    if (reducedMotion()) return Promise.resolve();
    const check =
      typeof this.getAnimations === "function" &&
      this.getAnimations({ subtree: true }).find((a) => a.animationName === "j-var-check");
    if (check) return check.finished.catch(() => {});
    return new Promise((done) => {
      this.#checkTimer = setTimeout(done, 2400); // CSS と同じ長さ
    });
  }

  #closed() {
    if (!openVars.includes(this)) return;
    this.#forget();
    this.removeAttribute("aria-busy");
    emit(this, "j-hide");
    const target = this.#returnFocus;
    this.#returnFocus = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
    emit(this, "j-after-hide");
  }

  #forget() {
    clearTimeout(this.#checkTimer);
    const i = openVars.indexOf(this);
    if (i >= 0) openVars.splice(i, 1);
  }

  // 閉じてよいかを聞いてから閉じます(j-request-close を止めると閉じません)。
  requestClose(source) {
    if (emit(this, "j-request-close", { source }, true)) this.hide();
  }

  handleKeydown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      this.requestClose("keyboard");
    } else if (e.key === "Tab") {
      this.#trapTab(e);
    }
  }

  handleOutsideClick(e) {
    if (e.composedPath().includes(this)) {
      const closer = e.target instanceof Element && e.target.closest('[data-var="close"]');
      if (closer && this.contains(closer)) this.requestClose("close-button");
      return;
    }
    // 幕の後ろは押させません。
    e.preventDefault();
    e.stopPropagation();
    this.requestClose("overlay");
  }

  handleFocusin(e) {
    if (this.contains(e.target)) return;
    (tabbables(this)[0] ?? this).focus({ preventScroll: true });
  }

  // Tab で中を一周します。
  #trapTab(e) {
    const list = tabbables(this);
    if (list.length === 0) {
      e.preventDefault();
      this.focus({ preventScroll: true });
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    const inside = this.contains(active);
    if (e.shiftKey && (active === first || active === this || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }
}

// data-var="open 番号" の付いたものを押すと、その id の j-var が開きます。
// (Web Awesome の data-dialog="open …" と同じ形です。)
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const opener = e.target instanceof Element && e.target.closest('[data-var^="open "]');
    if (!opener) return;
    const id = opener.getAttribute("data-var").slice(5).trim();
    const target = document.getElementById(id);
    if (target instanceof JVar) target.show();
  });
}

/* --- j-promotion: ページ送り ---------------------------------------------- */

class JPromotion extends HTMLElement {
  connectedCallback() {
    if (!this.hasAttribute("role")) this.setAttribute("role", "navigation");
    whenParsed(() => this.#sync());
    if (this.#ready) return;
    this.#ready = true;
    this.addEventListener("click", this.#onClick);
  }

  #ready = false;

  // 番号のページ(slot のない a / button)。
  get #pages() {
    return [...this.children].filter(
      (el) => !el.hasAttribute("slot") && (el.matches("a, button") || el.hasAttribute("aria-current")),
    );
  }

  get #current() {
    return this.#pages.find((el) => el.getAttribute("aria-current") === "page") ?? null;
  }

  #numberOf(el) {
    const n = Number.parseInt(el?.textContent ?? "", 10);
    return Number.isNaN(n) ? this.#pages.indexOf(el) + 1 : n;
  }

  /** 今いるページの番号(J1 なら 1)。ないときは 0。 */
  get page() {
    const cur = this.#current;
    return cur ? this.#numberOf(cur) : 0;
  }

  set page(value) {
    const el = this.#pages.find((p) => this.#numberOf(p) === Number(value));
    if (el) this.#go(el, "api");
  }

  #onClick = (e) => {
    const item = e.target instanceof Element && e.target.closest("j-promotion > *");
    if (!item || item.parentElement !== this) return;
    if (item.getAttribute("aria-disabled") === "true") {
      e.preventDefault();
      return;
    }
    const pages = this.#pages;
    const slot = item.getAttribute("slot");
    let to = null;
    if (slot === "previous" || slot === "next") {
      const i = pages.indexOf(this.#current);
      if (i < 0) return;
      to = pages[slot === "previous" ? i - 1 : i + 1] ?? null;
    } else if (pages.includes(item)) {
      to = item;
    }
    if (to) this.#go(to, slot ?? "page");
  };

  #go(el, source) {
    const from = this.#current;
    if (el === from) return;
    from?.removeAttribute("aria-current");
    el.setAttribute("aria-current", "page");
    this.#sync();
    this.#hop(el, from && this.#pages.indexOf(el) < this.#pages.indexOf(from) ? "up" : "down");
    emit(this, "j-page-change", {
      page: this.#numberOf(el),
      previousPage: from ? this.#numberOf(from) : 0,
      source,
    });
  }

  // 前後の送りは、端にいるときだけ使えないようにします。
  #sync() {
    const pages = this.#pages;
    const i = pages.indexOf(this.#current);
    if (i < 0) return;
    for (const [slot, off] of [
      ["previous", i === 0],
      ["next", i === pages.length - 1],
    ]) {
      for (const el of this.querySelectorAll(`:scope > [slot="${slot}"]`)) {
        if (off) {
          el.setAttribute("aria-disabled", "true");
          el.setAttribute("tabindex", "-1");
        } else if (el.getAttribute("aria-disabled") === "true") {
          el.removeAttribute("aria-disabled");
          el.removeAttribute("tabindex");
        }
      }
    }
  }

  // 昇格は下から上がってきて、降格は上から落ちてくる。
  #hop(el, direction) {
    if (reducedMotion() || typeof el.animate !== "function") return;
    const y = direction === "up" ? "0.6em" : "-0.6em";
    el.animate([{ transform: `translateY(${y}) scale(0.85)` }, { transform: "none" }], {
      duration: 400,
      easing: "cubic-bezier(0.34, 1.56, 0.64, 1)", // --j-ease-header と同じ
    });
  }
}

if (typeof customElements !== "undefined") {
  define("j-shoot", JShoot);
  define("j-var", JVar);
  define("j-promotion", JPromotion);
}
})();
