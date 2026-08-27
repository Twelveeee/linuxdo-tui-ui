// ==UserScript==
// @name         Linux DO · TUI Shell
// @namespace    https://github.com/Twelveeee/linuxdo-tui-ui
// @version      0.1.0
// @description  为 Linux DO 增加可切换的 TUI 外观、命令行与键鼠导航，同时保留 Discourse 原生交互。
// @author       Twelveeee, based on work by czm15053
// @homepageURL  https://github.com/Twelveeee/linuxdo-tui-ui
// @supportURL   https://github.com/Twelveeee/linuxdo-tui-ui/issues
// @downloadURL  https://raw.githubusercontent.com/Twelveeee/linuxdo-tui-ui/main/linuxdo-tui.user.js
// @updateURL    https://raw.githubusercontent.com/Twelveeee/linuxdo-tui-ui/main/linuxdo-tui.user.js
// @license      MIT
// @match        https://linux.do/*
// @grant        window.onurlchange
// @run-at       document-start
// @sandbox      DOM
// @noframes
// ==/UserScript==
(() => {
  // src/core/utils.js
  var INJECTED_ATTR = "data-linuxdo-tui-injected";
  function createElement(documentRef, tag, options = {}, children = []) {
    const element = documentRef.createElement(tag);
    if (options.className) element.className = options.className;
    if (options.text !== void 0) element.textContent = String(options.text);
    for (const [name, value] of Object.entries(options.attributes || {})) {
      if (value !== null && value !== void 0) element.setAttribute(name, String(value));
    }
    for (const [name, value] of Object.entries(options.dataset || {})) {
      if (value !== null && value !== void 0) element.dataset[name] = String(value);
    }
    if (options.injected !== false) element.setAttribute(INJECTED_ATTR, "true");
    for (const child of children.flat()) {
      if (child === null || child === void 0) continue;
      element.append(child?.nodeType ? child : documentRef.createTextNode(String(child)));
    }
    return element;
  }
  function textContent(node, fallback = "") {
    const value = node?.textContent?.replace(/\s+/g, " ").trim();
    return value || fallback;
  }
  function isVisible(element, windowRef = window) {
    if (!element || element.hidden) return false;
    const style = windowRef.getComputedStyle?.(element);
    return !style || style.display !== "none" && style.visibility !== "hidden";
  }
  function isEditable(target) {
    if (!target?.closest) return false;
    return Boolean(target.isContentEditable || target.closest(
      "input, textarea, select, [role='textbox'], [contenteditable]:not([contenteditable='false']), .d-editor-input, #reply-control"
    ));
  }
  var NATIVE_CONTROL_SELECTOR = [
    "a[href]",
    "button",
    "summary",
    "[role='button']",
    "[role='link']",
    "[role='menuitem']",
    "[role='tab']",
    "[role='checkbox']",
    "[role='radio']",
    "[role='switch']",
    "[role='combobox']"
  ].join(", ");
  var OPEN_LAYER_SELECTOR = [
    "dialog[open]",
    "[role='dialog']",
    ".d-modal",
    ".modal",
    ".fk-d-menu",
    "#reply-control:not(.closed):not([aria-hidden='true'])"
  ].join(", ");
  function isTreeVisible(element, windowRef) {
    for (let current = element; current?.nodeType === 1; current = current.parentElement) {
      if (current.hidden || current.getAttribute("aria-hidden") === "true") return false;
      const style = windowRef?.getComputedStyle?.(current);
      if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    }
    const rect = element.getBoundingClientRect?.();
    const hasRenderedBox = rect && rect.width > 0 && rect.height > 0;
    const jsdom = /jsdom/i.test(windowRef?.navigator?.userAgent || "");
    if (rect && !hasRenderedBox && !jsdom) return false;
    return true;
  }
  function isNativeControl(target) {
    return Boolean(target?.closest?.(NATIVE_CONTROL_SELECTOR));
  }
  function isModalContext(target, documentRef = target?.ownerDocument || globalThis.document, windowRef = documentRef?.defaultView || globalThis.window) {
    const local = target?.closest?.(OPEN_LAYER_SELECTOR);
    if (local && isTreeVisible(local, windowRef)) return true;
    const layers = documentRef?.querySelectorAll?.(OPEN_LAYER_SELECTOR) || [];
    return [...layers].some((layer) => isTreeVisible(layer, windowRef));
  }
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  function normalizedPathname(value) {
    try {
      const url = new URL(value, "https://linux.do");
      return `${url.pathname.replace(/\/$/, "") || "/"}${url.search}`;
    } catch {
      return "/";
    }
  }
  function safeTag(value) {
    const tag = String(value || "").trim();
    return /^[\p{L}\p{N}_+.-]{1,64}$/u.test(tag) ? tag : "";
  }

  // src/features/composer.js
  var ComposerModule = class {
    constructor({ adapter, documentRef = document, windowRef = window, onModeChange, getReturnFocus } = {}) {
      this.adapter = adapter;
      this.document = documentRef;
      this.window = windowRef;
      this.onModeChange = onModeChange;
      this.getReturnFocus = getReturnFocus;
      this.composer = null;
      this.open = false;
      this.returnFocus = null;
    }
    isComposerOpen(composer) {
      if (!composer || composer.classList.contains("closed") || composer.getAttribute("aria-hidden") === "true") return false;
      return isVisible(composer, this.window);
    }
    update() {
      const composer = this.adapter.getComposer();
      const open = this.isComposerOpen(composer);
      if (this.composer && this.composer !== composer) this.composer.classList.remove("tui-composer");
      this.composer = composer;
      composer?.classList.toggle("tui-composer", open);
      this.document.documentElement.classList.toggle("tui-composer-open", open);
      this.document.body?.classList.toggle("tui-composer-open", open);
      if (open && !this.open) {
        this.open = true;
        const active = this.document.activeElement;
        this.returnFocus = active && active !== this.document.body && active !== this.document.documentElement && !active.closest?.("#reply-control, .composer-container, .composer-popup") ? active : this.getReturnFocus?.();
        this.onModeChange?.("insert", "reply editor active · Esc normal · mouse enabled");
        this.window.setTimeout(() => this.adapter.getComposerInput(composer)?.focus(), 0);
      } else if (!open && this.open) {
        this.open = false;
        this.onModeChange?.("normal");
        const returnFocus = this.returnFocus;
        this.returnFocus = null;
        if (returnFocus?.isConnected) {
          this.window.setTimeout(() => returnFocus.focus?.({ preventScroll: true }), 0);
        }
      }
    }
    destroy() {
      this.composer?.classList.remove("tui-composer");
      this.document.documentElement.classList.remove("tui-composer-open");
      this.document.body?.classList.remove("tui-composer-open");
      this.composer = null;
      this.open = false;
      this.returnFocus = null;
    }
  };

  // src/features/topic-list.js
  function rowState(row) {
    if (row.classList.contains("pinned")) return "◆";
    if (row.classList.contains("unseen-topic")) return "●";
    if (row.classList.contains("closed")) return "×";
    return "○";
  }
  function rowMetadata(row) {
    const authorLink = row.querySelector(".posters a[data-user-card], .posters a");
    const author = authorLink?.getAttribute("data-user-card") || authorLink?.querySelector("img")?.getAttribute("alt") || textContent(authorLink);
    const category = textContent(row.querySelector(".badge-category__name, .category-name"));
    const tags = [...row.querySelectorAll(".discourse-tag")].map((tag) => textContent(tag)).filter(Boolean);
    return [author, category, ...tags].filter(Boolean).join(" · ");
  }
  function rowAuthor(row) {
    const authorLink = row.querySelector(".posters a[data-user-card], .posters a");
    return authorLink?.getAttribute("data-user-card") || authorLink?.querySelector("img")?.getAttribute("alt") || textContent(authorLink);
  }
  var TopicListModule = class {
    constructor({ adapter, documentRef = document, windowRef = window } = {}) {
      this.adapter = adapter;
      this.document = documentRef;
      this.window = windowRef;
      this.mounted = false;
      this.signatures = /* @__PURE__ */ new Map();
      this.authorLabels = /* @__PURE__ */ new Map();
      this.newRowTimers = /* @__PURE__ */ new Map();
      this.initialized = false;
    }
    mount() {
      this.mounted = true;
      this.document.documentElement.classList.add("tui-route-list");
      this.document.body?.classList.add("tui-route-list");
      this.update();
    }
    update() {
      if (!this.mounted) return;
      const rows = this.adapter.getTopicRows();
      const body = this.document.querySelector(".topic-list-body");
      if (rows.length) body?.setAttribute("role", "listbox");
      else body?.removeAttribute("role");
      this.renderListState(body, rows.length);
      const previousKeys = new Set(this.signatures.keys());
      const liveKeys = /* @__PURE__ */ new Set();
      for (const row of rows) {
        const key = this.adapter.getRowKey(row);
        if (!key) continue;
        const title = textContent(row.querySelector("a.title, a.raw-topic-link"));
        const signature = [rowState(row), title, rowMetadata(row), row.querySelectorAll(".discourse-tag").length].join("");
        const previous = this.signatures.get(String(key));
        if (previous?.node !== row || previous.signature !== signature || !this.hasCompleteDecoration(row)) {
          this.decorate(row);
          this.signatures.set(String(key), { node: row, signature });
        }
        if (this.initialized && !previousKeys.has(String(key))) this.highlightNewRow(row, String(key));
        liveKeys.add(String(key));
      }
      for (const key of this.signatures.keys()) if (!liveKeys.has(key)) this.signatures.delete(key);
      for (const link of this.authorLabels.keys()) if (!link.isConnected) this.authorLabels.delete(link);
      for (const notice of this.document.querySelectorAll(".alert-global-notice")) notice.classList.add("tui-system-notice");
      for (const banner of this.document.querySelectorAll(".welcome-banner.--location-above-topic-content, .welcome-banner")) {
        banner.classList.add("tui-welcome-banner");
      }
      for (const update of this.adapter.getTopicUpdateNotices()) {
        update.classList.add("tui-update-notice");
        this.adapter.getTopicUpdateAction(update)?.classList.add("tui-update-notice-action");
      }
      this.initialized = true;
    }
    renderListState(body, rowCount) {
      if (!body) return;
      const loading = !rowCount && this.adapter.isTopicListLoading();
      const kind = rowCount ? "" : loading ? "loading" : "empty";
      const existing = [...body.querySelectorAll(":scope > [data-tui-list-state]")];
      if (existing.length && existing.every((node) => node.dataset.tuiListState === kind)) return;
      existing.forEach((node) => node.remove());
      if (!kind) return;
      if (kind === "loading") {
        for (let index = 0; index < 6; index += 1) {
          const row = createElement(this.document, "tr", {
            className: "tui-list-state tui-list-skeleton",
            attributes: index === 0 ? { role: "status", "aria-label": "Loading sessions" } : { "aria-hidden": "true" },
            dataset: { tuiListState: "loading" }
          }, [createElement(this.document, "td", { attributes: { colspan: "5" } }, [
            createElement(this.document, "span", { className: "tui-skeleton-id" }),
            createElement(this.document, "span", { className: "tui-skeleton-title" }),
            createElement(this.document, "span", { className: "tui-skeleton-meta" })
          ])]);
          body.appendChild(row);
        }
        return;
      }
      body.appendChild(createElement(this.document, "tr", {
        className: "tui-list-state tui-list-empty",
        attributes: { role: "status" },
        dataset: { tuiListState: "empty" }
      }, [createElement(this.document, "td", { attributes: { colspan: "5" } }, [
        createElement(this.document, "span", { text: "No sessions match this filter. " }),
        createElement(this.document, "a", { text: "Return to latest", attributes: { href: "/latest" } })
      ])]));
    }
    highlightNewRow(row, key) {
      let reducedMotion = false;
      try {
        reducedMotion = Boolean(this.window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      } catch {
        reducedMotion = false;
      }
      if (reducedMotion) return;
      this.window.clearTimeout(this.newRowTimers.get(key));
      row.classList.add("tui-new-session");
      this.newRowTimers.set(key, this.window.setTimeout(() => {
        row.classList.remove("tui-new-session");
        this.newRowTimers.delete(key);
      }, 500));
    }
    hasCompleteDecoration(row) {
      const main = row.querySelector(".main-link") || row.firstElementChild;
      if (!row.classList.contains("tui-session-row") || !main) return false;
      if (!main.querySelector(":scope > .tui-row-prompt") || !main.querySelector(":scope > .tui-row-meta")) return false;
      const tags = [...main.querySelectorAll(".discourse-tag")];
      if (tags.some((tag, index) => tag.classList.contains("tui-mobile-overflow-tag") !== index > 0)) return false;
      if (tags.length > 1 && !main.querySelector(".tui-mobile-tags-toggle")) return false;
      const posters = row.querySelector(".posters");
      if (posters && !posters.hasAttribute("data-tui-author")) return false;
      return [...posters?.querySelectorAll("a") || []].every(
        (link) => link.hasAttribute("data-tui-author") && Boolean(link.getAttribute("aria-label") || textContent(link))
      );
    }
    decorate(row) {
      const key = this.adapter.getRowKey(row);
      if (!key) return;
      row.classList.add("tui-session-row");
      row.dataset.tuiSelectable = "true";
      row.dataset.tuiKey = `topic:${key}`;
      row.setAttribute("role", "option");
      const main = row.querySelector(".main-link") || row.firstElementChild;
      if (!main) return;
      let prompt = main.querySelector(":scope > .tui-row-prompt");
      if (!prompt) {
        prompt = createElement(this.document, "span", {
          className: "tui-row-prompt",
          attributes: { "aria-hidden": "true" }
        });
        main.prepend(prompt);
      }
      prompt.textContent = "";
      prompt.dataset.tuiState = rowState(row);
      main.querySelector(":scope > .tui-row-id")?.remove();
      let meta = main.querySelector(":scope > .tui-row-meta");
      if (!meta) {
        meta = createElement(this.document, "div", { className: "tui-row-meta" });
        main.appendChild(meta);
      }
      meta.textContent = rowMetadata(row);
      const nativeMeta = main.querySelector(":scope > .link-bottom-line");
      row.classList.toggle("tui-has-native-meta", Boolean(textContent(nativeMeta)));
      const tags = [...row.querySelectorAll(".discourse-tag")];
      tags.forEach((tag, index) => {
        const overflow = index > 0;
        tag.classList.toggle("tui-mobile-overflow-tag", overflow);
        if (tag.parentElement?.matches("li")) tag.parentElement.classList.toggle("tui-mobile-overflow-item", overflow);
      });
      const tagsHost = nativeMeta?.querySelector(".discourse-tags") || nativeMeta || row.querySelector(".link-top-line");
      let tagsToggle = main.querySelector(".tui-mobile-tags-toggle");
      if (tags.length > 1 && !tagsToggle) {
        tagsToggle = createElement(this.document, "button", {
          className: "tui-mobile-tags-toggle",
          text: `+${tags.length - 1} tags`,
          attributes: { type: "button", "aria-expanded": "false", "aria-label": `Show ${tags.length - 1} more tags` }
        });
        tagsToggle.addEventListener("click", (event) => {
          event.stopPropagation();
          const expanded = row.classList.toggle("tui-mobile-tags-open");
          const hiddenCount = Math.max(0, row.querySelectorAll(".discourse-tag").length - 1);
          tagsToggle.setAttribute("aria-expanded", String(expanded));
          tagsToggle.textContent = expanded ? "− tags" : `+${hiddenCount} tags`;
        });
        tagsHost?.appendChild(tagsToggle);
      } else if (tagsToggle) {
        tagsToggle.textContent = `+${Math.max(0, tags.length - 1)} tags`;
        tagsToggle.hidden = tags.length < 2;
      }
      const posters = row.querySelector(".posters");
      if (posters) {
        posters.dataset.tuiAuthor = rowAuthor(row);
        for (const link of posters.querySelectorAll("a")) {
          const author = link.getAttribute("data-user-card") || link.querySelector("img")?.getAttribute("alt") || textContent(link, "user");
          link.dataset.tuiAuthor = author;
          if (!this.authorLabels.has(link)) this.authorLabels.set(link, link.getAttribute("aria-label"));
          if (!link.getAttribute("aria-label")) link.setAttribute("aria-label", author);
        }
      }
    }
    unmount() {
      if (!this.mounted) return;
      this.mounted = false;
      this.document.documentElement.classList.remove("tui-route-list");
      this.document.body?.classList.remove("tui-route-list");
      this.initialized = false;
      this.signatures.clear();
      for (const timer of this.newRowTimers.values()) this.window.clearTimeout(timer);
      this.newRowTimers.clear();
      for (const [link, label] of this.authorLabels) {
        if (!link.isConnected) continue;
        if (label === null) link.removeAttribute("aria-label");
        else link.setAttribute("aria-label", label);
      }
      this.authorLabels.clear();
      this.document.querySelector(".topic-list-body")?.removeAttribute("role");
      for (const row of this.document.querySelectorAll(".tui-session-row")) {
        row.classList.remove("tui-session-row", "tui-selected", "tui-new-session", "tui-has-native-meta");
        delete row.dataset.tuiSelectable;
        delete row.dataset.tuiKey;
        row.removeAttribute("role");
        row.removeAttribute("aria-current");
        row.removeAttribute("tabindex");
        row.classList.remove("tui-mobile-tags-open");
        row.querySelector(".posters")?.removeAttribute("data-tui-author");
        for (const link of row.querySelectorAll(".posters a[data-tui-author]")) delete link.dataset.tuiAuthor;
        for (const tag of row.querySelectorAll(".tui-mobile-overflow-tag")) tag.classList.remove("tui-mobile-overflow-tag");
        for (const item of row.querySelectorAll(".tui-mobile-overflow-item")) item.classList.remove("tui-mobile-overflow-item");
      }
      for (const node of this.document.querySelectorAll(
        ".tui-session-row [data-linuxdo-tui-injected='true'], .topic-list [data-linuxdo-tui-injected='true']"
      )) node.remove();
      for (const node of this.document.querySelectorAll(
        ".tui-system-notice, .tui-welcome-banner, .tui-update-notice, .tui-update-notice-action"
      )) {
        node.classList.remove(
          "tui-system-notice",
          "tui-welcome-banner",
          "tui-update-notice",
          "tui-update-notice-action"
        );
      }
    }
  };

  // src/features/transcript.js
  function postMeta(post) {
    const number = post.getAttribute("data-post-number") || textContent(post.querySelector(".linuxfloor"), "?").replace(/^#/, "");
    const author = textContent(
      post.querySelector(".topic-meta-data .full-name a, .names .full-name a, .names .username a, .names a"),
      "anonymous"
    );
    const time = textContent(post.querySelector(".relative-date, time, .post-date"), "");
    const replyNode = post.querySelector(".reply-to-tab, [data-reply-to-post-number]");
    const replyTo = textContent(replyNode, "");
    const replyToNumber = post.getAttribute("data-reply-to-post-number") || replyNode?.getAttribute("data-reply-to-post-number") || replyNode?.getAttribute("data-post-number") || replyTo.match(/#(\d+)/)?.[1] || "";
    return { number, author, time, replyTo, replyToNumber };
  }
  function mediaLabel(image, source) {
    const alt = image.getAttribute("alt")?.trim();
    if (!source || source.startsWith("data:")) return alt || "image";
    try {
      const url = new URL(source, "https://linux.do");
      const filename = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1) || "");
      return filename || url.href;
    } catch {
      return alt || source;
    }
  }
  var TranscriptModule = class {
    constructor({ adapter, shell, documentRef = document, windowRef = window } = {}) {
      this.adapter = adapter;
      this.shell = shell;
      this.document = documentRef;
      this.window = windowRef;
      this.mounted = false;
      this.signatures = /* @__PURE__ */ new Map();
      this.mediaTabIndex = /* @__PURE__ */ new Map();
    }
    mount() {
      this.mounted = true;
      this.document.documentElement.classList.add("tui-route-topic");
      this.document.body?.classList.add("tui-route-topic");
      this.update();
    }
    update() {
      if (!this.mounted) return;
      const posts = this.adapter.getTopicPosts();
      const metadata = posts.map((post) => postMeta(post));
      const liveKeys = /* @__PURE__ */ new Set();
      posts.forEach((post, index) => {
        const meta = metadata[index];
        const key = String(meta.number || index);
        const rail = meta.number === "1" ? "›" : index === posts.length - 1 ? "└─" : meta.replyToNumber ? "├─" : "│";
        const media = [...post.querySelectorAll(".cooked img")].map((image) => image.getAttribute("src") || "").join("|");
        const signature = [meta.number, meta.author, meta.time, meta.replyToNumber, rail, media].join("");
        const previous = this.signatures.get(key);
        if (previous?.node !== post || previous.signature !== signature || !this.hasCompleteDecoration(post)) {
          this.decorate(post, meta, rail);
          this.signatures.set(key, { node: post, signature });
        }
        liveKeys.add(key);
      });
      for (const key of this.signatures.keys()) if (!liveKeys.has(key)) this.signatures.delete(key);
      this.decorateSupplementalContent();
      this.updateContext();
    }
    hasCompleteDecoration(post) {
      if (!post.classList.contains("tui-transcript-post")) return false;
      const article = post.querySelector("article") || post;
      const body = post.querySelector(".topic-body") || article;
      const line = body.querySelector(".topic-meta-data, :scope > .tui-post-line");
      if (!article.querySelector(":scope > .tui-conversation-rail") || line && (!line.classList.contains("tui-post-line") || !line.querySelector(":scope > .tui-post-number, .linuxfloor"))) return false;
      return [...post.querySelectorAll(".cooked img")].every(
        (image) => image.closest("a[href]") || image.tabIndex === 0 && image.previousElementSibling?.classList.contains("tui-media-link")
      );
    }
    decorate(post, meta, railGlyph) {
      if (!meta.number) return;
      post.classList.add("tui-transcript-post");
      post.dataset.tuiSelectable = "true";
      post.dataset.tuiKey = `post:${meta.number}`;
      post.setAttribute("role", "article");
      const article = post.querySelector("article") || post;
      let rail = article.querySelector(":scope > .tui-conversation-rail");
      if (!rail) {
        rail = createElement(this.document, "div", { className: "tui-conversation-rail", attributes: { "aria-hidden": "true" } });
        article.prepend(rail);
      }
      rail.textContent = railGlyph;
      rail.dataset.reply = meta.replyToNumber ? "true" : "false";
      const body = post.querySelector(".topic-body") || article;
      let line = body.querySelector(".topic-meta-data");
      if (line) {
        line.classList.add("tui-post-line");
        let number = line.querySelector(":scope > .tui-post-number, .linuxfloor");
        if (!number) {
          number = createElement(this.document, "span", { className: "tui-post-number", text: `#${meta.number}` });
          line.prepend(number);
        }
      }
      this.decorateMedia(post);
    }
    decorateMedia(post) {
      for (const image of post.querySelectorAll(".cooked img")) {
        if (!this.mediaTabIndex.has(image)) this.mediaTabIndex.set(image, image.getAttribute("tabindex"));
        if (!image.closest("a[href]")) {
          image.tabIndex = 0;
          let fallback = image.previousElementSibling?.classList.contains("tui-media-link") ? image.previousElementSibling : image.nextElementSibling;
          if (!fallback?.classList.contains("tui-media-link")) {
            const source = image.currentSrc || image.getAttribute("src") || "";
            fallback = createElement(this.document, "a", {
              className: "tui-media-link",
              text: `[media] ${mediaLabel(image, source)}`,
              attributes: { href: source, title: source, target: "_blank", rel: "noopener noreferrer" }
            });
          }
          image.before(fallback);
        }
      }
    }
    decorateSupplementalContent() {
      for (const notice of this.document.querySelectorAll(".post-notice")) {
        if (!notice.closest(".topic-post")) continue;
        notice.classList.add("tui-post-notice");
      }
      for (const post of this.document.querySelectorAll(".tui-transcript-post")) {
        for (const area of post.querySelectorAll(".post-menu-area, .post__menu-area")) {
          area.classList.add("tui-post-actions");
        }
        for (const controls of post.querySelectorAll(
          ".post-controls, nav[aria-label='帖子操作'], nav[aria-label='Post actions'], nav[aria-label='Post controls'], [role='toolbar'][aria-label='帖子操作'], [role='toolbar'][aria-label='Post actions']"
        )) controls.classList.add("tui-post-actions-bar");
      }
      for (const body of this.document.querySelectorAll(".topic-list-body")) {
        if (body.closest(".cooked")) continue;
        body.classList.add("tui-related-topics");
        const table = body.closest(".topic-list");
        table?.classList.add("tui-related-topics-table");
        for (const row of body.querySelectorAll(":scope > .topic-list-item, :scope > tr")) {
          row.classList.add("tui-related-topic-row");
        }
      }
    }
    describe(post) {
      if (!post) return { title: this.adapter.getTopicTitle(), count: this.adapter.getTopicPosts().length };
      const meta = postMeta(post);
      return {
        title: this.adapter.getTopicTitle(),
        postNumber: meta.number,
        author: meta.author,
        time: meta.time,
        replyTo: meta.replyTo,
        count: this.adapter.getTopicPosts().length
      };
    }
    updateContext(post) {
      this.shell.updateContext(this.describe(post || this.document.querySelector(".tui-transcript-post.tui-selected")));
    }
    findPost(number) {
      return this.adapter.getTopicPosts().find((post) => String(post.getAttribute("data-post-number")) === String(number)) || null;
    }
    unmount() {
      if (!this.mounted) return;
      this.mounted = false;
      this.document.documentElement.classList.remove("tui-route-topic");
      this.document.body?.classList.remove("tui-route-topic");
      this.signatures.clear();
      for (const [image, tabindex] of this.mediaTabIndex) {
        if (tabindex === null) image.removeAttribute("tabindex");
        else image.setAttribute("tabindex", tabindex);
      }
      this.mediaTabIndex.clear();
      for (const post of this.document.querySelectorAll(".tui-transcript-post")) {
        post.classList.remove("tui-transcript-post", "tui-selected");
        delete post.dataset.tuiSelectable;
        delete post.dataset.tuiKey;
        post.removeAttribute("role");
        post.removeAttribute("aria-current");
        post.removeAttribute("tabindex");
        post.querySelector(".topic-meta-data")?.classList.remove("tui-post-line");
      }
      for (const node of this.document.querySelectorAll(".tui-post-notice")) node.classList.remove("tui-post-notice");
      for (const node of this.document.querySelectorAll(".tui-post-actions")) node.classList.remove("tui-post-actions");
      for (const node of this.document.querySelectorAll(".tui-post-actions-bar")) node.classList.remove("tui-post-actions-bar");
      for (const node of this.document.querySelectorAll(".tui-related-topic-row")) node.classList.remove("tui-related-topic-row");
      for (const node of this.document.querySelectorAll(".tui-related-topics")) node.classList.remove("tui-related-topics");
      for (const node of this.document.querySelectorAll(".tui-related-topics-table")) node.classList.remove("tui-related-topics-table");
      for (const node of this.document.querySelectorAll(
        ".tui-conversation-rail, .tui-post-line[data-linuxdo-tui-injected='true'], .tui-post-number, .tui-media-link"
      )) node.remove();
    }
  };

  // src/shell/command-registry.js
  var CommandRegistry = class {
    constructor(contextFactory) {
      this.contextFactory = contextFactory;
      this.commands = /* @__PURE__ */ new Map();
    }
    register(definition) {
      if (!definition?.name || typeof definition.execute !== "function") throw new TypeError("Invalid command");
      this.commands.set(definition.name, Object.freeze({ aliases: [], usage: `/${definition.name}`, ...definition }));
      for (const alias of definition.aliases || []) this.commands.set(alias, this.commands.get(definition.name));
      return this;
    }
    definitions() {
      return [...new Map([...this.commands.values()].map((item) => [item.name, item])).values()];
    }
    suggestions(line) {
      const prefix = String(line || "").replace(/^[:/]/, "").trimStart().split(/\s+/, 1)[0].toLowerCase();
      return this.definitions().filter((item) => !prefix || item.name.startsWith(prefix)).slice(0, 8);
    }
    parse(line) {
      const source = String(line || "").trim();
      if (source.length > 512) return { error: "Command is too long (512 characters maximum)" };
      if (!/^[:/]/.test(source)) return { error: "Commands start with / (: is also accepted)" };
      const body = source.slice(1).trim();
      if (!body) return { error: "Type a command · /help for commands" };
      const [name = "", ...args] = body.split(/\s+/);
      if (!/^[a-z][a-z-]{0,31}$/i.test(name)) return { error: `Invalid command: ${name}` };
      if (args.length > 64 || args.some((argument) => argument.length > 128)) {
        return { error: "Command arguments exceed the allowed length" };
      }
      return { name: name.toLowerCase(), args, rawArgs: body.slice(name.length).trim() };
    }
    execute(line) {
      const parsed = this.parse(line);
      if (parsed.error) return { status: "error", message: parsed.error };
      const command = this.commands.get(parsed.name);
      if (!command) return { status: "error", message: `Unknown command: /${parsed.name} · /help for commands` };
      try {
        return command.execute(this.contextFactory(), parsed.args, parsed.rawArgs) || { status: "success", message: `/${command.name} complete` };
      } catch (error) {
        return { status: "error", message: error?.message || `/${command.name} failed` };
      }
    }
  };
  function createDefaultCommands(contextFactory) {
    const registry = new CommandRegistry(contextFactory);
    const arity = (usage, minimum, maximum, execute) => (ctx, args, rawArgs) => args.length < minimum || args.length > maximum ? { status: "error", message: `Usage: ${usage}` } : execute(ctx, args, rawArgs);
    const navigation = ["latest", "hot", "new", "unread", "top", "categories"];
    for (const name of navigation) registry.register({
      name,
      description: `Go to ${name} topics`,
      execute: arity(`/${name}`, 0, 0, (ctx) => ctx.navigator.go(name))
    });
    registry.register({
      name: "refresh",
      description: "Merge new data into the current view",
      execute: arity("/refresh", 0, 0, (ctx) => ctx.refresh())
    });
    registry.register({
      name: "tag",
      usage: "/tag <name>",
      description: "Open a tag",
      execute: arity("/tag <name>", 1, 1, (ctx, args) => ctx.navigator.tag(args[0]))
    });
    registry.register({
      name: "search",
      usage: "/search <query>",
      description: "Open native search",
      execute: (ctx, _args, rawArgs) => ctx.search(rawArgs)
    });
    registry.register({ name: "open", description: "Open selected item", execute: arity("/open", 0, 0, (ctx) => ctx.open()) });
    registry.register({
      name: "reply",
      usage: "/reply [post]",
      description: "Reply using native composer",
      execute: arity("/reply [post]", 0, 1, (ctx, args) => ctx.reply(args[0]))
    });
    registry.register({ name: "back", description: "Go back", execute: arity("/back", 0, 0, (ctx) => ctx.navigator.back()) });
    registry.register({ name: "forward", description: "Go forward", execute: arity("/forward", 0, 0, (ctx) => ctx.navigator.forward()) });
    registry.register({
      name: "theme",
      usage: "/theme [codex|amber|paper|follow]",
      description: "Switch appearance",
      execute: arity("/theme [codex|amber|paper|follow]", 0, 1, (ctx, args) => ctx.theme(args[0]))
    });
    registry.register({
      name: "density",
      usage: "/density [compact|comfortable]",
      description: "Set row density",
      execute: arity("/density <compact|comfortable>", 1, 1, (ctx, args) => ctx.preference("density", args[0]))
    });
    registry.register({
      name: "media",
      usage: "/media [inline|focus|links]",
      description: "Set media display",
      execute: arity("/media <inline|focus|links>", 1, 1, (ctx, args) => ctx.preference("mediaMode", args[0]))
    });
    registry.register({ name: "native", description: "Use native content layout", execute: arity("/native", 0, 0, (ctx) => ctx.preference("contentMode", "native")) });
    registry.register({ name: "tui", description: "Use TUI content layout", execute: arity("/tui", 0, 0, (ctx) => ctx.preference("contentMode", "tui")) });
    registry.register({ name: "help", description: "Show keyboard and command help", execute: arity("/help", 0, 0, (ctx) => ctx.help()) });
    return registry;
  }

  // src/theme/profiles.js
  function profile(id, label, type, tokens) {
    return Object.freeze({ id, label, type, tokens: Object.freeze({ ...tokens }) });
  }
  var CODEX_MONO = profile("codex-mono", "Codex Mono", "dark", {
    canvas: "#0d0f0e",
    surface: "#151817",
    surfaceRaised: "#1b1f1d",
    text: "#e8ebe8",
    muted: "#a3ada8",
    faint: "#9ca6a1",
    border: "#3a413d",
    borderStrong: "#59625d",
    accent: "#69c3c9",
    accentText: "#081010",
    selection: "#303a31",
    hover: "#202522",
    success: "#77b47b",
    warning: "#d8a24a",
    danger: "#dc7878",
    shadow: "#00000070"
  });
  var OPERATOR_AMBER = profile("operator-amber", "Operator Amber", "dark", {
    canvas: "#100e0a",
    surface: "#19150d",
    surfaceRaised: "#211b10",
    text: "#f1d8a4",
    muted: "#c0aa7e",
    faint: "#b9a276",
    border: "#534526",
    borderStrong: "#796330",
    accent: "#d8a24a",
    accentText: "#171005",
    selection: "#3c321d",
    hover: "#251f13",
    success: "#a9b86e",
    warning: "#e4ab50",
    danger: "#db7969",
    shadow: "#00000070"
  });
  var PAPER_TTY = profile("paper-tty", "Paper TTY", "light", {
    canvas: "#edf1f2",
    surface: "#f8fafa",
    surfaceRaised: "#ffffff",
    text: "#182024",
    muted: "#566169",
    faint: "#566169",
    border: "#c5ced2",
    borderStrong: "#919da3",
    accent: "#006f78",
    accentText: "#ffffff",
    selection: "#d7e7e8",
    hover: "#e4ebed",
    success: "#347f55",
    warning: "#8f5909",
    danger: "#b24343",
    shadow: "#14212824"
  });
  var ProfileRegistry = class {
    constructor(profiles = []) {
      this.profiles = new Map(profiles.map((item) => [item.id, item]));
    }
    get(id) {
      return this.profiles.get(id) || null;
    }
    list() {
      return [...this.profiles.values()];
    }
  };
  function createProfileRegistry() {
    return new ProfileRegistry([CODEX_MONO, OPERATOR_AMBER, PAPER_TTY]);
  }
  var PROFILE_OPTIONS = Object.freeze([
    { id: "codex-mono", label: "Codex Mono", detail: "restrained dark terminal" },
    { id: "operator-amber", label: "Operator Amber", detail: "warm serial console" },
    { id: "paper-tty", label: "Paper TTY", detail: "daylight terminal paper" },
    { id: "follow-site", label: "Follow linux.do", detail: "match site appearance" }
  ]);

  // src/shell/command-line.js
  var CommandLine = class {
    constructor({ documentRef = document, registry, onOpen, onClose, onResult } = {}) {
      this.document = documentRef;
      this.registry = registry;
      this.onOpen = onOpen;
      this.onClose = onClose;
      this.onResult = onResult;
      this.history = [];
      this.historyIndex = 0;
      this.suggestionIndex = 0;
      this.root = null;
      this.input = null;
      this.menu = null;
      this.previousFocus = null;
    }
    mount(parent) {
      if (this.root) return this.root;
      this.input = createElement(this.document, "input", {
        className: "tui-command-input",
        attributes: {
          type: "text",
          autocomplete: "off",
          spellcheck: "false",
          role: "combobox",
          "aria-label": "TUI command",
          "aria-autocomplete": "list",
          "aria-controls": "linuxdo-tui-command-completions",
          "aria-expanded": "false"
        }
      });
      this.menu = createElement(this.document, "div", {
        className: "tui-command-completions",
        attributes: {
          id: "linuxdo-tui-command-completions",
          role: "listbox",
          "aria-label": "Command completions"
        }
      });
      this.root = createElement(this.document, "div", { className: "tui-command", attributes: { hidden: "" } }, [
        this.menu,
        createElement(this.document, "div", { className: "tui-command-row" }, [
          createElement(this.document, "span", { className: "tui-mode-chip", text: "COMMAND" }),
          this.input,
          createElement(this.document, "span", { className: "tui-command-hints", text: "[↑↓] select  [Enter] run  [Tab] complete  [Esc] cancel" })
        ])
      ]);
      parent.appendChild(this.root);
      this.input.addEventListener("input", () => {
        this.suggestionIndex = 0;
        this.renderSuggestions();
      });
      this.input.addEventListener("keydown", (event) => this.handleKeydown(event));
      this.menu.addEventListener("mousedown", (event) => {
        const item = event.target.closest?.("[data-command]");
        if (!item) return;
        event.preventDefault();
        this.input.value = `/${item.dataset.command}`;
        this.suggestionIndex = this.registry.suggestions(this.input.value).findIndex((command) => command.name === item.dataset.command);
        if (this.suggestionIndex < 0) this.suggestionIndex = 0;
        this.renderSuggestions();
        this.input.focus();
      });
      return this.root;
    }
    open(initial = "/") {
      if (!this.root) return;
      const active = this.document.activeElement;
      if (active && active !== this.document.body && !active.closest?.(".tui-command")) this.previousFocus = active;
      this.root.hidden = false;
      this.input.value = /^[:/]/.test(initial) ? initial : `/${initial}`;
      this.historyIndex = this.history.length;
      this.suggestionIndex = 0;
      this.renderSuggestions();
      this.input.focus();
      this.input.setSelectionRange(this.input.value.length, this.input.value.length);
      this.onOpen?.();
    }
    close({ restoreFocus = true } = {}) {
      if (!this.root || this.root.hidden) return;
      const previousFocus = this.previousFocus;
      this.previousFocus = null;
      this.root.hidden = true;
      this.input.value = "";
      this.input.setAttribute("aria-expanded", "false");
      this.input.removeAttribute("aria-activedescendant");
      this.menu.replaceChildren();
      this.onClose?.({ restoreFocus });
      if (restoreFocus && previousFocus?.isConnected) this.document.defaultView?.setTimeout(() => previousFocus.focus?.(), 0);
    }
    handleKeydown(event) {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        this.completeSuggestion();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        if (event.ctrlKey) this.navigateHistory(delta);
        else this.navigateSuggestions(delta);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        const line = this.lineForSuggestion().trim();
        this.input.value = line;
        if (line && this.history.at(-1) !== line) this.history.push(line);
        this.history = this.history.slice(-20);
        this.historyIndex = this.history.length;
        const result = this.registry.execute(line);
        this.onResult?.(result);
        if (result?.keepOpen) this.renderSuggestions();
        else this.close({ restoreFocus: false });
      }
    }
    navigateHistory(delta) {
      if (!this.history.length) return;
      this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + delta));
      this.input.value = this.history[this.historyIndex] || "/";
      this.suggestionIndex = 0;
      this.renderSuggestions();
    }
    navigateSuggestions(delta) {
      const suggestions = this.registry.suggestions(this.input.value);
      if (!suggestions.length) return;
      this.suggestionIndex = (this.suggestionIndex + delta + suggestions.length) % suggestions.length;
      this.renderSuggestions();
      this.menu.querySelector(".tui-completion.is-active")?.scrollIntoView?.({ block: "nearest" });
    }
    lineForSuggestion() {
      const suggestion = this.registry.suggestions(this.input.value)[this.suggestionIndex];
      if (!suggestion) return this.input.value;
      const source = this.input.value.trim();
      const prefix = source.startsWith(":") ? ":" : "/";
      const body = source.replace(/^[:/]/, "").trimStart();
      const separator = body.search(/\s/);
      const rawArgs = separator < 0 ? "" : body.slice(separator).trim();
      return `${prefix}${suggestion.name}${rawArgs ? ` ${rawArgs}` : ""}`;
    }
    completeSuggestion() {
      const line = this.lineForSuggestion();
      if (line === this.input.value) return;
      this.input.value = line;
      this.suggestionIndex = 0;
      this.renderSuggestions();
      this.input.setSelectionRange(this.input.value.length, this.input.value.length);
    }
    renderSuggestions() {
      const suggestions = this.registry.suggestions(this.input.value);
      this.suggestionIndex = Math.min(this.suggestionIndex, Math.max(0, suggestions.length - 1));
      this.menu.replaceChildren(...suggestions.map((command, index) => createElement(this.document, "button", {
        className: `tui-completion${index === this.suggestionIndex ? " is-active" : ""}`,
        attributes: {
          id: `linuxdo-tui-command-${command.name}`,
          type: "button",
          role: "option",
          "aria-selected": index === this.suggestionIndex ? "true" : "false"
        },
        dataset: { command: command.name }
      }, [
        createElement(this.document, "span", { text: command.name }),
        createElement(this.document, "span", { text: command.description })
      ])));
      this.menu.hidden = !suggestions.length;
      this.input.setAttribute("aria-expanded", suggestions.length ? "true" : "false");
      const active = suggestions[this.suggestionIndex];
      if (active) this.input.setAttribute("aria-activedescendant", `linuxdo-tui-command-${active.name}`);
      else this.input.removeAttribute("aria-activedescendant");
    }
    destroy() {
      this.root?.remove();
      this.root = this.input = this.menu = null;
      this.previousFocus = null;
    }
  };

  // src/shell/shell.js
  var NAV_ITEMS = Object.freeze([
    ["latest", "/latest"],
    ["hot", "/hot"],
    ["new", "/new"],
    ["unread", "/unread"],
    ["categories", "/categories"]
  ]);
  var HELP_ROWS = Object.freeze([
    ["j / k · ↑ / ↓", "select previous or next item"],
    ["gg / G", "first or last loaded item"],
    ["PgUp / PgDn", "move one viewport"],
    ["Ctrl+u / Ctrl+d", "move half a viewport"],
    ["Enter", "open selected topic"],
    ["r / R", "reply to topic / selected post"],
    ["/", "open command line"],
    ["Esc", "close current layer"]
  ]);
  function navLink(documentRef, label, href) {
    return createElement(documentRef, "a", {
      className: "tui-nav-link",
      text: label,
      attributes: { href },
      dataset: { tuiNav: label }
    });
  }
  var Shell = class {
    constructor({
      adapter,
      ledger,
      store,
      themeManager,
      registry,
      documentRef = document,
      windowRef = window,
      onModeChange,
      onPreference,
      onNavToggle,
      onContextToggle
    } = {}) {
      this.adapter = adapter;
      this.ledger = ledger;
      this.store = store;
      this.themeManager = themeManager;
      this.registry = registry;
      this.document = documentRef;
      this.window = windowRef;
      this.onModeChange = onModeChange;
      this.onPreference = onPreference;
      this.onNavToggle = onNavToggle;
      this.onContextToggle = onContextToggle;
      this.root = null;
      this.topbar = null;
      this.nav = null;
      this.navToggle = null;
      this.navReturnFocus = null;
      this.currentContentMode = "tui";
      this.context = null;
      this.contextBody = null;
      this.contextBackdrop = null;
      this.contextButton = null;
      this.contextClose = null;
      this.contextReturnFocus = null;
      this.status = null;
      this.modeChip = null;
      this.path = null;
      this.statusText = null;
      this.themeButton = null;
      this.nativeSlot = null;
      this.palette = null;
      this.helpOverlay = null;
      this.paletteReturnFocus = null;
      this.helpReturnFocus = null;
      this.nativePanel = null;
      this.nativeCreate = null;
      this.commandLine = new CommandLine({
        documentRef,
        registry,
        onOpen: () => this.onModeChange?.("command"),
        onClose: () => this.onModeChange?.("normal"),
        onResult: (result) => this.showStatus(result?.message, result?.status)
      });
      this.abortController = null;
      this.statusTimer = 0;
      this.contextSignature = "";
    }
    mount() {
      if (this.root || !this.document.body) return;
      this.topbar = this.makeTopbar();
      this.nav = this.makeNav();
      this.context = createElement(this.document, "aside", {
        className: "tui-context",
        attributes: { "aria-label": "Topic context", tabindex: "-1" }
      }, [
        createElement(this.document, "div", { className: "tui-pane-heading tui-context-heading" }, [
          createElement(this.document, "span", { text: "CONTEXT" }),
          this.contextClose = createElement(this.document, "button", {
            className: "tui-context-close",
            text: "[ close ]",
            attributes: { type: "button", "aria-label": "Close topic context" },
            dataset: { tuiShellAction: "close-context" }
          })
        ]),
        this.contextBody = createElement(this.document, "div", { className: "tui-context-body" })
      ]);
      this.contextBackdrop = createElement(this.document, "div", {
        className: "tui-context-backdrop",
        attributes: { hidden: "" }
      });
      this.status = this.makeStatus();
      this.root = createElement(this.document, "div", { className: "tui-shell" }, [
        this.topbar,
        this.nav,
        this.contextBackdrop,
        this.context,
        this.status
      ]);
      this.document.body.appendChild(this.root);
      this.commandLine.mount(this.document.body);
      this.abortController = new AbortController();
      this.bindEvents(this.abortController.signal);
      this.syncNativeControls();
      this.syncNavAccessibility();
    }
    makeTopbar() {
      this.nativeSlot = createElement(this.document, "div", { className: "tui-native-actions" });
      return createElement(this.document, "header", { className: "tui-topbar" }, [
        createElement(this.document, "a", {
          className: "tui-brand",
          text: ">_ linux.do",
          attributes: { href: "/", "aria-label": "Linux DO home" }
        }),
        createElement(this.document, "span", { className: "tui-top-path", text: "/ latest" }),
        createElement(
          this.document,
          "nav",
          { className: "tui-top-tabs", attributes: { "aria-label": "Topic filters" } },
          NAV_ITEMS.slice(0, 3).map(([label, href]) => navLink(this.document, label, href))
        ),
        this.navToggle = createElement(this.document, "button", {
          className: "tui-nav-toggle",
          text: "[ nav ]",
          attributes: {
            type: "button",
            "aria-label": "Toggle navigation",
            "aria-controls": "linuxdo-tui-navigation",
            "aria-expanded": "false"
          },
          dataset: { tuiShellAction: "collapse" }
        }),
        createElement(this.document, "button", {
          className: "tui-command-button",
          text: "/ command",
          attributes: { type: "button", "aria-label": "Open command line" },
          dataset: { tuiShellAction: "command" }
        }),
        this.nativeSlot
      ]);
    }
    makeNav() {
      const primary = NAV_ITEMS.map(([label, href]) => navLink(this.document, label, href));
      const workspace = [
        navLink(this.document, "saved", "/my/activity/bookmarks"),
        navLink(this.document, "drafts", "/my/activity/drafts"),
        navLink(this.document, "profile", "/my/preferences/account")
      ];
      return createElement(this.document, "aside", {
        className: "tui-nav",
        attributes: { id: "linuxdo-tui-navigation", "aria-label": "TUI navigation" }
      }, [
        createElement(this.document, "div", { className: "tui-pane-heading", text: "NAVIGATION" }),
        createElement(this.document, "nav", { className: "tui-nav-group" }, primary),
        createElement(this.document, "div", { className: "tui-pane-heading tui-workspace-heading", text: "WORKSPACE" }),
        createElement(this.document, "nav", { className: "tui-nav-group" }, workspace),
        createElement(this.document, "div", { className: "tui-nav-footer" }, [
          createElement(this.document, "button", {
            className: "tui-theme-trigger",
            text: "theme: codex",
            attributes: { type: "button" },
            dataset: { tuiShellAction: "palette" }
          }),
          createElement(this.document, "button", {
            className: "tui-nav-collapse",
            text: "[ collapse ]",
            attributes: { type: "button" },
            dataset: { tuiShellAction: "collapse" }
          })
        ])
      ]);
    }
    makeStatus() {
      this.modeChip = createElement(this.document, "button", {
        className: "tui-mode-chip",
        text: "NORMAL",
        attributes: { type: "button", "aria-label": "Open command line" },
        dataset: { tuiShellAction: "command" }
      });
      this.path = createElement(this.document, "span", { className: "tui-status-path", text: "~/linux.do/latest" });
      this.statusText = createElement(this.document, "span", {
        className: "tui-status-message",
        text: "j/k move · Enter open · / command · mouse enabled",
        attributes: { "aria-live": "polite" }
      });
      this.themeButton = createElement(this.document, "button", {
        className: "tui-status-theme",
        text: "codex-mono",
        attributes: { type: "button" },
        dataset: { tuiShellAction: "palette" }
      });
      this.contextButton = createElement(this.document, "button", {
        className: "tui-status-context",
        text: "context",
        attributes: { type: "button", "aria-label": "Open topic context", "aria-expanded": "false" },
        dataset: { tuiShellAction: "context" }
      });
      return createElement(this.document, "footer", { className: "tui-status" }, [
        this.modeChip,
        this.path,
        this.statusText,
        this.contextButton,
        this.themeButton
      ]);
    }
    bindEvents(signal) {
      this.document.addEventListener("click", (event) => {
        const action = event.target.closest?.("[data-tui-shell-action]")?.dataset.tuiShellAction;
        if (action === "command") this.commandLine.open();
        if (action === "palette") this.openPalette();
        if (action === "context") {
          this.toggleContextOverlay();
          return;
        }
        if (action === "close-context") {
          this.closeContextOverlay();
          return;
        }
        if (action === "collapse") {
          if ((this.window.innerWidth || 1440) < 1180) {
            if (this.isNavDrawerOpen()) this.closeNavDrawer();
            else this.openNavDrawer(event.target.closest?.("[data-tui-shell-action='collapse']"));
          } else this.onNavToggle?.();
          return;
        }
        if (this.isNavDrawerOpen() && event.target.closest?.(".tui-nav-link")) {
          this.closeNavDrawer({ restoreFocus: false });
          return;
        }
        if (this.isNavDrawerOpen() && !event.target.closest?.(".tui-nav")) {
          this.closeNavDrawer({ restoreFocus: false });
        }
        if (event.target === this.contextBackdrop) {
          this.closeContextOverlay();
          return;
        }
        if (this.isContextOpen() && !event.target.closest?.(".tui-context")) this.closeContextOverlay();
        if (event.target.closest?.(".tui-overlay-backdrop") === event.target) this.closeOverlays();
      }, { signal });
      this.context.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          this.closeContextOverlay();
        } else if (event.key === "Tab" && (this.window.innerWidth || 1440) < 760) {
          this.trapFocus(event, this.context);
        }
      }, { signal });
      this.nav.addEventListener("keydown", (event) => {
        if (!this.isNavDrawerOpen()) return;
        if (event.key === "Escape") {
          event.preventDefault();
          this.closeNavDrawer();
        } else if (event.key === "Tab") this.trapFocus(event, this.nav);
      }, { signal });
      this.window.addEventListener("resize", () => {
        this.syncNativeControls();
        if ((this.window.innerWidth || 1440) >= 1180) this.closeContextOverlay({ restoreFocus: false });
        if ((this.window.innerWidth || 1440) >= 1180) this.closeNavDrawer({ restoreFocus: false });
        else this.syncNavAccessibility();
      }, { signal });
    }
    syncNativeControls() {
      const panel = this.adapter.getHeaderPanel();
      if (panel && this.nativePanel && panel !== this.nativePanel) this.ledger.discard(this.nativePanel);
      if (panel && panel.parentElement !== this.nativeSlot) this.ledger.move(panel, this.nativeSlot);
      if (panel) this.nativePanel = panel;
      const create = this.adapter.getCreateTopicControl();
      if (create && this.nativeCreate && create !== this.nativeCreate) this.ledger.discard(this.nativeCreate);
      if (create && create.parentElement !== this.nativeSlot) this.ledger.move(create, this.nativeSlot, panel || null);
      if (create) this.nativeCreate = create;
    }
    update(state) {
      if (!this.root) return;
      this.currentContentMode = state.contentMode;
      if (state.contentMode === "native") {
        if (this.nativeCreate) this.ledger.restore(this.nativeCreate);
        if (this.nativePanel) this.ledger.restore(this.nativePanel);
      } else this.syncNativeControls();
      const pathname = this.window.location?.pathname || "/";
      this.path.textContent = `~/linux.do${pathname === "/" ? "/latest" : pathname}`;
      this.topbar.querySelector(".tui-top-path").textContent = `/ ${pathname.split("/").filter(Boolean)[0] || "latest"}`;
      for (const link of this.root.querySelectorAll("[data-tui-nav]")) {
        const target = link.getAttribute("href")?.replace(/\/$/, "");
        const active = pathname === target || target !== "/" && pathname.startsWith(`${target}/`);
        link.classList.toggle("is-active", active);
        link.textContent = `${active ? "› " : "  "}${link.dataset.tuiNav}`;
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      this.themeButton.textContent = state.profile;
      this.root.querySelector(".tui-theme-trigger").textContent = `theme: ${state.profile.replace(/-.*/, "")}`;
      if ((this.window.innerWidth || 1440) >= 1180) this.nav.classList.remove("is-mobile-open");
      this.nav.classList.toggle("is-collapsed", state.navCollapsed);
      this.document.documentElement.dataset.tuiNavCollapsed = String(state.navCollapsed);
      this.document.documentElement.style.setProperty("--tui-nav-width", `${state.navWidth}px`);
      this.document.documentElement.dataset.tuiRoute = state.routeKind;
      this.document.documentElement.dataset.tuiContentMode = state.contentMode;
      this.document.documentElement.dataset.tuiDensity = state.density;
      this.document.documentElement.dataset.tuiMediaMode = state.mediaMode;
      this.context.hidden = state.routeKind !== "topic" || state.contentMode !== "tui";
      this.contextButton.hidden = state.routeKind !== "topic" || state.contentMode !== "tui";
      if (this.context.hidden) this.closeContextOverlay({ restoreFocus: false });
      if (state.contentMode !== "tui") this.nav.classList.remove("is-mobile-open");
      this.syncNavAccessibility();
    }
    isNavDrawerOpen() {
      return (this.window.innerWidth || 1440) < 1180 && Boolean(this.nav?.classList.contains("is-mobile-open"));
    }
    syncNavAccessibility({ restoreFocus = true } = {}) {
      if (!this.nav) return;
      const narrow = (this.window.innerWidth || 1440) < 1180;
      const visible = this.currentContentMode === "tui" && (narrow ? this.isNavDrawerOpen() : !this.nav.classList.contains("is-collapsed"));
      this.nav.toggleAttribute("inert", !visible);
      if (visible) this.nav.removeAttribute("aria-hidden");
      else this.nav.setAttribute("aria-hidden", "true");
      this.navToggle?.setAttribute("aria-expanded", String(visible));
      if (narrow && visible) {
        this.nav.setAttribute("role", "dialog");
        this.nav.setAttribute("aria-modal", "true");
      } else {
        this.nav.removeAttribute("role");
        this.nav.removeAttribute("aria-modal");
      }
      if (!visible && restoreFocus && this.nav.contains(this.document.activeElement)) {
        const target = this.currentContentMode === "tui" ? this.navToggle : this.modeChip;
        if (target?.isConnected) this.window.setTimeout(() => target.focus?.(), 0);
      }
    }
    openNavDrawer(trigger = this.navToggle) {
      if (!this.nav || (this.window.innerWidth || 1440) >= 1180 || this.currentContentMode !== "tui") return;
      this.closeContextOverlay({ restoreFocus: false });
      this.navReturnFocus = trigger?.isConnected ? trigger : this.document.activeElement;
      this.nav.classList.add("is-mobile-open");
      this.syncNavAccessibility({ restoreFocus: false });
      const target = this.nav.querySelector(".tui-nav-link.is-active, .tui-nav-link, button");
      if (target) this.window.setTimeout(() => target.focus?.(), 0);
    }
    closeNavDrawer({ restoreFocus = true } = {}) {
      if (!this.nav) return;
      const wasOpen = this.nav.classList.contains("is-mobile-open");
      const returnFocus = this.navReturnFocus || this.navToggle;
      this.nav.classList.remove("is-mobile-open");
      this.navReturnFocus = null;
      this.syncNavAccessibility({ restoreFocus: false });
      if (wasOpen && restoreFocus && returnFocus?.isConnected) {
        this.window.setTimeout(() => returnFocus.focus?.(), 0);
      }
    }
    isContextOpen() {
      return Boolean(this.context?.classList.contains("is-overlay-open"));
    }
    toggleContextOverlay() {
      if ((this.window.innerWidth || 1440) >= 1180 || this.context?.hidden) return;
      if (this.isContextOpen()) this.closeContextOverlay();
      else this.openContextOverlay();
    }
    openContextOverlay() {
      if (!this.context || this.context.hidden || (this.window.innerWidth || 1440) >= 1180) return;
      this.closeNavDrawer({ restoreFocus: false });
      this.contextReturnFocus = this.document.activeElement;
      this.context.classList.add("is-overlay-open");
      this.context.setAttribute("role", "dialog");
      if ((this.window.innerWidth || 1440) < 760) this.context.setAttribute("aria-modal", "true");
      else this.context.removeAttribute("aria-modal");
      this.contextBackdrop.hidden = (this.window.innerWidth || 1440) >= 760;
      this.contextButton.setAttribute("aria-expanded", "true");
      this.onContextToggle?.(true);
      this.window.setTimeout(() => this.contextClose?.focus(), 0);
    }
    closeContextOverlay({ restoreFocus = true } = {}) {
      if (!this.isContextOpen()) return;
      const returnFocus = this.contextReturnFocus;
      this.context.classList.remove("is-overlay-open");
      this.context.removeAttribute("role");
      this.context.removeAttribute("aria-modal");
      this.contextBackdrop.hidden = true;
      this.contextButton.setAttribute("aria-expanded", "false");
      this.contextReturnFocus = null;
      this.onContextToggle?.(false);
      if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
    }
    updateContext({ title, author, postNumber, replyTo, count } = {}) {
      if (!this.contextBody) return;
      const rows = [
        ["TOPIC", title],
        ["SELECTED", postNumber ? `#${postNumber}` : "none"],
        ["AUTHOR", author],
        ["REPLY TO", replyTo],
        ["LOADED", count ? `${count} posts` : ""]
      ].filter(([, value]) => value);
      const signature = JSON.stringify(rows);
      if (signature === this.contextSignature) return;
      this.contextSignature = signature;
      const content = rows.flatMap(([label, value]) => [
        createElement(this.document, "div", { className: "tui-context-label", text: label }),
        createElement(this.document, "div", { className: "tui-context-value", text: value })
      ]);
      content.push(createElement(this.document, "div", { className: "tui-context-shortcuts", text: "j/k select post\nPgUp/PgDn scroll\nr reply topic\nR reply selected\n/ command" }));
      this.contextBody.replaceChildren(...content);
    }
    setMode(mode, detail = "") {
      const label = String(mode || "normal").toUpperCase();
      this.modeChip.textContent = label;
      this.document.documentElement.dataset.tuiMode = String(mode || "normal");
      if (detail) this.showStatus(detail);
    }
    showStatus(message, status = "info") {
      if (!message || !this.statusText) return;
      this.statusText.textContent = message;
      this.statusText.dataset.status = status || "info";
      this.window.clearTimeout(this.statusTimer);
      this.statusTimer = this.window.setTimeout(() => {
        if (!this.statusText) return;
        this.statusText.textContent = "j/k move · Enter open · / command · mouse enabled";
        delete this.statusText.dataset.status;
      }, 4200);
    }
    openPalette() {
      if (this.palette) return;
      this.closeHelp({ restoreFocus: false });
      const active = this.document.activeElement;
      this.paletteReturnFocus = active?.closest?.(".tui-command") ? this.themeButton : active;
      this.themeManager.beginPreview();
      const options = [
        ...PROFILE_OPTIONS.map((item) => ({ group: "PROFILE", kind: "profile", value: item.id, label: item.label, detail: item.detail })),
        { group: "DENSITY", kind: "density", value: "compact", label: "Compact", detail: "44px topic rows" },
        { group: "DENSITY", kind: "density", value: "comfortable", label: "Comfortable", detail: "56px topic rows" },
        { group: "MEDIA", kind: "mediaMode", value: "inline", label: "Media: inline", detail: "show media in posts" },
        { group: "MEDIA", kind: "mediaMode", value: "focus", label: "Media: focus", detail: "show on hover or focus" },
        { group: "MEDIA", kind: "mediaMode", value: "links", label: "Media: links", detail: "show links only" },
        { group: "CONTENT", kind: "contentMode", value: "tui", label: "TUI content", detail: "enhanced lists and transcript" },
        { group: "CONTENT", kind: "contentMode", value: "native", label: "Native linux.do", detail: "restore native content layout" }
      ];
      let group = "";
      const optionNodes = [];
      options.forEach((option, index) => {
        if (option.group !== group) {
          group = option.group;
          optionNodes.push(createElement(this.document, "div", {
            className: "tui-palette-group",
            text: group,
            attributes: { role: "presentation" }
          }));
        }
        optionNodes.push(createElement(this.document, "button", {
          className: `tui-palette-item${index === 0 ? " is-active" : ""}`,
          attributes: { type: "button", role: "menuitem", tabindex: index === 0 ? "0" : "-1" },
          dataset: { paletteKind: option.kind, paletteValue: option.value }
        }, [
          createElement(this.document, "span", { text: option.label }),
          createElement(this.document, "span", { text: option.detail })
        ]));
      });
      const list = createElement(
        this.document,
        "div",
        { className: "tui-palette-list", attributes: { role: "menu" } },
        optionNodes
      );
      this.palette = createElement(this.document, "div", { className: "tui-overlay-backdrop" }, [
        createElement(this.document, "section", {
          className: "tui-palette",
          attributes: { role: "dialog", "aria-modal": "true", "aria-label": "Appearance" }
        }, [
          createElement(this.document, "div", { className: "tui-overlay-title", text: "Appearance · ↑/↓ preview · Enter apply · Esc cancel" }),
          list
        ])
      ]);
      this.document.body.appendChild(this.palette);
      const focusItem = (item) => {
        for (const candidate of list.querySelectorAll(".tui-palette-item")) {
          const active2 = candidate === item;
          candidate.classList.toggle("is-active", active2);
          candidate.tabIndex = active2 ? 0 : -1;
        }
        item.focus();
        if (item.dataset.paletteKind === "profile") this.themeManager.preview(item.dataset.paletteValue);
      };
      const commit = (item) => {
        if (item.dataset.paletteKind === "profile") this.themeManager.commitPreview(item.dataset.paletteValue);
        else {
          this.themeManager.cancelPreview();
          this.onPreference?.(item.dataset.paletteKind, item.dataset.paletteValue);
        }
        this.closePalette({ cancel: false });
      };
      list.addEventListener("focusin", (event) => {
        const item = event.target.closest?.(".tui-palette-item");
        if (item?.dataset.paletteKind === "profile") this.themeManager.preview(item.dataset.paletteValue);
      });
      list.addEventListener("click", (event) => {
        const item = event.target.closest?.(".tui-palette-item");
        if (item) commit(item);
      });
      this.palette.addEventListener("keydown", (event) => {
        const items = [...list.querySelectorAll(".tui-palette-item")];
        const current = this.document.activeElement?.closest?.(".tui-palette-item") || items[0];
        if (event.key === "Escape") {
          event.preventDefault();
          this.closePalette();
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          commit(current);
          return;
        }
        if (event.key === "Tab") {
          this.trapFocus(event, this.palette);
          return;
        }
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        focusItem(items[(items.indexOf(current) + delta + items.length) % items.length]);
      });
      const currentProfile = list.querySelector(
        `[data-palette-kind='profile'][data-palette-value='${this.themeManager.preference}']`
      );
      focusItem(currentProfile || list.querySelector(".tui-palette-item"));
    }
    closePalette({ cancel = true, restoreFocus = true } = {}) {
      if (!this.palette) return;
      const returnFocus = this.paletteReturnFocus;
      if (cancel) this.themeManager.cancelPreview();
      this.palette.remove();
      this.palette = null;
      this.paletteReturnFocus = null;
      if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
    }
    openHelp() {
      if (this.helpOverlay) return { status: "success", message: "Help opened", keepOpen: false };
      this.closePalette({ restoreFocus: false });
      const active = this.document.activeElement;
      this.helpReturnFocus = active?.closest?.(".tui-command") ? this.modeChip : active;
      const commands = this.registry.definitions().map((item) => [`/${item.name}`, item.description]);
      const table = createElement(
        this.document,
        "div",
        { className: "tui-help-grid" },
        [...HELP_ROWS, ...commands].flatMap(([key, value]) => [
          createElement(this.document, "kbd", { text: key }),
          createElement(this.document, "span", { text: value })
        ])
      );
      this.helpOverlay = createElement(this.document, "div", { className: "tui-overlay-backdrop" }, [
        createElement(this.document, "section", {
          className: "tui-help",
          attributes: { role: "dialog", "aria-modal": "true", "aria-label": "TUI help" }
        }, [
          createElement(this.document, "div", { className: "tui-overlay-title", text: "Linux DO · TUI help" }),
          table,
          createElement(this.document, "button", {
            className: "tui-close",
            text: "Close [Esc]",
            attributes: { type: "button" },
            dataset: { tuiHelpClose: "true" }
          })
        ])
      ]);
      this.document.body.appendChild(this.helpOverlay);
      this.helpOverlay.querySelector("button").focus();
      this.helpOverlay.addEventListener("click", (event) => {
        if (event.target.closest?.("[data-tui-help-close]") || event.target === this.helpOverlay) this.closeHelp();
      });
      this.helpOverlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          this.closeHelp();
        } else if (event.key === "Tab") this.trapFocus(event, this.helpOverlay);
      });
      return { status: "success", message: "Help opened" };
    }
    closeHelp({ restoreFocus = true } = {}) {
      const returnFocus = this.helpReturnFocus;
      this.helpOverlay?.remove();
      this.helpOverlay = null;
      this.helpReturnFocus = null;
      if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
    }
    trapFocus(event, container) {
      const items = [...container.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex='-1'])")].filter((item) => !item.hidden);
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(this.document.activeElement);
      const delta = event.shiftKey ? -1 : 1;
      items[(current + delta + items.length) % items.length].focus();
    }
    closeOverlays() {
      if (this.palette) this.closePalette();
      if (this.helpOverlay) this.closeHelp();
      if (this.isContextOpen()) this.closeContextOverlay();
      if (this.isNavDrawerOpen()) this.closeNavDrawer();
    }
    destroy() {
      this.abortController?.abort();
      this.window.clearTimeout(this.statusTimer);
      if (this.palette) this.closePalette({ restoreFocus: false });
      if (this.helpOverlay) this.closeHelp({ restoreFocus: false });
      if (this.isContextOpen()) this.closeContextOverlay({ restoreFocus: false });
      if (this.isNavDrawerOpen()) this.closeNavDrawer({ restoreFocus: false });
      this.commandLine.destroy();
      this.root?.remove();
      this.ledger.restoreAll();
      this.nativePanel = null;
      this.nativeCreate = null;
      this.contextSignature = "";
      this.root = null;
    }
  };

  // src/core/storage.js
  var STORAGE_KEYS = Object.freeze({
    profile: "linuxdo-tui-profile",
    density: "linuxdo-tui-density",
    contentMode: "linuxdo-tui-content-mode",
    mediaMode: "linuxdo-tui-media-mode",
    navWidth: "linuxdo-tui-nav-width",
    navCollapsed: "linuxdo-tui-nav-collapsed"
  });
  var VALUES = Object.freeze({
    [STORAGE_KEYS.profile]: /* @__PURE__ */ new Set(["follow-site", "codex-mono", "operator-amber", "paper-tty"]),
    [STORAGE_KEYS.density]: /* @__PURE__ */ new Set(["compact", "comfortable"]),
    [STORAGE_KEYS.contentMode]: /* @__PURE__ */ new Set(["tui", "native"]),
    [STORAGE_KEYS.mediaMode]: /* @__PURE__ */ new Set(["inline", "focus", "links"]),
    [STORAGE_KEYS.navCollapsed]: /* @__PURE__ */ new Set(["true", "false"])
  });
  var DEFAULTS = Object.freeze({
    [STORAGE_KEYS.profile]: "codex-mono",
    [STORAGE_KEYS.density]: "compact",
    [STORAGE_KEYS.contentMode]: "tui",
    [STORAGE_KEYS.mediaMode]: "inline",
    [STORAGE_KEYS.navWidth]: 224,
    [STORAGE_KEYS.navCollapsed]: "false"
  });
  function normalizePreference(key, value) {
    if (key === STORAGE_KEYS.navWidth) {
      const number = Number(value);
      return Number.isFinite(number) ? Math.round(clamp(number, 180, 360)) : DEFAULTS[key];
    }
    return VALUES[key]?.has(String(value)) ? String(value) : DEFAULTS[key];
  }
  var PreferenceStore = class {
    constructor(storage = globalThis.localStorage) {
      this.storage = storage;
      this.memory = /* @__PURE__ */ new Map();
    }
    get(key) {
      let value = this.memory.get(key);
      try {
        value = this.storage?.getItem(key) ?? value;
      } catch {
      }
      return normalizePreference(key, value);
    }
    set(key, value) {
      const normalized = normalizePreference(key, value);
      const isValid = key === STORAGE_KEYS.navWidth ? Number.isFinite(Number(value)) : VALUES[key]?.has(String(value));
      if (!isValid) return false;
      this.memory.set(key, normalized);
      try {
        this.storage?.setItem(key, String(normalized));
      } catch {
      }
      return true;
    }
    has(key) {
      if (this.memory.has(key)) return true;
      try {
        const value = this.storage?.getItem(key);
        return value !== null && value !== void 0;
      } catch {
        return false;
      }
    }
    snapshot() {
      return {
        profile: this.get(STORAGE_KEYS.profile),
        density: this.get(STORAGE_KEYS.density),
        contentMode: this.get(STORAGE_KEYS.contentMode),
        mediaMode: this.get(STORAGE_KEYS.mediaMode),
        navWidth: this.get(STORAGE_KEYS.navWidth),
        navCollapsed: this.get(STORAGE_KEYS.navCollapsed) === "true"
      };
    }
  };

  // src/theme/theme-manager.js
  function kebab(value) {
    return value.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
  }
  var ThemeManager = class {
    constructor({ registry, store, adapter, documentRef = document, windowRef = window, onChange } = {}) {
      this.registry = registry;
      this.store = store;
      this.adapter = adapter;
      this.document = documentRef;
      this.window = windowRef;
      this.onChange = onChange;
      this.preference = store.get(STORAGE_KEYS.profile);
      this.resolved = null;
      this.previewSnapshot = null;
      this.originalProperties = /* @__PURE__ */ new Map();
      this.abortController = new AbortController();
      this.mediaQuery = null;
      this.transitionTimer = 0;
    }
    start() {
      this.apply(this.preference, { persist: false, notify: false });
      const signal = this.abortController.signal;
      this.window.addEventListener?.("storage", (event) => {
        if (event.key !== STORAGE_KEYS.profile) return;
        this.apply(event.newValue, { persist: false });
      }, { signal });
      try {
        this.mediaQuery = this.window.matchMedia?.("(prefers-color-scheme: dark)");
        this.mediaQuery?.addEventListener?.("change", () => this.refreshFollowSite(), { signal });
      } catch {
        this.mediaQuery = null;
      }
    }
    resolve(preference = this.preference) {
      const id = preference === "follow-site" ? this.adapter.isSiteDark() ? "codex-mono" : "paper-tty" : preference;
      return this.registry.get(id) || this.registry.get("codex-mono");
    }
    apply(value, { persist = true, notify = true } = {}) {
      const preference = normalizePreference(STORAGE_KEYS.profile, value);
      this.preference = preference;
      if (persist) this.store.set(STORAGE_KEYS.profile, preference);
      this.applyDefinition(this.resolve(preference), preference);
      if (notify) this.onChange?.(this.resolved, preference);
      return this.resolved;
    }
    applyDefinition(definition, preference = this.preference) {
      if (!definition) return;
      const root = this.document.documentElement;
      this.beginTransition(root);
      for (const [key, value] of Object.entries(definition.tokens)) {
        const property = `--tui-${kebab(key)}`;
        if (!this.originalProperties.has(property)) {
          this.originalProperties.set(property, {
            value: root.style.getPropertyValue(property),
            priority: root.style.getPropertyPriority(property)
          });
        }
        root.style.setProperty(property, value);
      }
      root.dataset.tuiProfile = definition.id;
      root.dataset.tuiProfilePreference = preference;
      root.dataset.tuiProfileType = definition.type;
      this.resolved = definition;
    }
    beginTransition(root) {
      if (!this.resolved || !root.classList.contains("linuxdo-tui-shell") || root.dataset.tuiContentMode !== "tui") return;
      let reducedMotion = false;
      try {
        reducedMotion = Boolean(this.window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      } catch {
        reducedMotion = false;
      }
      if (reducedMotion) return;
      root.classList.add("tui-theme-transitioning");
      try {
        this.window.getComputedStyle?.(root).getPropertyValue("--tui-canvas");
      } catch {
      }
      this.window.clearTimeout(this.transitionTimer);
      this.transitionTimer = this.window.setTimeout(() => {
        root.classList.remove("tui-theme-transitioning");
        this.transitionTimer = 0;
      }, 140);
    }
    beginPreview() {
      this.previewSnapshot = this.preference;
    }
    preview(value) {
      const preference = normalizePreference(STORAGE_KEYS.profile, value);
      this.applyDefinition(this.resolve(preference), preference);
      this.onChange?.(this.resolved, preference);
    }
    commitPreview(value) {
      this.previewSnapshot = null;
      return this.apply(value);
    }
    cancelPreview() {
      if (!this.previewSnapshot) return;
      const preference = this.previewSnapshot;
      this.previewSnapshot = null;
      this.apply(preference, { persist: false });
    }
    refreshFollowSite() {
      if (this.preference !== "follow-site") return this.resolved;
      const definition = this.resolve("follow-site");
      if (definition?.id !== this.resolved?.id) this.applyDefinition(definition, "follow-site");
      return this.resolved;
    }
    destroy() {
      this.abortController.abort();
      const root = this.document.documentElement;
      this.window.clearTimeout(this.transitionTimer);
      this.transitionTimer = 0;
      root.classList.remove("tui-theme-transitioning");
      for (const [property, original] of this.originalProperties) {
        if (original.value) root.style.setProperty(property, original.value, original.priority);
        else root.style.removeProperty(property);
      }
      delete root.dataset.tuiProfile;
      delete root.dataset.tuiProfilePreference;
      delete root.dataset.tuiProfileType;
      this.originalProperties.clear();
    }
  };

  // src/core/discourse-adapter.js
  var ROUTE_KIND = Object.freeze({ list: "list", topic: "topic", other: "other" });
  var LIST_PATH = /^\/(?:$|latest\/?$|hot\/?$|new\/?$|unread\/?$|top(?:\/.*)?$|categories\/?$|c\/|tag\/)/;
  function labelMatches(element, labels) {
    const values = [
      element?.getAttribute?.("aria-label"),
      element?.getAttribute?.("title"),
      element?.textContent
    ].filter(Boolean).map((value) => value.replace(/\s+/g, " ").trim());
    return values.some((value) => labels.some((label) => label.test(value)));
  }
  var DiscourseAdapter = class {
    constructor(documentRef = document, windowRef = window) {
      this.document = documentRef;
      this.window = windowRef;
    }
    classifyRoute() {
      const pathname = this.window.location?.pathname || "/";
      if (/^\/t\//.test(pathname)) return ROUTE_KIND.topic;
      const hasList = Boolean(this.document.querySelector(".topic-list, .topic-list-body, .topic-list-item"));
      return hasList && LIST_PATH.test(pathname) ? ROUTE_KIND.list : ROUTE_KIND.other;
    }
    isSiteDark() {
      const darkLink = this.document.querySelector("link.dark-scheme");
      if (darkLink?.media === "all") return true;
      if (darkLink?.media === "none") return false;
      try {
        return Boolean(this.window.matchMedia?.("(prefers-color-scheme: dark)").matches);
      } catch {
        return true;
      }
    }
    getHeaderContents() {
      return this.document.querySelector(".d-header .contents, .d-header .wrap");
    }
    getHeaderPanel() {
      return this.document.querySelector(".d-header .panel");
    }
    getSidebar() {
      return this.document.querySelector(".sidebar-wrapper, .sidebar-container");
    }
    getMainOutlet() {
      return this.document.querySelector("#main-outlet");
    }
    getTopicRows() {
      return [...this.document.querySelectorAll(".topic-list-item")];
    }
    isTopicListLoading() {
      return Boolean(this.document.querySelector(
        ".topic-list-body[aria-busy='true'], .topic-list[aria-busy='true'], .topic-list .loading-container, .topic-list .loading-spinner, .topic-list .spinner"
      ));
    }
    getTopicPosts() {
      return [...this.document.querySelectorAll(".topic-post[data-post-number], .topic-post")];
    }
    getTopicTitle() {
      return textContent(
        this.document.querySelector("#topic-title .fancy-title, #topic-title h1, .fancy-title"),
        this.document.title?.replace(/\s+-\s+.*$/, "") || "untitled"
      );
    }
    getTopicContextNode() {
      return this.document.querySelector(".topic-navigation, .timeline-container, .topic-timeline");
    }
    getComposer() {
      return this.document.querySelector("#reply-control, .composer-container, .composer-popup");
    }
    getComposerInput(composer = this.getComposer()) {
      return composer?.querySelector("textarea.d-editor-input, .d-editor-input, textarea, [contenteditable='true']") || null;
    }
    getSearchControl() {
      return this.document.querySelector(
        ".search-dropdown .fk-d-menu__trigger, .search-dropdown button, button.search-dropdown, button[aria-label*='搜索'], button[aria-label*='Search']"
      );
    }
    getCreateTopicControl() {
      return this.document.querySelector("#create-topic, .topic-create-button__create, .list-controls button.btn-primary");
    }
    getPrimaryLink(item) {
      if (!item) return null;
      if (item.matches?.("a[href]")) return item;
      return item.querySelector?.("a.title[href], a.raw-topic-link[href], .main-link a[href], a[href]") || null;
    }
    getRowKey(row) {
      return row?.getAttribute("data-topic-id") || this.getPrimaryLink(row)?.getAttribute("href") || "";
    }
    getPostKey(post) {
      return post?.getAttribute("data-post-number") || "";
    }
    findInternalLink(path) {
      const target = normalizedPathname(path);
      return [...this.document.querySelectorAll("a[href]")].find(
        (link) => normalizedPathname(link.getAttribute("href")) === target && isVisible(link, this.window)
      ) || null;
    }
    getLoadMoreControl() {
      const selectors = [
        ".show-more.has-topics > .alert.alert-info.clickable",
        ".show-more.has-topics .alert.alert-info.clickable",
        ".show-more-topics.alert.alert-info.clickable",
        ".show-more-topics .alert.alert-info.clickable",
        ".show-more.has-topics:is(a, button)",
        ".show-more-topics:is(a, button)",
        ".load-more button",
        ".topic-list-bottom .btn"
      ];
      for (const selector of selectors) {
        const control = this.document.querySelector(selector);
        if (control) return control;
      }
      return null;
    }
    getTopicUpdateNotices() {
      const candidates = [...this.document.querySelectorAll(
        ".show-more.has-topics, .show-more-topics"
      )];
      return candidates.filter((candidate) => !candidates.some(
        (parent) => parent !== candidate && parent.contains(candidate)
      ));
    }
    getTopicUpdateAction(notice) {
      if (!notice) return null;
      if (notice.matches?.(".alert.alert-info.clickable, a.show-more, button.show-more")) return notice;
      return notice.querySelector?.(
        ".alert.alert-info.clickable, a[href], button, [role='button']"
      ) || null;
    }
    findButton(scope, selectors, labels) {
      if (!scope) return null;
      for (const selector of selectors) {
        const control = scope.querySelector(selector);
        if (control && isVisible(control, this.window)) return control;
      }
      return [...scope.querySelectorAll("button, [role='button']")].find(
        (button) => isVisible(button, this.window) && labelMatches(button, labels)
      ) || null;
    }
    getTopicReplyControl() {
      return this.findButton(
        this.document,
        [
          "#topic-footer-buttons button.reply",
          "#topic-footer-main-buttons button.reply",
          "#topic-footer-buttons button.btn-primary",
          "button.create[data-action='reply']",
          ".topic-footer-main-buttons button.btn-primary"
        ],
        [/^回复(?:话题)?$/i, /^Reply(?: to topic)?$/i]
      );
    }
    getPostReplyControl(post) {
      return this.findButton(
        post,
        [
          ".post__menu-area button.reply",
          ".post-menu-area button.reply",
          "button.post-action-menu__reply",
          "button[data-action='reply']"
        ],
        [
          /^回复(?:此|该)?(?:帖|帖子)?$/i,
          /^回复 @.+ 发布的帖子 #\d+$/i,
          /^Reply(?: to (?:this )?post)?$/i
        ]
      );
    }
    triggerTopicReply() {
      const control = this.getTopicReplyControl();
      if (!control) return false;
      control.click();
      return true;
    }
    triggerPostReply(post) {
      const control = this.getPostReplyControl(post);
      if (!control) return false;
      control.click();
      return true;
    }
    triggerSearch(query = "") {
      const control = this.getSearchControl();
      if (!control) return false;
      control.click();
      if (!query) return true;
      this.window.setTimeout(() => {
        const input = this.document.querySelector(
          ".search-menu input[type='search'], .search-menu input, input.search-query, input[aria-label*='搜索']"
        );
        if (!input) return;
        input.value = query;
        input.dispatchEvent(new this.window.InputEvent("input", { bubbles: true, inputType: "insertText", data: query }));
        input.focus();
      }, 0);
      return true;
    }
    topicBasePath() {
      const pathname = this.window.location?.pathname || "";
      const match = pathname.match(/^(\/t\/[^/]+\/\d+)(?:\/\d+)?/);
      return match?.[1] || pathname;
    }
  };

  // src/core/dom-ledger.js
  var DomLedger = class {
    constructor() {
      this.positions = /* @__PURE__ */ new Map();
    }
    remember(node) {
      if (!node || this.positions.has(node)) return;
      const parent = node.parentNode;
      if (!parent) return;
      const marker = node.ownerDocument.createComment("linuxdo-tui-ledger");
      parent.insertBefore(marker, node);
      this.positions.set(node, { parent, marker });
    }
    move(node, parent, before = null) {
      if (!node || !parent) return false;
      this.remember(node);
      parent.insertBefore(node, before);
      return true;
    }
    restore(node) {
      const position = this.positions.get(node);
      if (!position) return false;
      const { parent, marker } = position;
      const canRestore = parent?.isConnected && marker?.isConnected && marker.parentNode === parent;
      if (canRestore) marker.replaceWith(node);
      else {
        marker?.remove();
        node.remove();
      }
      this.positions.delete(node);
      return canRestore;
    }
    restoreAll() {
      for (const node of [...this.positions.keys()].reverse()) this.restore(node);
    }
    discard(node) {
      const position = this.positions.get(node);
      if (!position) return false;
      position.marker?.remove();
      node.remove();
      this.positions.delete(node);
      return true;
    }
  };

  // src/core/input-router.js
  var INTERACTION_MODE = Object.freeze({ normal: "normal", command: "command", insert: "insert" });
  var SHELL_SHORTCUT_KEYS = /* @__PURE__ */ new Set([
    ":",
    "?",
    "/",
    "j",
    "k",
    "g",
    "G",
    "r",
    "R",
    "ArrowDown",
    "ArrowUp",
    "Home",
    "End",
    "PageDown",
    "PageUp"
  ]);
  var SELECTION_SHORTCUT_KEYS = /* @__PURE__ */ new Set([
    "j",
    "k",
    "g",
    "G",
    "ArrowDown",
    "ArrowUp",
    "Home",
    "End",
    "PageDown",
    "PageUp"
  ]);
  var InputRouter = class {
    constructor({ documentRef = document, windowRef = window, actions, getContentMode, onModeChange } = {}) {
      this.document = documentRef;
      this.window = windowRef;
      this.actions = actions;
      this.getContentMode = getContentMode;
      this.onModeChange = onModeChange;
      this.mode = INTERACTION_MODE.normal;
      this.composing = false;
      this.gPendingUntil = 0;
      this.abortController = null;
    }
    start() {
      if (this.abortController) return;
      this.abortController = new AbortController();
      const signal = this.abortController.signal;
      this.document.addEventListener("keydown", (event) => this.handleKeydown(event), { signal });
      this.document.addEventListener("compositionstart", () => {
        this.composing = true;
      }, { signal });
      this.document.addEventListener("compositionend", () => {
        this.composing = false;
      }, { signal });
      this.document.addEventListener("focusin", (event) => this.handleFocus(event.target), { signal });
      this.document.addEventListener("focusout", () => this.window.setTimeout(() => this.handleFocus(this.document.activeElement), 0), { signal });
    }
    setMode(mode) {
      if (!Object.values(INTERACTION_MODE).includes(mode) || mode === this.mode) return;
      this.mode = mode;
      this.onModeChange?.(mode);
    }
    handleFocus(target) {
      if (this.mode === INTERACTION_MODE.command && target?.closest?.(".tui-command")) return;
      this.setMode(isEditable(target) ? INTERACTION_MODE.insert : INTERACTION_MODE.normal);
    }
    handleKeydown(event) {
      if (event.defaultPrevented || event.isComposing || this.composing) return;
      if (event.metaKey || event.altKey) return;
      if (event.ctrlKey && (event.shiftKey || !["d", "u"].includes(event.key.toLowerCase()))) return;
      if (this.mode === INTERACTION_MODE.command) return;
      if (isEditable(event.target)) {
        this.setMode(INTERACTION_MODE.insert);
        return;
      }
      if (isModalContext(event.target, this.document, this.window)) return;
      const ownShellShortcut = Boolean(
        event.target?.closest?.(".tui-shell") && !event.target.closest?.(".tui-native-actions") && (SHELL_SHORTCUT_KEYS.has(event.key) || event.ctrlKey && ["d", "u"].includes(event.key.toLowerCase()))
      );
      const selectionShortcut = SELECTION_SHORTCUT_KEYS.has(event.key) || event.ctrlKey && ["d", "u"].includes(event.key.toLowerCase());
      if (isNativeControl(event.target) && !ownShellShortcut && !selectionShortcut) return;
      if (this.mode === INTERACTION_MODE.insert) this.setMode(INTERACTION_MODE.normal);
      if (event.key !== "g") this.gPendingUntil = 0;
      if (event.key === "/" || event.key === ":") return this.run(event, "command");
      if (event.key === "?") return this.run(event, "help");
      if (this.getContentMode?.() === "native") return;
      if (event.key === "j" || event.key === "ArrowDown") return this.run(event, "next");
      if (event.key === "k" || event.key === "ArrowUp") return this.run(event, "previous");
      if (event.key === "Home") return this.run(event, "first");
      if (event.key === "End" || event.key === "G") return this.run(event, "last");
      if (event.key === "PageDown") return this.run(event, "pageDown");
      if (event.key === "PageUp") return this.run(event, "pageUp");
      if (event.ctrlKey && event.key.toLowerCase() === "d") return this.run(event, "halfDown");
      if (event.ctrlKey && event.key.toLowerCase() === "u") return this.run(event, "halfUp");
      if (event.key === "Enter") return this.run(event, "open");
      if (event.key === "r") return this.run(event, "replyTopic");
      if (event.key === "R") return this.run(event, "replySelected");
      if (event.key === "Escape") return this.run(event, "escape");
      if (event.key === "g") {
        const now = Date.now();
        if (now <= this.gPendingUntil) {
          this.gPendingUntil = 0;
          return this.run(event, "first");
        }
        this.gPendingUntil = now + 700;
      }
    }
    run(event, action) {
      const handler = this.actions?.[action];
      if (!handler) return;
      const handled = handler(event);
      if (handled !== false) event.preventDefault();
    }
    stop() {
      this.abortController?.abort();
      this.abortController = null;
      this.mode = INTERACTION_MODE.normal;
    }
  };

  // src/core/navigator.js
  var ROUTES = Object.freeze({
    latest: "/latest",
    hot: "/hot",
    new: "/new",
    unread: "/unread",
    top: "/top",
    categories: "/categories"
  });
  var Navigator = class {
    constructor({ adapter, windowRef = window, assign } = {}) {
      this.adapter = adapter;
      this.window = windowRef;
      this.assign = assign || ((path) => this.window.location.assign(path));
    }
    visit(path) {
      const link = this.adapter.findInternalLink(path);
      if (link) {
        link.click();
        return { status: "success", message: `Opening ${path}`, native: true };
      }
      this.assign(path);
      return { status: "pending", message: `Loading ${path}`, native: false };
    }
    go(name) {
      const path = ROUTES[name];
      return path ? this.visit(path) : { status: "error", message: `Unknown route: ${name}` };
    }
    tag(value) {
      const tag = safeTag(value);
      return tag ? this.visit(`/tag/${encodeURIComponent(tag)}`) : { status: "error", message: "Usage: /tag <name>" };
    }
    open(item) {
      const link = this.adapter.getPrimaryLink(item);
      if (!link) return { status: "error", message: "No item selected" };
      link.click();
      return { status: "success", message: "Opening selection", native: true };
    }
    post(postNumber) {
      const number = Number(postNumber);
      if (!Number.isInteger(number) || number < 1) return { status: "error", message: "Invalid post number" };
      return this.visit(`${this.adapter.topicBasePath()}/${number}`);
    }
    back() {
      this.window.history.back();
      return { status: "pending", message: "Going back" };
    }
    forward() {
      this.window.history.forward();
      return { status: "pending", message: "Going forward" };
    }
  };

  // src/core/scheduler.js
  var FrameScheduler = class {
    constructor(windowRef, flush) {
      this.window = windowRef;
      this.flush = flush;
      this.frame = 0;
    }
    request() {
      if (this.frame) return;
      const request = this.window.requestAnimationFrame || ((callback) => this.window.setTimeout(callback, 16));
      this.frame = request(() => {
        this.frame = 0;
        this.flush();
      });
    }
    cancel() {
      if (!this.frame) return;
      const cancel = this.window.cancelAnimationFrame || this.window.clearTimeout;
      cancel?.call(this.window, this.frame);
      this.frame = 0;
    }
  };

  // src/core/selection-manager.js
  var SelectionManager = class {
    constructor({ documentRef = document, windowRef = window, onChange, onBoundary } = {}) {
      this.document = documentRef;
      this.window = windowRef;
      this.onChange = onChange;
      this.onBoundary = onBoundary;
      this.activeKey = null;
      this.byPath = /* @__PURE__ */ new Map();
    }
    items() {
      return [...this.document.querySelectorAll("[data-tui-selectable='true']")].filter((item) => isVisible(item, this.window));
    }
    keyFor(item) {
      return item?.dataset?.tuiKey || null;
    }
    current() {
      const items = this.items();
      return items.find((item) => this.keyFor(item) === this.activeKey) || null;
    }
    refresh() {
      const items = this.items();
      if (!items.length) {
        this.activeKey = null;
        return null;
      }
      const path = this.window.location?.pathname || "/";
      const remembered = this.byPath.get(path);
      let item = items.find((entry) => this.keyFor(entry) === this.activeKey) || items.find((entry) => this.keyFor(entry) === remembered) || items[0];
      return this.select(item, { scroll: false, focus: false });
    }
    select(item, { scroll = true, focus = false } = {}) {
      if (!item) return null;
      const key = this.keyFor(item);
      if (!key) return null;
      const items = this.items();
      const previouslySelected = items.find((candidate) => candidate.classList.contains("tui-selected")) || null;
      const changed = this.activeKey !== key || previouslySelected !== item;
      for (const candidate of items) {
        const active = candidate === item;
        if (candidate.classList.contains("tui-selected") !== active) candidate.classList.toggle("tui-selected", active);
        const tabIndex = active ? "0" : "-1";
        if (candidate.getAttribute("tabindex") !== tabIndex) candidate.setAttribute("tabindex", tabIndex);
        if (active && candidate.getAttribute("aria-current") !== "true") candidate.setAttribute("aria-current", "true");
        if (!active && candidate.hasAttribute("aria-current")) candidate.removeAttribute("aria-current");
      }
      this.activeKey = key;
      this.byPath.set(this.window.location?.pathname || "/", key);
      if (scroll && changed) this.scrollIfNeeded(item);
      if (focus) item.focus?.({ preventScroll: true });
      if (changed) this.onChange?.(item);
      return item;
    }
    scrollIfNeeded(item) {
      const rect = item.getBoundingClientRect?.();
      const viewportHeight = this.window.innerHeight || 800;
      const topInset = 52;
      const bottomInset = 48;
      if (!rect || rect.top >= topInset && rect.bottom <= viewportHeight - bottomInset) return;
      item.scrollIntoView?.({ block: "nearest", behavior: "auto" });
    }
    move(delta) {
      const items = this.items();
      if (!items.length) return null;
      const currentIndex = Math.max(0, items.indexOf(this.current()));
      const nextIndex = currentIndex + delta;
      if (nextIndex >= items.length) {
        this.onBoundary?.("end");
        return this.select(items.at(-1));
      }
      if (nextIndex < 0) return this.select(items[0]);
      return this.select(items[nextIndex]);
    }
    first() {
      return this.select(this.items()[0]);
    }
    last() {
      return this.select(this.items().at(-1));
    }
    page(direction, fraction = 1) {
      const distance = Math.max(120, (this.window.innerHeight || 800) * fraction) * direction;
      this.window.scrollBy?.({ top: distance, behavior: "auto" });
      const items = this.items();
      if (!items.length) return null;
      const targetY = direction > 0 ? (this.window.innerHeight || 800) - 64 : 64;
      const visible = items.filter((item) => {
        const rect = item.getBoundingClientRect?.();
        return rect && rect.bottom >= 0 && rect.top <= (this.window.innerHeight || 800);
      });
      const pool = visible.length ? visible : items;
      const target = pool.reduce((best, item) => {
        const distanceToTarget = Math.abs((item.getBoundingClientRect?.().top || 0) - targetY);
        return !best || distanceToTarget < best.distance ? { item, distance: distanceToTarget } : best;
      }, null)?.item;
      return this.select(target || (direction > 0 ? items.at(-1) : items[0]));
    }
    syncFromPointer(target) {
      const item = target?.closest?.("[data-tui-selectable='true']");
      if (item) this.select(item, { scroll: false, focus: false });
    }
    clear() {
      for (const item of this.items()) {
        item.classList.remove("tui-selected");
        item.removeAttribute("aria-current");
        item.removeAttribute("tabindex");
      }
      this.activeKey = null;
    }
  };

  // src/core/controller.js
  var PENDING_KEY = "linuxdo-tui-pending-intent";
  var THEME_ALIASES = Object.freeze({
    codex: "codex-mono",
    "codex-mono": "codex-mono",
    amber: "operator-amber",
    "operator-amber": "operator-amber",
    paper: "paper-tty",
    "paper-tty": "paper-tty",
    follow: "follow-site",
    "follow-site": "follow-site"
  });
  var AppController = class {
    constructor({ documentRef = document, windowRef = window } = {}) {
      this.document = documentRef;
      this.window = windowRef;
      let storage = null;
      try {
        storage = this.window.localStorage;
      } catch {
        storage = null;
      }
      this.store = new PreferenceStore(storage);
      this.adapter = new DiscourseAdapter(documentRef, windowRef);
      this.ledger = new DomLedger();
      this.navigator = new Navigator({ adapter: this.adapter, windowRef });
      this.themeManager = new ThemeManager({
        registry: createProfileRegistry(),
        store: this.store,
        adapter: this.adapter,
        documentRef,
        windowRef,
        onChange: () => this.schedule()
      });
      this.selection = new SelectionManager({
        documentRef,
        windowRef,
        onChange: (item) => this.handleSelectionChange(item),
        onBoundary: (edge) => this.handleBoundary(edge)
      });
      this.state = {
        routeKind: ROUTE_KIND.other,
        interactionMode: "normal",
        pendingIntent: this.readPendingIntent(),
        ...this.preferenceSnapshot()
      };
      this.registry = createDefaultCommands(() => this.commandContext());
      this.shell = new Shell({
        adapter: this.adapter,
        ledger: this.ledger,
        store: this.store,
        themeManager: this.themeManager,
        registry: this.registry,
        documentRef,
        windowRef,
        onModeChange: (mode) => this.inputRouter?.setMode(mode),
        onPreference: (key, value) => this.setPreference(key, value),
        onNavToggle: () => this.setPreference("navCollapsed", String(!this.state.navCollapsed)),
        onContextToggle: () => this.schedule()
      });
      this.list = new TopicListModule({ adapter: this.adapter, documentRef, windowRef });
      this.transcript = new TranscriptModule({
        adapter: this.adapter,
        shell: this.shell,
        documentRef,
        windowRef
      });
      this.composer = new ComposerModule({
        adapter: this.adapter,
        documentRef,
        windowRef,
        getReturnFocus: () => this.selection.current(),
        onModeChange: (mode, detail) => {
          this.inputRouter?.setMode(mode);
          if (detail) this.shell.showStatus(detail);
        }
      });
      this.inputRouter = new InputRouter({
        documentRef,
        windowRef,
        getContentMode: () => this.state.contentMode,
        onModeChange: (mode) => this.handleModeChange(mode),
        actions: {
          command: () => this.shell.commandLine.open(),
          help: () => this.shell.openHelp(),
          next: () => this.selection.move(1),
          previous: () => this.selection.move(-1),
          first: () => this.selection.first(),
          last: () => this.selection.last(),
          pageDown: () => this.selection.page(1, 1),
          pageUp: () => this.selection.page(-1, 1),
          halfDown: () => this.selection.page(1, 0.5),
          halfUp: () => this.selection.page(-1, 0.5),
          open: () => this.state.routeKind === ROUTE_KIND.list ? this.openSelection() : false,
          replyTopic: () => this.state.routeKind === ROUTE_KIND.topic ? this.reply() : false,
          replySelected: () => this.state.routeKind === ROUTE_KIND.topic ? this.replySelected() : false,
          escape: () => this.shell.closeOverlays()
        }
      });
      this.scheduler = new FrameScheduler(windowRef, () => this.flush());
      this.observer = null;
      this.pendingIntentTimer = 0;
      this.abortController = new AbortController();
      this.moduleFailures = /* @__PURE__ */ new Set();
      this.started = false;
      this.flushing = false;
      this.lastHref = this.window.location?.href || "";
    }
    start() {
      if (this.started) return;
      this.started = true;
      this.themeManager.start();
      this.inputRouter.start();
      this.bindEvents();
      this.observe();
      if (this.state.pendingIntent) this.armPendingIntent();
      this.schedule();
    }
    bindEvents() {
      const signal = this.abortController.signal;
      for (const event of ["popstate", "hashchange"]) {
        this.window.addEventListener?.(event, () => this.schedule(), { signal });
      }
      if ("onurlchange" in this.window) {
        this.window.addEventListener?.("urlchange", () => this.schedule(), { signal });
      }
      this.window.addEventListener?.("resize", () => this.schedule(), { signal });
      for (const event of ["DOMContentLoaded", "turbo:load", "page:changed"]) {
        this.document.addEventListener(event, () => this.schedule(), { signal });
      }
      this.window.addEventListener?.("storage", (event) => {
        if (Object.values(STORAGE_KEYS).includes(event.key)) this.schedule();
      }, { signal });
      this.document.addEventListener("click", (event) => {
        if (event.defaultPrevented) return;
        this.selection.syncFromPointer(event.target);
      }, { signal, capture: true });
      this.document.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const row = event.target.closest?.(".tui-session-row[data-tui-selectable='true']");
        if (!row || event.target.closest?.("a, button, input, textarea, select, summary, [role='button'], [role='link'], [data-user-card]")) return;
        const result = this.navigator.open(row);
        this.shell.showStatus(result.message, result.status);
      }, { signal });
    }
    observe() {
      const root = this.document.documentElement;
      if (!root || typeof this.window.MutationObserver !== "function") return;
      this.observer = new this.window.MutationObserver((records) => {
        const relevant = records.filter((record) => {
          const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
          if (this.state.routeKind === ROUTE_KIND.topic && target?.closest?.(
            ".topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container"
          )) return false;
          if (this.state.routeKind === ROUTE_KIND.topic && record.type === "attributes" && record.attributeName === "class" && target?.closest?.(".topic-post")) return false;
          if (!target?.closest?.("[data-linuxdo-tui-injected='true']")) return true;
          return [...record.addedNodes || []].some((node) => node.nodeType === 1 && !node.hasAttribute?.("data-linuxdo-tui-injected"));
        });
        if (!relevant.length) return;
        this.schedule();
      });
      this.connectObserver();
    }
    connectObserver() {
      if (!this.observer || !this.document.documentElement) return;
      this.observer.observe(this.document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "class",
          "hidden",
          "href",
          "media",
          "data-theme-id",
          "data-color-scheme",
          "data-topic-id",
          "data-post-number",
          "aria-hidden",
          "aria-busy"
        ]
      });
    }
    schedule() {
      if (this.started) this.scheduler.request();
    }
    flush() {
      if (!this.started || this.flushing || !this.document.body) return;
      this.flushing = true;
      this.observer?.disconnect();
      try {
        const href = this.window.location?.href || "";
        const routeChanged = href !== this.lastHref;
        this.lastHref = href;
        const previousRoute = this.state.routeKind;
        this.state = { ...this.state, ...this.preferenceSnapshot(), routeKind: this.adapter.classifyRoute() };
        this.themeManager.refreshFollowSite();
        if (!this.shell.root) {
          const ready = this.runModule("shell", () => this.shell.mount(), () => this.shell.destroy());
          if (!ready || !this.shell.root) throw new Error("TUI shell is unavailable");
        }
        if (routeChanged || previousRoute !== this.state.routeKind) this.handleRouteExit(previousRoute);
        const failedContentModule = this.state.routeKind === ROUTE_KIND.list ? "list" : this.state.routeKind === ROUTE_KIND.topic ? "transcript" : "";
        if (failedContentModule && this.moduleFailures.has(failedContentModule)) this.state.contentMode = "native";
        this.shell.update(this.state);
        this.applyRootState();
        if (this.state.contentMode === "tui") this.mountRouteModule();
        else {
          this.list.unmount();
          this.transcript.unmount();
          this.selection.clear();
        }
        if (this.state.contentMode === "tui") this.runModule("composer", () => this.composer.update(), () => this.composer.destroy());
        else this.composer.destroy();
        if (this.state.contentMode === "tui") this.selection.refresh();
        this.processPendingIntent();
      } catch (error) {
        console.error("[linuxdo-tui] core refresh failed; TUI unloaded and native linux.do restored", error);
        this.state.contentMode = "native";
        this.state.interactionMode = "normal";
        this.destroy();
      } finally {
        this.flushing = false;
        if (this.started) this.connectObserver();
      }
    }
    mountRouteModule() {
      if (this.state.routeKind === ROUTE_KIND.list) {
        this.transcript.unmount();
        this.runModule("list", () => this.list.mounted ? this.list.update() : this.list.mount(), () => this.list.unmount());
      } else if (this.state.routeKind === ROUTE_KIND.topic) {
        this.list.unmount();
        this.runModule("transcript", () => this.transcript.mounted ? this.transcript.update() : this.transcript.mount(), () => this.transcript.unmount());
      } else {
        this.list.unmount();
        this.transcript.unmount();
      }
    }
    handleRouteExit(previousRoute) {
      this.selection.clear();
      if (previousRoute === ROUTE_KIND.list) this.list.unmount();
      if (previousRoute === ROUTE_KIND.topic) this.transcript.unmount();
      this.moduleFailures.delete("list");
      this.moduleFailures.delete("transcript");
      const intent = this.state.pendingIntent;
      if (intent && !this.window.location.pathname.startsWith(intent.topicPath)) this.clearPendingIntent();
    }
    runModule(name, operation, rollback) {
      if (this.moduleFailures.has(name)) return false;
      try {
        operation();
        return true;
      } catch (error) {
        this.moduleFailures.add(name);
        try {
          rollback?.();
        } catch {
        }
        console.error(`[linuxdo-tui] ${name} disabled; native content remains available`, error);
        this.shell?.showStatus?.(`${name} enhancement disabled · native content restored`, "error");
        if (["list", "transcript"].includes(name)) {
          this.state.contentMode = "native";
          this.shell?.update?.(this.state);
          this.applyRootState();
        }
        return false;
      }
    }
    applyRootState() {
      const root = this.document.documentElement;
      root.classList.add("linuxdo-tui-shell");
      root.classList.remove("linuxdo-tui-booting");
      root.dataset.tuiRoute = this.state.routeKind;
      root.dataset.tuiMode = this.state.interactionMode;
      root.dataset.tuiContentMode = this.state.contentMode;
      root.dataset.tuiDensity = this.state.density;
      root.dataset.tuiMediaMode = this.state.mediaMode;
    }
    handleModeChange(mode) {
      this.state.interactionMode = mode;
      this.shell.setMode(mode);
    }
    handleSelectionChange(item) {
      if (this.state.routeKind === ROUTE_KIND.topic) this.transcript.updateContext(item);
    }
    handleBoundary(edge) {
      if (edge !== "end" || this.state.routeKind !== ROUTE_KIND.list) return;
      const control = this.adapter.getLoadMoreControl();
      if (control) {
        control.click();
        this.shell.showStatus("Loading more sessions…", "pending");
      }
    }
    openSelection() {
      if (this.state.routeKind !== ROUTE_KIND.list) {
        return { status: "error", message: "Open selection is available on topic lists" };
      }
      const result = this.navigator.open(this.selection.current());
      this.shell.showStatus(result.message, result.status);
      return result;
    }
    reply(postNumber) {
      if (this.state.routeKind !== ROUTE_KIND.topic) return { status: "error", message: "Reply is available inside a topic" };
      if (!postNumber) {
        const ok = this.adapter.triggerTopicReply();
        const result2 = ok ? { status: "success", message: "Native topic composer opened" } : { status: "error", message: "Native topic reply control is unavailable" };
        this.shell.showStatus(result2.message, result2.status);
        return result2;
      }
      const number = Number(postNumber);
      if (!Number.isInteger(number) || number < 1) return { status: "error", message: "Usage: /reply <post number>" };
      const post = this.transcript.findPost(number);
      if (post) return this.triggerPostReply(post);
      this.setPendingIntent(number);
      const result = this.navigator.post(number);
      this.shell.showStatus(`Opening #${number} before reply…`, "pending");
      return result;
    }
    refreshView() {
      const action = this.adapter.getTopicUpdateNotices().map((notice) => this.adapter.getTopicUpdateAction(notice)).find(Boolean);
      if (!action) return { status: "info", message: "No new data is available to merge" };
      action.click();
      this.schedule();
      return { status: "pending", message: "Merging new data into the current view…" };
    }
    replySelected() {
      if (this.state.routeKind !== ROUTE_KIND.topic) return;
      const post = this.selection.current();
      const result = post ? this.triggerPostReply(post) : { status: "error", message: "No post selected" };
      this.shell.showStatus(result.message, result.status);
      return result;
    }
    triggerPostReply(post) {
      this.selection.select(post, { scroll: false });
      post.scrollIntoView?.({ block: "center", behavior: "auto" });
      const number = post.getAttribute("data-post-number") || "?";
      const ok = this.adapter.triggerPostReply(post);
      if (ok) this.window.setTimeout(() => post.scrollIntoView?.({ block: "center", behavior: "auto" }), 0);
      return ok ? { status: "success", message: `Native composer opened for #${number}` } : { status: "error", message: `Reply control for #${number} is unavailable` };
    }
    setPendingIntent(postNumber) {
      const intent = { type: "reply", postNumber, topicPath: this.adapter.topicBasePath(), expiresAt: Date.now() + 15e3 };
      this.state.pendingIntent = intent;
      try {
        this.window.sessionStorage?.setItem(PENDING_KEY, JSON.stringify(intent));
      } catch {
      }
      this.armPendingIntent();
    }
    readPendingIntent() {
      try {
        const intent = JSON.parse(this.window.sessionStorage?.getItem(PENDING_KEY) || "null");
        return intent?.type === "reply" && intent.expiresAt > Date.now() ? intent : null;
      } catch {
        return null;
      }
    }
    clearPendingIntent() {
      this.window.clearTimeout(this.pendingIntentTimer);
      this.pendingIntentTimer = 0;
      this.state.pendingIntent = null;
      try {
        this.window.sessionStorage?.removeItem(PENDING_KEY);
      } catch {
      }
    }
    processPendingIntent() {
      const intent = this.state.pendingIntent;
      if (!intent) return;
      if (intent.expiresAt <= Date.now()) {
        this.clearPendingIntent();
        this.shell.showStatus("Reply target timed out", "error");
        return;
      }
      if (this.state.routeKind !== ROUTE_KIND.topic) return;
      const post = this.transcript.findPost(intent.postNumber);
      if (!post) return;
      const result = this.triggerPostReply(post);
      if (result.status === "success") this.clearPendingIntent();
      this.shell.showStatus(result.message, result.status);
    }
    armPendingIntent() {
      this.window.clearTimeout(this.pendingIntentTimer);
      const intent = this.state.pendingIntent;
      if (!intent) return;
      const delay = Math.max(0, intent.expiresAt - Date.now());
      this.pendingIntentTimer = this.window.setTimeout(() => {
        if (this.state.pendingIntent !== intent) return;
        this.clearPendingIntent();
        this.shell.showStatus("Reply target timed out", "error");
      }, delay);
    }
    setPreference(key, value) {
      const map = {
        profile: STORAGE_KEYS.profile,
        density: STORAGE_KEYS.density,
        contentMode: STORAGE_KEYS.contentMode,
        mediaMode: STORAGE_KEYS.mediaMode,
        navWidth: STORAGE_KEYS.navWidth,
        navCollapsed: STORAGE_KEYS.navCollapsed
      };
      const storageKey = map[key];
      if (!storageKey || !this.store.set(storageKey, value)) {
        return { status: "error", message: `Invalid ${key}: ${value || "missing"}` };
      }
      if (key === "profile") this.themeManager.apply(value, { persist: false });
      this.state = { ...this.state, ...this.preferenceSnapshot() };
      this.schedule();
      return { status: "success", message: `${key} → ${value}` };
    }
    preferenceSnapshot() {
      const preferences = this.store.snapshot();
      if (!this.store.has(STORAGE_KEYS.density) && (this.window.innerWidth || 1440) < 760) {
        preferences.density = "comfortable";
      }
      return preferences;
    }
    commandContext() {
      return {
        navigator: this.navigator,
        open: () => this.openSelection(),
        search: (query) => this.adapter.triggerSearch(query) ? { status: "success", message: query ? `Searching: ${query}` : "Native search opened" } : { status: "error", message: "Native search is unavailable" },
        refresh: () => this.refreshView(),
        reply: (postNumber) => this.reply(postNumber),
        theme: (alias) => {
          if (!alias) {
            this.shell.openPalette();
            return { status: "success", message: "Appearance opened" };
          }
          const profile2 = THEME_ALIASES[String(alias).toLowerCase()];
          return profile2 ? this.setPreference("profile", profile2) : { status: "error", message: "Usage: /theme codex|amber|paper|follow" };
        },
        preference: (key, value) => this.setPreference(key, value),
        help: () => this.shell.openHelp()
      };
    }
    destroy() {
      this.started = false;
      this.scheduler.cancel();
      this.window.clearTimeout(this.pendingIntentTimer);
      this.pendingIntentTimer = 0;
      this.observer?.disconnect();
      this.abortController.abort();
      const cleanups = [
        () => this.inputRouter.stop(),
        () => this.list.unmount(),
        () => this.transcript.unmount(),
        () => this.composer.destroy(),
        () => this.selection.clear(),
        () => this.shell.destroy(),
        () => this.themeManager.destroy()
      ];
      for (const cleanup of cleanups) {
        try {
          cleanup();
        } catch {
        }
      }
      const root = this.document.documentElement;
      root.classList.remove("linuxdo-tui-shell", "linuxdo-tui-booting", "tui-route-list", "tui-route-topic", "tui-composer-open");
      root.style.removeProperty("--tui-nav-width");
      for (const key of [
        "tuiRoute",
        "tuiMode",
        "tuiContentMode",
        "tuiDensity",
        "tuiMediaMode",
        "tuiNavCollapsed",
        "tuiProfile",
        "tuiProfilePreference",
        "tuiProfileType"
      ]) delete root.dataset[key];
      this.document.body?.classList.remove("tui-route-list", "tui-route-topic", "tui-composer-open");
    }
  };

  // src/main.js
  var STYLE_ID = "linuxdo-tui-styles";
  var bootstrapped = false;
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = ':root {\n  --tui-canvas: #0d0f0e;\n  --tui-surface: #151817;\n  --tui-surface-raised: #1b1f1d;\n  --tui-text: #e8ebe8;\n  --tui-muted: #a3ada8;\n  --tui-faint: #9ca6a1;\n  --tui-border: #3a413d;\n  --tui-border-strong: #59625d;\n  --tui-accent: #69c3c9;\n  --tui-accent-text: #081010;\n  --tui-selection: #303a31;\n  --tui-hover: #202522;\n  --tui-success: #77b47b;\n  --tui-warning: #d8a24a;\n  --tui-danger: #dc7878;\n  --tui-shadow: #00000070;\n  --tui-nav-width: 224px;\n  --tui-context-width: 264px;\n  --tui-top-height: 52px;\n  --tui-status-height: 36px;\n  --tui-row-height: 44px;\n  --tui-mono: ui-monospace, "SFMono-Regular", "Cascadia Mono", "JetBrains Mono",\n    "Noto Sans Mono CJK SC", "PingFang SC", "Microsoft YaHei", monospace;\n}\n\n:root[data-tui-density="comfortable"] { --tui-row-height: 56px; }\n:root.linuxdo-tui-booting { background: var(--tui-canvas); color-scheme: dark; }\n:root.linuxdo-tui-shell[data-tui-content-mode="tui"][data-tui-profile-type="dark"] { color-scheme: dark; }\n:root.linuxdo-tui-shell[data-tui-content-mode="tui"][data-tui-profile-type="light"] { color-scheme: light; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"],\n.linuxdo-tui-shell[data-tui-content-mode="tui"] body {\n  min-height: 100%;\n  background: var(--tui-canvas) !important;\n  color: var(--tui-text) !important;\n  font-family: var(--tui-mono) !important;\n}\n\n.tui-shell,\n.tui-command,\n.tui-overlay-backdrop {\n  color: var(--tui-text);\n  font-family: var(--tui-mono);\n}\n\n.linuxdo-tui-shell body {\n  padding-top: var(--tui-top-height) !important;\n  padding-bottom: var(--tui-status-height) !important;\n}\n\n.linuxdo-tui-shell *,\n.linuxdo-tui-shell *::before,\n.linuxdo-tui-shell *::after { box-sizing: border-box; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] a,\n.tui-shell a,\n.tui-command a,\n.tui-overlay-backdrop a { color: var(--tui-text); }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] a:hover,\n.tui-shell a:hover,\n.tui-command a:hover,\n.tui-overlay-backdrop a:hover { color: var(--tui-accent); }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] :is(button, input, textarea, select),\n.tui-shell :is(button, input, textarea, select),\n.tui-command :is(button, input, textarea, select),\n.tui-overlay-backdrop :is(button, input, textarea, select) { font: inherit; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] :focus-visible,\n.tui-shell :focus-visible,\n.tui-command :focus-visible,\n.tui-overlay-backdrop :focus-visible {\n  outline: 1px solid var(--tui-accent) !important;\n  outline-offset: 2px;\n}\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] ::selection,\n.tui-shell ::selection,\n.tui-command ::selection,\n.tui-overlay-backdrop ::selection { background: color-mix(in srgb, var(--tui-accent) 38%, transparent); }\n:root.tui-theme-transitioning,\n:root.tui-theme-transitioning body,\n:root.tui-theme-transitioning :is(\n  .tui-topbar, .tui-nav, .tui-context, .tui-status, .tui-command, .tui-overlay-backdrop,\n  .tui-palette, .tui-help, #main-outlet, .topic-list-item, .tui-transcript-post, .tui-composer\n) {\n  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;\n}\n.linuxdo-tui-shell[data-tui-content-mode="tui"] ::-webkit-scrollbar { width: 10px; height: 10px; }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] ::-webkit-scrollbar-track { background: var(--tui-canvas); }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] ::-webkit-scrollbar-thumb { background: var(--tui-border-strong); border: 2px solid var(--tui-canvas); }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] .d-header-wrap,\n.linuxdo-tui-shell[data-tui-content-mode="tui"] .d-header { height: 0 !important; min-height: 0 !important; overflow: visible; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] .d-header .contents > :not(.panel) { display: none !important; }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] .sidebar-wrapper { display: none !important; }\n.linuxdo-tui-shell[data-tui-content-mode="tui"] #main-outlet-wrapper {\n  display: block !important;\n  width: 100% !important;\n  max-width: none !important;\n  min-height: 0;\n  margin: 0 !important;\n}\n.linuxdo-tui-shell[data-tui-content-mode="tui"] #main-outlet {\n  width: auto !important;\n  max-width: none !important;\n  margin: 0 0 0 var(--tui-nav-width) !important;\n  padding: 20px 28px 48px !important;\n  background: var(--tui-canvas);\n}\n.linuxdo-tui-shell[data-tui-content-mode="tui"][data-tui-nav-collapsed="true"] #main-outlet {\n  margin-left: 0 !important;\n}\n\n.linuxdo-tui-shell[data-tui-content-mode="native"] .tui-nav,\n.linuxdo-tui-shell[data-tui-content-mode="native"] .tui-context,\n.linuxdo-tui-shell[data-tui-content-mode="native"] .tui-topbar { display: none !important; }\n.linuxdo-tui-shell[data-tui-content-mode="native"] body { padding-top: 0 !important; }\n.linuxdo-tui-shell[data-tui-content-mode="native"] #main-outlet { margin-bottom: 18px; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"] .btn,\n.linuxdo-tui-shell[data-tui-content-mode="tui"] button,\n.tui-shell .btn,\n.tui-shell button,\n.tui-command button,\n.tui-overlay-backdrop button {\n  border-radius: 0 !important;\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .linuxdo-tui-shell *, .linuxdo-tui-shell *::before, .linuxdo-tui-shell *::after {\n    animation-duration: 0.001ms !important;\n    transition-duration: 0.001ms !important;\n    scroll-behavior: auto !important;\n  }\n}\n\n.tui-shell { color: var(--tui-text); font-family: var(--tui-mono); }\n\n.tui-topbar {\n  position: fixed;\n  z-index: 1001;\n  inset: 0 0 auto;\n  height: var(--tui-top-height);\n  display: flex;\n  align-items: center;\n  gap: 22px;\n  padding: 0 18px;\n  border-bottom: 1px solid var(--tui-border);\n  background: color-mix(in srgb, var(--tui-canvas) 96%, transparent);\n  box-shadow: 0 8px 24px var(--tui-shadow);\n  backdrop-filter: blur(12px);\n}\n\n.tui-brand {\n  flex: 0 0 auto;\n  color: var(--tui-text) !important;\n  font-size: 18px;\n  font-weight: 700;\n  letter-spacing: -0.04em;\n  text-decoration: none !important;\n}\n\n.tui-top-path { color: var(--tui-muted); white-space: nowrap; }\n.tui-top-tabs { display: flex; align-self: stretch; gap: 6px; }\n.tui-top-tabs .tui-nav-link {\n  display: grid;\n  place-items: center;\n  min-width: 68px;\n  padding: 0 12px;\n  border-bottom: 2px solid transparent;\n  color: var(--tui-muted);\n  text-decoration: none;\n}\n.tui-top-tabs .tui-nav-link.is-active { color: var(--tui-warning); border-color: var(--tui-warning); }\n\n.tui-command-button {\n  margin-left: auto;\n  min-height: 36px;\n  padding: 5px 10px;\n  color: var(--tui-muted);\n  background: transparent;\n  border: 1px solid transparent;\n  cursor: pointer;\n}\n.tui-nav-toggle {\n  display: none;\n  min-height: 36px;\n  padding: 5px 8px;\n  color: var(--tui-muted);\n  background: transparent;\n  border: 1px solid var(--tui-border);\n  cursor: pointer;\n}\n.tui-command-button:hover { color: var(--tui-text); border-color: var(--tui-border); }\n\n.tui-native-actions { display: flex; align-items: center; gap: 8px; min-width: 0; }\n.tui-native-actions .panel,\n.tui-native-actions .d-header-icons { display: flex !important; align-items: center; gap: 6px; margin: 0; }\n.tui-native-actions .panel { margin: 0 !important; }\n.tui-native-actions button,\n.tui-native-actions .btn {\n  min-width: 36px;\n  min-height: 36px;\n  color: var(--tui-text) !important;\n  background: transparent !important;\n  border: 1px solid transparent !important;\n}\n.tui-native-actions button:hover,\n.tui-native-actions .btn:hover { border-color: var(--tui-border) !important; background: var(--tui-hover) !important; }\n\n.tui-nav {\n  position: fixed;\n  z-index: 700;\n  inset: var(--tui-top-height) auto var(--tui-status-height) 0;\n  width: var(--tui-nav-width);\n  display: flex;\n  flex-direction: column;\n  overflow: auto;\n  padding: 20px 14px 14px;\n  border-right: 1px solid var(--tui-border);\n  background: var(--tui-canvas);\n}\n.tui-nav.is-collapsed { transform: translateX(-100%); }\n.linuxdo-tui-shell[data-tui-nav-collapsed="true"] .tui-nav-toggle { display: inline-flex; }\n\n.tui-pane-heading {\n  padding: 0 8px 10px;\n  border-bottom: 1px solid var(--tui-border);\n  color: var(--tui-muted);\n  font-size: 12px;\n  letter-spacing: 0.08em;\n}\n.tui-workspace-heading { margin-top: 40px; }\n.tui-nav-group { display: grid; gap: 2px; padding-top: 10px; }\n.tui-nav-group .tui-nav-link {\n  min-height: 36px;\n  display: flex;\n  align-items: center;\n  padding: 0 10px;\n  color: var(--tui-muted);\n  text-decoration: none;\n  white-space: pre;\n}\n.tui-nav-group .tui-nav-link:hover { color: var(--tui-text); background: var(--tui-hover); }\n.tui-nav-group .tui-nav-link.is-active { color: var(--tui-warning); background: var(--tui-selection); }\n.tui-nav-footer { margin-top: auto; display: grid; gap: 4px; }\n.tui-theme-trigger,\n.tui-nav-collapse {\n  width: 100%;\n  min-height: 36px;\n  padding: 0 8px;\n  color: var(--tui-muted);\n  text-align: left;\n  background: transparent;\n  border: 1px solid transparent;\n  cursor: pointer;\n}\n.tui-theme-trigger:hover,\n.tui-nav-collapse:hover { color: var(--tui-text); border-color: var(--tui-border); }\n\n.tui-context {\n  position: fixed;\n  z-index: 650;\n  inset: var(--tui-top-height) 0 var(--tui-status-height) auto;\n  width: var(--tui-context-width);\n  overflow: auto;\n  padding: 20px 18px;\n  border-left: 1px solid var(--tui-border);\n  background: var(--tui-canvas);\n}\n.tui-context[hidden] { display: none !important; }\n.tui-context-heading { display: flex; align-items: center; justify-content: space-between; }\n.tui-context-close {\n  display: none;\n  min-height: 36px;\n  padding-inline: 8px;\n  border: 0;\n  color: var(--tui-muted);\n  background: transparent;\n  cursor: pointer;\n}\n.tui-context-backdrop {\n  position: fixed;\n  z-index: 1400;\n  inset: 0;\n}\n.tui-context-backdrop[hidden] { display: none !important; }\n.tui-context-body { padding: 12px 5px; }\n.tui-context-label { margin-top: 14px; color: var(--tui-muted); font-size: 11px; letter-spacing: 0.08em; }\n.tui-context-value { margin-top: 3px; color: var(--tui-text); line-height: 1.5; overflow-wrap: anywhere; }\n.tui-context-shortcuts { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--tui-border); color: var(--tui-muted); white-space: pre-line; line-height: 1.75; }\n.tui-status {\n  position: fixed;\n  z-index: 1100;\n  inset: auto 0 0;\n  height: var(--tui-status-height);\n  display: flex;\n  align-items: center;\n  gap: 14px;\n  padding: 0 12px;\n  border-top: 1px solid var(--tui-border);\n  background: var(--tui-canvas);\n  color: var(--tui-muted);\n  font-size: 12px;\n}\n.tui-mode-chip {\n  height: 36px;\n  min-width: 84px;\n  padding: 0 10px;\n  border: 0;\n  background: var(--tui-selection);\n  color: var(--tui-warning);\n  font-weight: 700;\n  cursor: pointer;\n}\n:root[data-tui-mode="insert"] .tui-mode-chip { color: var(--tui-accent); }\n.tui-status-path { color: var(--tui-text); }\n.tui-status-message { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.tui-status-message[data-status="error"] { color: var(--tui-danger); }\n.tui-status-message[data-status="success"] { color: var(--tui-success); }\n.tui-status-message[data-status="pending"] { color: var(--tui-warning); }\n.tui-status-theme { min-height: 36px; margin-left: auto; padding-inline: 8px; color: var(--tui-muted); background: transparent; border: 0; cursor: pointer; }\n.tui-status-context {\n  display: none;\n  min-height: 36px;\n  padding-inline: 8px;\n  color: var(--tui-muted);\n  background: transparent;\n  border: 1px solid transparent;\n  cursor: pointer;\n}\n.tui-status-context[hidden] { display: none !important; }\n.tui-status-context[aria-expanded="true"] { color: var(--tui-warning); border-color: var(--tui-border); }\n\n.tui-command {\n  position: fixed;\n  z-index: 1200;\n  inset: auto 0 var(--tui-status-height);\n  border-top: 1px solid var(--tui-warning);\n  background: var(--tui-canvas);\n  box-shadow: 0 -16px 44px var(--tui-shadow);\n}\n.tui-command[hidden] { display: none !important; }\n.tui-command-row { min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 8px 16px; }\n.tui-command-input {\n  flex: 1;\n  height: 38px;\n  padding: 0 8px;\n  border: 0 !important;\n  outline: 0 !important;\n  color: var(--tui-text);\n  background: transparent;\n  font-size: 18px;\n  caret-color: var(--tui-warning);\n}\n.tui-command-hints { color: var(--tui-muted); white-space: nowrap; }\n.tui-command-completions { display: grid; border-bottom: 1px solid var(--tui-border); }\n.tui-completion {\n  min-height: 38px;\n  display: grid;\n  grid-template-columns: minmax(160px, 26%) 1fr;\n  align-items: center;\n  padding: 0 30px;\n  color: var(--tui-muted);\n  text-align: left;\n  background: var(--tui-canvas);\n  border: 0;\n  border-bottom: 1px solid var(--tui-border);\n  cursor: pointer;\n}\n.tui-completion.is-active { color: var(--tui-text); background: var(--tui-selection); box-shadow: inset 2px 0 var(--tui-warning); }\n\n.tui-overlay-backdrop {\n  position: fixed;\n  z-index: 1500;\n  inset: 0;\n  display: grid;\n  place-items: center;\n  padding: 24px;\n  background: color-mix(in srgb, var(--tui-canvas) 72%, transparent);\n  backdrop-filter: blur(5px);\n}\n.tui-palette,\n.tui-help {\n  width: min(680px, 100%);\n  max-height: min(760px, calc(100vh - 48px));\n  overflow: auto;\n  border: 1px solid var(--tui-border-strong);\n  background: var(--tui-surface);\n  box-shadow: 0 24px 80px var(--tui-shadow);\n}\n.tui-overlay-title { padding: 16px 18px; border-bottom: 1px solid var(--tui-border); color: var(--tui-warning); }\n.tui-palette-list { display: grid; }\n.tui-palette-group {\n  padding: 8px 18px 5px;\n  border-bottom: 1px solid var(--tui-border);\n  color: var(--tui-faint);\n  font-size: 10px;\n  letter-spacing: 0.12em;\n}\n.tui-palette-item {\n  min-height: 48px;\n  display: grid;\n  grid-template-columns: minmax(180px, 42%) 1fr;\n  align-items: center;\n  padding: 8px 18px;\n  border: 0;\n  border-bottom: 1px solid var(--tui-border);\n  color: var(--tui-text);\n  text-align: left;\n  background: transparent;\n  cursor: pointer;\n}\n.tui-palette-item span:last-child { color: var(--tui-muted); }\n.tui-palette-item.is-active { background: var(--tui-selection); box-shadow: inset 3px 0 var(--tui-accent); }\n.tui-help-grid { display: grid; grid-template-columns: minmax(170px, 38%) 1fr; gap: 1px; background: var(--tui-border); }\n.tui-help-grid > * { min-height: 36px; padding: 9px 14px; background: var(--tui-surface); }\n.tui-help-grid kbd { color: var(--tui-accent); }\n.tui-close { margin: 16px; padding: 8px 14px; color: var(--tui-text); background: transparent; border: 1px solid var(--tui-border); cursor: pointer; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"].tui-route-list #main-outlet { max-width: none !important; }\n.tui-route-list .list-controls { display: none !important; }\n.tui-route-list .topic-list { width: 100%; border-collapse: collapse; color: var(--tui-text); background: transparent; }\n.tui-route-list .topic-list-header tr,\n.tui-route-list .topic-list-item {\n  display: grid;\n  grid-template-columns: minmax(360px, 1fr) 110px 74px 74px 98px;\n  align-items: stretch;\n}\n.tui-route-list .topic-list-header th {\n  width: auto !important;\n  max-width: 100% !important;\n  min-width: 0;\n  padding: 10px 12px;\n  border-bottom: 1px solid var(--tui-border);\n  color: var(--tui-muted);\n  font-size: 11px;\n  font-weight: 500;\n  letter-spacing: 0.08em;\n  text-align: left;\n}\n.tui-route-list .topic-list-header th.posts,\n.tui-route-list .topic-list-header th.views,\n.tui-route-list .topic-list-header th.activity { text-align: right; }\n.tui-route-list .topic-list-item {\n  position: relative;\n  min-height: var(--tui-row-height);\n  border-bottom: 1px solid var(--tui-border);\n  background: transparent;\n  transition: background-color 120ms ease;\n}\n.tui-route-list .topic-list-item:hover { background: var(--tui-hover); }\n.tui-route-list .topic-list-item.tui-new-session { animation: tui-new-session 500ms ease-out both; }\n@keyframes tui-new-session {\n  from { background: color-mix(in srgb, var(--tui-accent) 24%, transparent); }\n  to { background: transparent; }\n}\n.tui-route-list .topic-list-item.tui-selected {\n  background: var(--tui-selection);\n  box-shadow: inset 2px 0 var(--tui-warning), inset 0 0 0 1px color-mix(in srgb, var(--tui-warning) 58%, transparent);\n}\n.tui-route-list .topic-list-item > td {\n  width: auto !important;\n  max-width: 100% !important;\n  min-width: 0;\n  min-height: var(--tui-row-height);\n  display: flex;\n  align-items: center;\n  padding: 7px 12px !important;\n  border: 0 !important;\n  color: var(--tui-muted);\n  background: transparent !important;\n}\n.tui-route-list .topic-list-item > td.main-link {\n  display: grid;\n  grid-template-columns: 22px minmax(0, 1fr);\n  grid-template-rows: minmax(19px, auto) minmax(17px, auto);\n  column-gap: 8px;\n  align-content: center;\n}\n.tui-row-prompt { grid-column: 1; grid-row: 1 / 3; color: var(--tui-faint); align-self: center; }\n.tui-row-prompt::before { content: attr(data-tui-state); }\n.tui-selected .tui-row-prompt { color: var(--tui-warning); }\n.tui-selected .tui-row-prompt::before { content: "›"; }\n.tui-route-list .link-top-line {\n  grid-column: 2;\n  grid-row: 1;\n  min-width: 0;\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  overflow: hidden;\n}\n.tui-route-list .link-top-line .title,\n.tui-route-list .raw-topic-link { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tui-text); font-size: 14px; font-weight: 500; text-decoration: none !important; }\n.tui-route-list .raw-topic-link:is(:hover, :focus-visible) { color: var(--tui-accent); text-decoration: underline !important; }\n.tui-route-list .link-top-line .topic-statuses { display: none !important; }\n.tui-route-list .link-bottom-line {\n  grid-column: 2;\n  grid-row: 2;\n  min-width: 0;\n  display: flex !important;\n  align-items: center;\n  flex-flow: row nowrap;\n  gap: 6px;\n  overflow: hidden;\n  color: var(--tui-muted);\n  font-size: 10px;\n  line-height: 1.45;\n}\n.tui-row-meta { grid-column: 2; grid-row: 2; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tui-muted); font-size: 11px; }\n.tui-row-meta:empty { display: none; }\n.tui-route-list .tui-has-native-meta > .main-link > .tui-row-meta { display: none; }\n.tui-route-list .badge-category__wrapper,\n.tui-route-list .badge-category,\n.tui-route-list .discourse-tags,\n.tui-route-list .discourse-tags > li { flex: 0 0 auto; min-width: 0; }\n.tui-route-list .badge-category__wrapper { display: inline-flex !important; text-decoration: none; }\n.tui-route-list .badge-category,\n.tui-route-list .discourse-tag {\n  display: inline-flex !important;\n  align-items: center;\n  flex: 0 0 auto;\n  min-height: 17px;\n  margin: 0 !important;\n  padding: 0 4px !important;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  font-size: 10px;\n  line-height: 15px;\n  text-decoration: none !important;\n  white-space: nowrap;\n}\n.tui-route-list .discourse-tags {\n  display: inline-flex !important;\n  align-items: center;\n  flex-flow: row nowrap !important;\n  gap: 5px;\n  max-width: 100%;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow: hidden;\n  list-style: none !important;\n}\n.tui-route-list .discourse-tags > li {\n  display: inline-flex !important;\n  margin: 0 !important;\n  padding: 0 !important;\n  list-style: none !important;\n}\n.tui-route-list :is(.badge-category, .discourse-tags) :is(.d-icon, .tag-icon) { display: none !important; }\n.tui-route-list .topic-list-item .posters { gap: 5px; overflow: hidden; }\n.tui-route-list .topic-list-item .posters a {\n  display: inline-flex !important;\n  min-width: 0;\n  color: var(--tui-muted) !important;\n  text-decoration: none;\n  overflow: hidden;\n}\n.tui-route-list .topic-list-item .posters a:not(:first-child) { display: none !important; }\n.tui-route-list .topic-list-item .posters a > * { display: none !important; }\n.tui-route-list .topic-list-item .posters a::after {\n  content: attr(data-tui-author);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.tui-route-list .topic-list-item .posters a:hover,\n.tui-route-list .topic-list-item .posters a:focus-visible { color: var(--tui-accent) !important; text-decoration: underline; }\n.tui-mobile-tags-toggle { display: none; }\n.tui-route-list .topic-list-item :is(.posts, .views, .activity) { justify-content: flex-end; font-variant-numeric: tabular-nums; text-align: right; }\n.tui-route-list .topic-list-item :is(.posts, .views, .activity) :is(a, span) { color: var(--tui-muted) !important; }\n.tui-system-notice { display: block; margin: 0 0 12px !important; padding: 10px 12px !important; border: 1px solid var(--tui-border) !important; border-radius: 0 !important; color: var(--tui-muted) !important; background: transparent !important; }\n.tui-system-notice::before { content: "[notice] "; color: var(--tui-warning); }\n.tui-route-list .tui-welcome-banner {\n  display: flex !important;\n  align-items: center;\n  gap: 8px;\n  width: 100% !important;\n  min-height: 42px;\n  margin: 0 0 12px !important;\n  padding: 8px 12px !important;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n}\n.tui-route-list .tui-welcome-banner::before {\n  content: "[notice]";\n  flex: 0 0 auto;\n  color: var(--tui-warning);\n}\n.tui-route-list .tui-welcome-banner :is(.welcome-banner__wrap, .welcome-banner__inner) {\n  width: auto !important;\n  max-width: none !important;\n  margin: 0 !important;\n  padding: 0 !important;\n}\n.tui-route-list .tui-welcome-banner :is(h1, h2, .welcome-banner__title) {\n  margin: 0 !important;\n  color: var(--tui-text) !important;\n  font: inherit !important;\n  font-weight: 500 !important;\n  line-height: inherit !important;\n}\n.tui-route-list .tui-welcome-banner :is(\n  p, .welcome-banner__description, .welcome-banner__search-menu,\n  .search-menu, .search-menu-container, form\n) { display: none !important; }\n.tui-route-list .tui-update-notice {\n  position: static !important;\n  inset: auto !important;\n  display: block !important;\n  width: 100% !important;\n  max-width: none !important;\n  height: auto !important;\n  margin: 0 0 12px !important;\n  padding: 0 !important;\n  transform: none !important;\n}\n.tui-route-list .tui-update-notice-action {\n  position: static !important;\n  inset: auto !important;\n  display: flex !important;\n  align-items: center;\n  justify-content: center;\n  width: 100% !important;\n  max-width: none !important;\n  min-height: 38px;\n  margin: 0 !important;\n  padding: 8px 12px !important;\n  transform: none !important;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-accent) !important;\n  background: color-mix(in srgb, var(--tui-accent) 7%, transparent) !important;\n  text-decoration: none !important;\n  cursor: pointer;\n}\n.tui-route-list .tui-update-notice-action::before { content: "+ "; margin-right: 6px; color: var(--tui-accent); }\n.tui-route-list .tui-update-notice-action:hover,\n.tui-route-list .tui-update-notice-action:focus-visible { border-color: var(--tui-accent) !important; background: var(--tui-hover) !important; }\n.tui-route-list :is(.topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container) {\n  display: none !important;\n}\n.tui-list-state > td { height: var(--tui-row-height); padding: 8px 12px; border-bottom: 1px solid var(--tui-border); }\n.tui-list-skeleton > td { display: grid; grid-template-columns: 58px minmax(180px, 1fr) minmax(120px, 32%); align-items: center; gap: 12px; }\n.tui-list-skeleton span { display: block; height: 8px; background: var(--tui-surface-raised); }\n.tui-list-skeleton .tui-skeleton-id { width: 34px; }\n.tui-list-skeleton .tui-skeleton-title { width: min(440px, 74%); }\n.tui-list-skeleton .tui-skeleton-meta { width: min(220px, 88%); justify-self: end; }\n.tui-list-empty > td { color: var(--tui-muted); text-align: center; }\n.tui-list-empty a { color: var(--tui-accent) !important; }\n\n.linuxdo-tui-shell[data-tui-content-mode="tui"].tui-route-topic #main-outlet {\n  margin-right: var(--tui-context-width) !important;\n  max-width: none !important;\n}\n.tui-route-topic .container.posts {\n  display: block !important;\n  width: 100% !important;\n  max-width: none !important;\n  margin: 0 !important;\n}\n.tui-route-topic .container.posts > .row {\n  display: block !important;\n  width: 100% !important;\n  max-width: none !important;\n  margin: 0 !important;\n}\n.tui-route-topic #topic-title { margin: 0 0 12px; padding: 0 0 14px; border-bottom: 1px solid var(--tui-border); }\n.tui-route-topic #topic-title h1,\n.tui-route-topic #topic-title .fancy-title { color: var(--tui-text) !important; font-size: 20px !important; line-height: 1.45; letter-spacing: -0.02em; }\n.tui-route-topic .post-stream { max-width: 980px; margin: 0 auto; }\n.tui-route-topic :is(#topic-footer-buttons, #topic-footer-main-buttons, .topic-footer-main-buttons) {\n  display: flex !important;\n  justify-content: flex-end;\n  width: min(980px, 100%) !important;\n  max-width: 980px !important;\n  margin: 16px auto 0 !important;\n  padding: 0 !important;\n}\n.tui-route-topic :is(#topic-footer-buttons, #topic-footer-main-buttons, .topic-footer-main-buttons) :is(button, .btn) {\n  min-height: 38px;\n  color: var(--tui-warning) !important;\n  background: transparent !important;\n  border: 1px solid var(--tui-warning) !important;\n  border-radius: 0 !important;\n}\n.tui-route-topic :is(#topic-footer-buttons, #topic-footer-main-buttons, .topic-footer-main-buttons) :is(button, .btn):is(:hover, :focus-visible) {\n  color: var(--tui-accent-text) !important;\n  background: var(--tui-warning) !important;\n}\n.tui-route-topic :is(.topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container) {\n  display: none !important;\n}\n.tui-route-topic .topic-post {\n  position: relative;\n  width: 100% !important;\n  min-width: 0;\n  border-bottom: 1px solid var(--tui-border);\n  background: transparent;\n}\n.tui-route-topic .topic-post > article {\n  position: relative;\n  display: block !important;\n  width: 100% !important;\n  min-width: 0;\n  margin: 0 !important;\n  padding: 0 0 0 42px !important;\n}\n.tui-route-topic .topic-post > article > :not(.tui-conversation-rail),\n.tui-route-topic .topic-post > article > .post__row,\n.tui-route-topic .topic-post > article > .row {\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  margin-inline: 0 !important;\n}\n.tui-route-topic .topic-post > article > .post__row,\n.tui-route-topic .topic-post > article > .row { display: block !important; }\n.tui-route-topic .topic-post.tui-selected {\n  background: var(--tui-selection);\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tui-warning) 64%, transparent);\n}\n.tui-conversation-rail {\n  position: absolute;\n  inset: 0 auto 0 0;\n  display: flex;\n  justify-content: center;\n  width: 42px;\n  padding-top: 21px;\n  color: var(--tui-faint);\n  font-weight: 700;\n}\n.tui-conversation-rail::after {\n  content: "";\n  position: absolute;\n  top: 42px;\n  bottom: 0;\n  left: 50%;\n  border-left: 1px solid var(--tui-border);\n}\n.tui-route-topic .topic-post.tui-selected .tui-conversation-rail { color: var(--tui-warning); }\n.tui-route-topic .topic-post .topic-avatar { display: none !important; }\n.tui-route-topic .topic-post .topic-body {\n  display: block !important;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  margin: 0 !important;\n  padding: 16px 18px 18px !important;\n  border: 0 !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post :is(.post__regular, .regular) {\n  display: block !important;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n}\n.tui-route-topic .topic-post .topic-meta-data,\n.tui-post-line {\n  position: relative;\n  display: flex;\n  align-items: baseline;\n  gap: 12px;\n  margin: 0 0 10px;\n  color: var(--tui-muted);\n  font-size: 12px;\n}\n.tui-route-topic .topic-post .topic-meta-data {\n  min-height: 18px;\n  margin-bottom: 8px;\n  padding-left: 42px !important;\n}\n.tui-post-number,\n.tui-route-topic .topic-post .topic-meta-data .linuxfloor {\n  position: absolute;\n  top: 0;\n  left: 0;\n  width: 36px;\n  color: var(--tui-warning);\n  font-variant-numeric: tabular-nums;\n}\n.tui-post-author { color: var(--tui-text); font-weight: 700; }\n.tui-post-reply { color: var(--tui-muted); }\n.tui-post-time { margin-left: auto; color: var(--tui-muted); }\n.tui-route-topic .topic-post .cooked {\n  max-width: 80ch;\n  color: var(--tui-text) !important;\n  font-family: var(--tui-mono);\n  font-size: 14px;\n  line-height: 1.72;\n}\n.tui-route-topic .topic-post .cooked :is(h1, h2, h3, h4) { color: var(--tui-text); font-family: var(--tui-mono); }\n.tui-route-topic .topic-post .cooked :is(blockquote, aside.quote) { margin-left: 0; padding: 10px 14px; border-left: 2px solid var(--tui-accent); background: var(--tui-surface); color: var(--tui-muted); }\n.tui-route-topic .topic-post .cooked pre { border: 1px solid var(--tui-border); border-radius: 0; background: var(--tui-surface) !important; }\n.tui-route-topic .topic-post .cooked code { color: var(--tui-warning); background: var(--tui-surface); }\n.tui-route-topic .topic-post .cooked img { max-width: 100%; border: 1px solid var(--tui-border); }\n.tui-route-topic .topic-post .cooked table { width: 100%; border-collapse: collapse; }\n.tui-route-topic .topic-post .cooked :is(th, td) { padding: 7px 9px; border: 1px solid var(--tui-border); text-align: left; }\n.tui-route-topic .topic-post .cooked th { color: var(--tui-warning); background: var(--tui-surface); }\n.tui-route-topic .topic-post .cooked :is(iframe, video) { max-width: 100%; border: 1px solid var(--tui-border); background: var(--tui-surface); }\n.tui-route-topic .topic-post .cooked .poll { margin-block: 12px; padding: 10px 12px; border: 1px solid var(--tui-border); background: var(--tui-surface); }\n.tui-route-topic .topic-post .cooked :is(button, .btn) {\n  color: var(--tui-text) !important;\n  background: var(--tui-surface-raised) !important;\n  border: 1px solid var(--tui-border-strong) !important;\n}\n.tui-route-topic .topic-post .cooked :is(button, .btn):is(:hover, :focus-visible) {\n  color: var(--tui-accent) !important;\n  background: var(--tui-hover) !important;\n}\n.tui-route-topic .tui-post-notice,\n.tui-route-topic .post-notice.new-user {\n  display: flex !important;\n  align-items: flex-start;\n  gap: 8px;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  min-height: 34px;\n  margin: 0 !important;\n  padding: 8px 12px !important;\n  border: 0 !important;\n  border-bottom: 1px dashed var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-muted) !important;\n  background: color-mix(in srgb, var(--tui-warning) 5%, transparent) !important;\n  font-size: 11px;\n  line-height: 1.55;\n  overflow-wrap: anywhere;\n}\n.tui-route-topic .tui-post-notice::before,\n.tui-route-topic .post-notice.new-user::before {\n  content: "[notice]";\n  flex: 0 0 auto;\n  color: var(--tui-warning);\n}\n.tui-route-topic .topic-post > .tui-post-notice,\n.tui-route-topic .topic-post > .post-notice.new-user {\n  width: calc(100% - 42px) !important;\n  margin-left: 42px !important;\n}\n.tui-route-topic .topic-post .tui-post-actions,\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label="帖子操作"],\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label="Post actions"] {\n  position: static !important;\n  float: none !important;\n  display: grid !important;\n  grid-template-columns: auto minmax(0, 1fr);\n  align-items: center !important;\n  gap: 7px 10px;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  margin: 10px 0 0 !important;\n  padding: 7px 0 0 !important;\n  border-top: 1px solid color-mix(in srgb, var(--tui-border) 72%, transparent) !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post .tui-post-actions::before,\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label="帖子操作"]::before,\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label="Post actions"]::before {\n  content: "[actions]";\n  grid-column: 1;\n  grid-row: 1;\n  color: var(--tui-faint);\n  font-size: 10px;\n  letter-spacing: 0.04em;\n}\n.tui-route-topic .topic-post .tui-post-actions-bar,\n.tui-route-topic .topic-post :is(\n  .post-controls,\n  nav[aria-label="帖子操作"], nav[aria-label="Post actions"], nav[aria-label="Post controls"],\n  [role="toolbar"][aria-label="帖子操作"], [role="toolbar"][aria-label="Post actions"]\n) {\n  position: static !important;\n  float: none !important;\n  display: flex !important;\n  grid-column: 2;\n  grid-row: 1;\n  align-items: center !important;\n  justify-content: flex-end !important;\n  flex: 1 1 auto;\n  flex-wrap: nowrap;\n  gap: 3px;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow-x: auto !important;\n  overflow-y: hidden !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post .tui-post-actions-bar .actions,\n.tui-route-topic .topic-post .post-controls .actions {\n  display: flex !important;\n  align-items: center;\n  justify-content: flex-end;\n  flex: 1 1 auto;\n  flex-wrap: nowrap;\n  gap: 3px;\n  width: 100% !important;\n  margin: 0 !important;\n  overflow-x: auto;\n  overflow-y: hidden;\n}\n.tui-route-topic .topic-post .post-controls > :is(.reactions-actions-summary, .actions, button) {\n  align-self: center !important;\n  margin-block: 0 !important;\n}\n.tui-route-topic .topic-post .post-controls .reactions-actions-summary,\n.tui-route-topic .topic-post .post-controls .discourse-reactions-actions {\n  display: flex !important;\n  align-items: center !important;\n  flex: 0 0 auto !important;\n  width: auto !important;\n  min-height: 32px !important;\n  height: 32px !important;\n  margin: 0 !important;\n}\n.tui-route-topic .topic-post .tui-post-actions :is(button, .btn),\n.tui-route-topic .topic-post .post-controls :is(button, .btn),\n.tui-route-topic .topic-post .actions :is(button, .btn) {\n  display: inline-flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  box-sizing: border-box !important;\n  flex: 0 0 auto !important;\n  width: auto !important;\n  max-width: none !important;\n  min-width: 32px;\n  min-height: 32px;\n  height: 32px !important;\n  margin: 0 !important;\n  padding: 4px 7px !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  border: 1px solid transparent !important;\n  border-radius: 0 !important;\n  box-shadow: none !important;\n  line-height: 1.2 !important;\n  white-space: nowrap !important;\n}\n.tui-route-topic .topic-post .tui-post-actions :is(button, .btn):is(:hover, :focus-visible),\n.tui-route-topic .topic-post .post-controls :is(button, .btn):is(:hover, :focus-visible),\n.tui-route-topic .topic-post .actions :is(button, .btn):is(:hover, :focus-visible) {\n  color: var(--tui-warning) !important;\n  background: var(--tui-hover) !important;\n  border-color: var(--tui-border) !important;\n}\n.tui-route-topic .topic-post .tui-post-actions :is(.d-icon, svg),\n.tui-route-topic .topic-post .post-controls :is(.d-icon, svg) { width: 14px; height: 14px; }\n.tui-route-topic .topic-post .tui-post-actions > :is(.small-user-list, .who-read),\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label] > :is(.small-user-list, .who-read) {\n  position: static !important;\n  float: none !important;\n  grid-column: 1 / -1;\n  display: flex !important;\n  align-items: center;\n  gap: 6px;\n  width: 100% !important;\n  min-width: 0 !important;\n  min-height: 0 !important;\n  max-height: 38px;\n  margin: 0 !important;\n  padding: 4px 0 !important;\n  overflow-x: auto !important;\n  overflow-y: hidden !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  border: 0 !important;\n  white-space: nowrap;\n}\n.tui-route-topic .topic-post .tui-post-actions > .discourse-boosts__post-menu,\n.tui-route-topic .topic-post :is(.post-menu-area, .post__menu-area)[aria-label] > .discourse-boosts__post-menu {\n  position: static !important;\n  float: none !important;\n  grid-column: 1 / -1;\n  display: block !important;\n  width: 100% !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  max-height: 82px;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow-x: auto !important;\n  overflow-y: hidden !important;\n  border: 1px solid var(--tui-border) !important;\n  background: var(--tui-surface) !important;\n  scrollbar-gutter: stable;\n}\n.tui-route-topic .topic-post .discourse-boosts__post-menu :is(.discourse-boosts, .discourse-boosts__list) {\n  display: flex !important;\n  align-items: center;\n  flex-flow: row nowrap !important;\n  gap: 4px;\n  width: max-content !important;\n  min-width: 100% !important;\n  max-width: none !important;\n  min-height: 36px;\n  margin: 0 !important;\n  padding: 5px !important;\n  overflow: visible !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post .discourse-boosts__list > :not(.discourse-boosts__bubble, .discourse-boosts__cooked) {\n  flex: 0 0 auto !important;\n  width: auto !important;\n  max-width: 180px;\n  min-height: 28px;\n  margin: 0 !important;\n  padding: 3px 6px !important;\n  overflow: hidden;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  box-shadow: none !important;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.tui-route-topic .topic-post .discourse-boosts__list > .discourse-boosts__bubble {\n  position: static !important;\n  display: inline-flex !important;\n  align-items: center;\n  flex: 0 0 auto !important;\n  gap: 4px;\n  width: auto !important;\n  min-width: 0 !important;\n  max-width: 180px;\n  min-height: 28px !important;\n  margin: 0 !important;\n  padding: 3px 6px !important;\n  overflow: hidden !important;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  box-shadow: none !important;\n}\n.tui-route-topic .topic-post .discourse-boosts__bubble > a[data-user-card] {\n  display: inline-flex !important;\n  flex: 0 0 auto;\n  margin: 0 !important;\n  padding: 0 !important;\n  border: 0 !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post .discourse-boosts__bubble > .discourse-boosts__cooked {\n  display: block !important;\n  min-width: 0;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow: hidden;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.tui-route-topic .topic-post .discourse-boosts__cooked > :is(p, span) {\n  margin: 0 !important;\n  color: inherit !important;\n  line-height: 20px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.tui-route-topic .topic-post .discourse-boosts__list :is(img, .avatar) {\n  width: 18px !important;\n  height: 18px !important;\n  margin-right: 4px;\n  border: 0 !important;\n  border-radius: 0 !important;\n  vertical-align: middle;\n}\n.tui-route-topic .topic-post .small-user-list > .small-user-list-content {\n  display: flex !important;\n  align-items: center;\n  gap: 4px;\n  width: max-content !important;\n  min-width: 0 !important;\n  min-height: 0 !important;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow: visible !important;\n  color: var(--tui-muted) !important;\n  background: transparent !important;\n}\n.tui-route-topic .topic-post .small-user-list .small-user-list-content > a[data-user-card] {\n  display: inline-flex !important;\n  flex: 0 0 auto;\n  align-items: center;\n  margin: 0 !important;\n  padding: 0 !important;\n}\n.tui-route-topic .topic-post .small-user-list .small-user-list-content img.avatar {\n  width: 18px !important;\n  height: 18px !important;\n  margin: 0 !important;\n  border: 1px solid var(--tui-border) !important;\n  border-radius: 0 !important;\n  object-fit: cover;\n}\n\n.tui-route-topic #main-outlet .topic-list {\n  width: min(980px, 100%) !important;\n  max-width: 980px !important;\n  margin: 24px auto 0 !important;\n  border-collapse: collapse;\n  color: var(--tui-text);\n  background: transparent !important;\n}\n.tui-route-topic .more-topics__container :is(h3, .more-topics__title, .suggested-topics-title) {\n  width: min(980px, 100%);\n  max-width: 980px;\n  margin: 24px auto 0;\n  padding: 8px 10px;\n  border-block: 1px solid var(--tui-border);\n  color: var(--tui-muted);\n  font-size: 10px;\n  letter-spacing: 0.12em;\n  text-align: left;\n}\n.tui-route-topic .more-topics__container .topic-list { margin-top: 0 !important; }\n.tui-route-topic #main-outlet .topic-list .topic-list-header tr,\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item {\n  display: grid !important;\n  grid-template-columns: minmax(260px, 1fr) 96px 64px 64px 88px;\n  align-items: stretch;\n  width: 100% !important;\n  border-bottom: 1px solid var(--tui-border);\n  background: transparent !important;\n}\n.tui-route-topic #main-outlet .topic-list .topic-list-header th,\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td {\n  display: flex !important;\n  align-items: center;\n  width: auto !important;\n  min-width: 0 !important;\n  max-width: none !important;\n  min-height: 42px;\n  margin: 0 !important;\n  padding: 7px 10px !important;\n  border: 0 !important;\n  background: transparent !important;\n}\n.tui-route-topic #main-outlet .topic-list .topic-list-header th {\n  color: var(--tui-faint);\n  font-size: 10px;\n  font-weight: 500;\n  letter-spacing: 0.08em;\n}\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item:hover { background: var(--tui-hover) !important; }\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.main-link {\n  display: grid !important;\n  grid-template-rows: auto auto;\n  align-content: center;\n  gap: 3px;\n  min-width: 0;\n}\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item :is(.link-top-line, .link-bottom-line) {\n  display: flex !important;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item :is(.title, .raw-topic-link) {\n  min-width: 0;\n  overflow: hidden;\n  color: var(--tui-text) !important;\n  text-overflow: ellipsis;\n  text-decoration: none !important;\n  white-space: nowrap;\n}\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item .link-bottom-line { color: var(--tui-muted); font-size: 10px; }\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item :is(.posters, .posts, .views, .activity) {\n  justify-content: flex-end;\n  color: var(--tui-muted);\n  font-size: 11px;\n  font-variant-numeric: tabular-nums;\n}\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item .posters a:not(:first-child),\n.tui-route-topic #main-outlet .topic-list-body > .topic-list-item :is(.tag-icon, .d-icon) { display: none !important; }\n\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked img { opacity: 0.08; max-height: 64px; object-fit: cover; transition: opacity 120ms ease, max-height 120ms ease; }\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked :is(a:hover, a:focus-within) img,\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked img:hover,\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked img:focus { opacity: 1; max-height: none; }\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked a:has(img)::before,\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked .tui-media-link {\n  display: block;\n  margin-block: 5px;\n  color: var(--tui-accent);\n  font-size: 11px;\n  overflow-wrap: anywhere;\n}\n:root[data-tui-media-mode="focus"] .tui-route-topic .topic-post .cooked a:has(img)::before { content: "[media] " attr(href); }\n:root[data-tui-media-mode="links"] .tui-route-topic .topic-post .cooked img { display: none !important; }\n.tui-media-link { display: none; }\n:root[data-tui-media-mode="links"] .tui-route-topic .topic-post .cooked a:has(img)::after { content: "[media] " attr(href); display: inline; color: var(--tui-accent); overflow-wrap: anywhere; }\n:root[data-tui-media-mode="links"] .tui-route-topic .topic-post .cooked .tui-media-link { display: inline; color: var(--tui-accent); overflow-wrap: anywhere; }\n\n.tui-composer {\n  position: fixed !important;\n  inset: auto 0 var(--tui-status-height) var(--tui-nav-width) !important;\n  width: auto !important;\n  max-width: none !important;\n  min-width: 0 !important;\n  height: clamp(300px, var(--composer-height, 42vh), calc(100vh - var(--tui-top-height) - var(--tui-status-height) - 16px)) !important;\n  max-height: calc(100vh - var(--tui-top-height) - var(--tui-status-height) - 16px) !important;\n  margin: 0 !important;\n  padding: 0 !important;\n  overflow: visible !important;\n  transform: none !important;\n  z-index: 1050 !important;\n  border: 0 !important;\n  border-top: 1px solid var(--tui-warning) !important;\n  border-radius: 0 !important;\n  background: var(--tui-canvas) !important;\n  color: var(--tui-text) !important;\n  box-shadow: 0 -18px 50px var(--tui-shadow) !important;\n}\n.linuxdo-tui-shell[data-tui-nav-collapsed="true"] .tui-composer { left: 0 !important; }\n\n.tui-composer > .grippie,\n.tui-composer > .d-resize-separator.grippie {\n  position: absolute !important;\n  z-index: 2;\n  inset: 0 0 auto !important;\n  width: 100% !important;\n  min-width: 0 !important;\n  height: 12px !important;\n  min-height: 12px !important;\n  margin: 0 !important;\n  padding: 0 !important;\n  border: 0 !important;\n  border-bottom: 1px solid var(--tui-border) !important;\n  background: var(--tui-surface) !important;\n  cursor: ns-resize;\n}\n\n.tui-composer :is(.reply-area, .composer-editor, .d-editor, .d-editor-container, .composer-fields, .composer-footer) {\n  width: 100% !important;\n  max-width: none !important;\n  min-width: 0 !important;\n}\n.tui-composer .reply-area {\n  display: flex !important;\n  flex-direction: column !important;\n  height: 100% !important;\n  min-height: 0 !important;\n  margin: 0 !important;\n  padding: 18px 14px 10px !important;\n  overflow: visible !important;\n  background: var(--tui-canvas) !important;\n}\n.tui-composer :is(.composer-editor, .d-editor) {\n  display: flex !important;\n  flex: 1 1 auto !important;\n  min-height: 0 !important;\n  flex-direction: column !important;\n}\n.tui-composer .d-editor {\n  background: var(--tui-canvas) !important;\n}\n.tui-composer :is(.composer-fields, .composer-footer, .submit-panel, .reply-to, .composer-popup-container) {\n  background: var(--tui-canvas) !important;\n}\n.tui-composer .d-editor-container {\n  flex: 1 1 auto !important;\n  min-height: 0 !important;\n  overflow: hidden;\n}\n.tui-composer :is(.reply-to, .composer-fields, .composer-footer, .submit-panel) { flex: 0 0 auto !important; }\n.tui-composer .d-editor-textarea-column,\n.tui-composer .d-editor-preview-wrapper { min-width: 0 !important; }\n.tui-composer .d-editor-textarea-wrapper,\n.tui-composer .d-editor-preview { min-height: 120px; }\n.tui-composer :is(.d-editor-textarea-wrapper, .d-editor-preview-wrapper, .d-editor-preview) {\n  border-color: var(--tui-border) !important;\n  border-radius: 0 !important;\n  background: var(--tui-canvas) !important;\n  color: var(--tui-text) !important;\n}\n.tui-composer .d-editor-input {\n  width: 100% !important;\n  min-height: 118px !important;\n  color: var(--tui-text) !important;\n  background: transparent !important;\n  caret-color: var(--tui-warning);\n  line-height: 1.65;\n}\n.tui-composer .d-editor-button-bar {\n  min-height: 36px;\n  border-color: var(--tui-border) !important;\n  background: var(--tui-surface) !important;\n}\n.tui-composer .submit-panel {\n  display: flex !important;\n  align-items: center;\n  justify-content: flex-end;\n  min-height: 42px;\n  margin: 0 !important;\n  padding: 4px 0 0 !important;\n  border-color: var(--tui-border) !important;\n}\n.tui-composer .save-or-cancel { display: flex !important; align-items: center; gap: 8px; }\n.tui-composer button { min-height: 36px; border-radius: 0 !important; }\n.tui-composer button:not(.btn-primary),\n.tui-composer .btn:not(.btn-primary) {\n  color: var(--tui-text) !important;\n  background: var(--tui-surface) !important;\n  border: 1px solid var(--tui-border) !important;\n}\n.tui-composer .d-editor-button-bar :is(button, .btn):not(.btn-primary) { border-color: transparent !important; }\n.tui-composer :is(button, .btn):not(.btn-primary):is(:hover, :focus-visible) {\n  color: var(--tui-accent) !important;\n  background: var(--tui-hover) !important;\n  border-color: var(--tui-border-strong) !important;\n}\n.tui-composer .btn-primary {\n  min-width: 80px;\n  color: var(--tui-warning) !important;\n  background: transparent !important;\n  border: 1px solid var(--tui-warning) !important;\n}\n.tui-composer .btn-primary:hover { color: var(--tui-accent-text) !important; background: var(--tui-warning) !important; }\n.tui-composer :is(.fk-d-menu, .select-kit-body, .autocomplete, .composer-popup) { z-index: 1080 !important; }\n.tui-composer-open body { padding-bottom: max(42vh, var(--tui-status-height)) !important; }\n.tui-composer-open .tui-status { border-top-color: var(--tui-warning); }\n\n@media (max-width: 1179px) {\n  .linuxdo-tui-shell[data-tui-content-mode="tui"] #main-outlet,\n  .linuxdo-tui-shell[data-tui-content-mode="tui"].tui-route-topic #main-outlet {\n    margin-left: 0 !important;\n    margin-right: 0 !important;\n    padding-inline: 22px !important;\n  }\n  .tui-nav { transform: translateX(-100%); box-shadow: 18px 0 50px var(--tui-shadow); }\n  .tui-nav.is-mobile-open { transform: translateX(0); }\n  .tui-context { display: none !important; }\n  .tui-context.is-overlay-open {\n    display: block !important;\n    z-index: 1450;\n    inset: auto 16px calc(var(--tui-status-height) + 12px) auto;\n    width: min(380px, calc(100vw - 32px));\n    max-height: min(620px, calc(100vh - var(--tui-top-height) - var(--tui-status-height) - 32px));\n    border: 1px solid var(--tui-border-strong);\n    box-shadow: 0 24px 72px var(--tui-shadow);\n  }\n  .tui-context-close { display: inline-flex; }\n  .tui-status-context { display: inline-flex; }\n  .tui-composer { inset-inline: 0 !important; }\n  .tui-top-tabs { display: none; }\n  .tui-nav-toggle { display: inline-flex; }\n  .tui-topbar { gap: 12px; }\n}\n\n@media (max-width: 759px) {\n  :root { --tui-top-height: 48px; --tui-status-height: 44px; }\n  .linuxdo-tui-shell[data-tui-content-mode="tui"] #main-outlet,\n  .linuxdo-tui-shell[data-tui-content-mode="tui"].tui-route-topic #main-outlet { padding: 12px 10px 44px !important; }\n  .tui-topbar { padding: 0 10px; }\n  .tui-brand { font-size: 15px; }\n  .tui-top-path { overflow: hidden; text-overflow: ellipsis; }\n  .tui-command-button { display: none; }\n  .tui-native-actions { margin-left: auto; }\n  .tui-native-actions button,\n  .tui-native-actions .btn:not(#create-topic) { min-width: 44px; min-height: 44px; padding: 0 6px; }\n  .tui-nav { width: min(86vw, 300px); }\n  .tui-status { gap: 8px; padding: 0 6px; }\n  .tui-mode-chip { min-width: 66px; min-height: 44px; height: 44px; padding: 0 6px; }\n  .tui-status-theme { min-height: 44px; }\n  .tui-status-path { max-width: 34vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n  .tui-status-message { display: none; }\n  .tui-command-hints { display: none; }\n  .tui-command-row { min-height: 52px; padding: 6px 8px; }\n  .tui-command-input { min-width: 0; font-size: 16px; }\n  .tui-completion { grid-template-columns: 112px 1fr; padding-inline: 14px; }\n  .tui-route-list .topic-list-header { display: none; }\n  .tui-route-list .topic-list,\n  .tui-route-list .topic-list-body { display: block; width: 100%; }\n  .tui-route-list .tui-list-state,\n  .tui-route-list .tui-list-state > td { display: block; width: 100%; }\n  .tui-route-list .tui-list-skeleton > td { display: grid; grid-template-columns: 42px minmax(0, 1fr); }\n  .tui-route-list .tui-list-skeleton .tui-skeleton-meta { display: none; }\n  .tui-route-list .topic-list-item {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr) auto auto;\n    grid-template-rows: auto 28px;\n    min-height: var(--tui-row-height);\n  }\n  .tui-route-list .topic-list-item > td { min-height: auto; padding: 6px 8px !important; }\n  .tui-route-list .topic-list-item > td.main-link {\n    grid-column: 1 / -1;\n    grid-row: 1;\n    min-height: 66px;\n    grid-template-columns: 18px minmax(0, 1fr);\n  }\n  .tui-route-list .topic-list-item > td.views { display: none !important; }\n  .tui-route-list .topic-list-item > td.posters {\n    display: flex !important;\n    position: static;\n    grid-column: 1;\n    grid-row: 2;\n    width: auto !important;\n    min-height: 28px;\n    padding: 0 4px 0 34px !important;\n    font-size: 10px;\n  }\n  .tui-route-list .topic-list-item > td.posters a { min-height: 28px; align-items: center; }\n  .tui-route-list .topic-list-item > td.posts,\n  .tui-route-list .topic-list-item > td.activity {\n    position: static;\n    grid-row: 2;\n    min-height: 28px;\n    padding: 0 8px !important;\n    font-size: 10px;\n  }\n  .tui-route-list .topic-list-item > td.posts { grid-column: 2; }\n  .tui-route-list .topic-list-item > td.activity { grid-column: 3; }\n  .tui-route-list .link-top-line {\n    grid-row: 1;\n    flex-wrap: nowrap;\n    gap: 5px;\n    overflow: hidden;\n  }\n  .tui-route-list .link-top-line .title,\n  .tui-route-list .link-top-line .raw-topic-link { flex: 1 1 auto; }\n  .tui-route-list .link-bottom-line {\n    grid-row: 2;\n    gap: 4px;\n    overflow: hidden;\n  }\n  .tui-route-list .badge-category,\n  .tui-route-list .discourse-tag { display: inline-flex !important; align-items: center; min-height: 24px; max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n  .tui-route-list .discourse-tag.tui-mobile-overflow-tag,\n  .tui-route-list .discourse-tags > .tui-mobile-overflow-item { display: none !important; }\n  .tui-route-list .tui-mobile-tags-toggle {\n    display: inline-flex;\n    align-items: center;\n    flex: 0 0 auto;\n    min-height: 24px;\n    padding: 0 4px;\n    border: 1px solid var(--tui-border);\n    border-radius: 0;\n    color: var(--tui-muted);\n    background: transparent;\n    font: inherit;\n    font-size: 10px;\n  }\n  .tui-route-list .tui-mobile-tags-open .discourse-tag.tui-mobile-overflow-tag,\n  .tui-route-list .tui-mobile-tags-open .discourse-tags > .tui-mobile-overflow-item { display: inline-flex !important; }\n  .tui-route-list .tui-mobile-tags-open,\n  .tui-route-list .tui-mobile-tags-open > td.main-link { min-height: 96px; }\n  .tui-route-list .tui-mobile-tags-open .link-bottom-line { flex-wrap: wrap; overflow: visible; }\n  .tui-row-meta { display: none; }\n  .tui-route-topic .topic-post > article { padding-left: 26px !important; }\n  .tui-conversation-rail { left: 0; width: 26px; }\n  .tui-route-topic .topic-post > .tui-post-notice,\n  .tui-route-topic .topic-post > .post-notice.new-user {\n    width: calc(100% - 26px) !important;\n    margin-left: 26px !important;\n  }\n  .tui-route-topic .topic-post .topic-body { padding: 13px 8px 16px !important; }\n  .tui-route-topic .topic-post .cooked { font-size: 15px; line-height: 1.72; }\n  .tui-route-topic .topic-post .post-controls button,\n  .tui-route-topic .topic-post .actions button {\n    min-height: 44px;\n    height: 44px !important;\n  }\n  .tui-route-topic .topic-post .post-controls .reactions-actions-summary,\n  .tui-route-topic .topic-post .post-controls .discourse-reactions-actions {\n    min-height: 44px !important;\n    height: 44px !important;\n  }\n  .tui-route-topic .topic-post .topic-meta-data,\n  .tui-post-line { gap: 7px; flex-wrap: wrap; }\n  .tui-route-topic .topic-post .topic-meta-data { padding-left: 36px !important; }\n  .tui-post-number,\n  .tui-route-topic .topic-post .topic-meta-data .linuxfloor { width: 32px; }\n  .tui-post-time { margin-left: 0; }\n  .tui-conversation-rail { padding-top: 18px; font-size: 11px; }\n  .tui-route-topic .topic-post :is(.tui-post-actions, .post-menu-area, .post__menu-area) { align-items: flex-start !important; }\n  .tui-route-topic .topic-post :is(.tui-post-actions, .post-menu-area, .post__menu-area)::before { padding-top: 8px; }\n  .tui-route-topic #main-outlet .topic-list .topic-list-header { display: none; }\n  .tui-route-topic #main-outlet .topic-list,\n  .tui-route-topic #main-outlet .topic-list-body { display: block !important; width: 100% !important; }\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item {\n    display: grid !important;\n    grid-template-columns: minmax(0, 1fr) auto;\n  }\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.main-link { grid-column: 1 / -1; min-height: 48px; }\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.posters,\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.views { display: none !important; }\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.posts,\n  .tui-route-topic #main-outlet .topic-list-body > .topic-list-item > td.activity { min-height: 28px; padding-block: 2px !important; }\n  .tui-overlay-backdrop { padding: 10px; }\n  .tui-palette-item { grid-template-columns: 1fr; gap: 3px; }\n  .tui-help-grid { grid-template-columns: 130px 1fr; font-size: 11px; }\n  .tui-context-backdrop:not([hidden]) {\n    display: block;\n    background: color-mix(in srgb, var(--tui-canvas) 56%, transparent);\n  }\n  .tui-context.is-overlay-open {\n    inset: auto 0 var(--tui-status-height) 0;\n    width: 100%;\n    max-height: min(66vh, 540px);\n    border-inline: 0;\n    border-bottom: 0;\n  }\n  .tui-composer {\n    height: min(62vh, 520px) !important;\n    max-height: calc(100vh - var(--tui-top-height) - var(--tui-status-height)) !important;\n  }\n  .tui-composer .reply-area { padding: 16px 8px 8px !important; overflow: hidden !important; }\n  .tui-composer .d-editor-container {\n    display: grid !important;\n    grid-template-columns: minmax(0, 1fr) !important;\n    grid-template-rows: minmax(150px, 1fr) minmax(44px, auto);\n    min-height: 0 !important;\n    overflow: auto;\n  }\n  .tui-composer .d-editor-textarea-column,\n  .tui-composer .d-editor-preview-wrapper { width: 100% !important; min-width: 0 !important; }\n  .tui-composer .d-editor-preview-wrapper { min-height: 44px; max-height: 72px; overflow: auto; }\n  .tui-composer .d-editor-button-bar {\n    min-height: 44px;\n    overflow-x: auto;\n    white-space: nowrap;\n  }\n  .tui-composer .submit-panel { min-height: 48px; padding-top: 4px !important; }\n  .tui-composer .submit-panel :is(button, .btn) { min-height: 44px; }\n  .tui-composer-open body { padding-bottom: min(62vh, 520px) !important; }\n}\n';
    (document.head || document.documentElement).appendChild(style);
  }
  function bootstrap() {
    if (bootstrapped || window.top !== window.self) return;
    if (!document.documentElement) {
      document.addEventListener("readystatechange", bootstrap, { once: true });
      return;
    }
    try {
      bootstrapped = true;
      document.documentElement.classList.add("linuxdo-tui-booting");
      injectStyles();
      const controller = new AppController();
      controller.start();
      window.__linuxdoTui = Object.freeze({
        version: "0.1.0",
        destroy: () => {
          controller.destroy();
          document.getElementById(STYLE_ID)?.remove();
          document.documentElement.classList.remove("linuxdo-tui-booting");
          try {
            delete window.__linuxdoTui;
          } catch {
            window.__linuxdoTui = void 0;
          }
          bootstrapped = false;
        }
      });
    } catch (error) {
      bootstrapped = false;
      document.documentElement.classList.remove("linuxdo-tui-booting");
      console.error("[linuxdo-tui] failed to start; native linux.do remains available", error);
    }
  }
  bootstrap();
})();
//# sourceURL=linuxdo-tui.user.js
