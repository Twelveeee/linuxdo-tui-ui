import { createElement, textContent } from "../core/utils.js";

function rowState(row) {
  if (row.classList.contains("pinned")) return "◆";
  if (row.classList.contains("unseen-topic")) return "●";
  if (row.classList.contains("closed")) return "×";
  return "○";
}

function rowMetadata(row) {
  const authorLink = row.querySelector(".posters a[data-user-card], .posters a");
  const author = authorLink?.getAttribute("data-user-card")
    || authorLink?.querySelector("img")?.getAttribute("alt")
    || textContent(authorLink);
  const category = textContent(row.querySelector(".badge-category__name, .category-name"));
  const tags = [...row.querySelectorAll(".discourse-tag")].map((tag) => textContent(tag)).filter(Boolean);
  return [author, category, ...tags].filter(Boolean).join(" · ");
}

function rowAuthor(row) {
  const authorLink = row.querySelector(".posters a[data-user-card], .posters a");
  return authorLink?.getAttribute("data-user-card")
    || authorLink?.querySelector("img")?.getAttribute("alt")
    || textContent(authorLink);
}

export class TopicListModule {
  constructor({ adapter, documentRef = document, windowRef = window } = {}) {
    this.adapter = adapter;
    this.document = documentRef;
    this.window = windowRef;
    this.mounted = false;
    this.signatures = new Map();
    this.authorLabels = new Map();
    this.newRowTimers = new Map();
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
    if (rows.length) body?.setAttribute("role", "listbox"); else body?.removeAttribute("role");
    this.renderListState(body, rows.length);
    const previousKeys = new Set(this.signatures.keys());
    const liveKeys = new Set();
    for (const row of rows) {
      const key = this.adapter.getRowKey(row);
      if (!key) continue;
      const title = textContent(row.querySelector("a.title, a.raw-topic-link"));
      const signature = [rowState(row), title, rowMetadata(row), row.querySelectorAll(".discourse-tag").length].join("\u001f");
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
    const kind = rowCount ? "" : (loading ? "loading" : "empty");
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
      className: "tui-list-state tui-list-empty", attributes: { role: "status" },
      dataset: { tuiListState: "empty" }
    }, [createElement(this.document, "td", { attributes: { colspan: "5" } }, [
      createElement(this.document, "span", { text: "No sessions match this filter. " }),
      createElement(this.document, "a", { text: "Return to latest", attributes: { href: "/latest" } })
    ])]));
  }

  highlightNewRow(row, key) {
    let reducedMotion = false;
    try { reducedMotion = Boolean(this.window.matchMedia?.("(prefers-reduced-motion: reduce)").matches); }
    catch { reducedMotion = false; }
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
    if (!main.querySelector(":scope > .tui-row-prompt")
      || !main.querySelector(":scope > .tui-row-meta")) return false;
    const tags = [...main.querySelectorAll(".discourse-tag")];
    if (tags.some((tag, index) => tag.classList.contains("tui-mobile-overflow-tag") !== (index > 0))) return false;
    if (tags.length > 1 && !main.querySelector(".tui-mobile-tags-toggle")) return false;
    const posters = row.querySelector(".posters");
    if (posters && !posters.hasAttribute("data-tui-author")) return false;
    return [...posters?.querySelectorAll("a") || []].every((link) =>
      link.hasAttribute("data-tui-author") && Boolean(link.getAttribute("aria-label") || textContent(link))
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
        className: "tui-row-prompt", attributes: { "aria-hidden": "true" }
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
        const author = link.getAttribute("data-user-card")
          || link.querySelector("img")?.getAttribute("alt")
          || textContent(link, "user");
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
      if (label === null) link.removeAttribute("aria-label"); else link.setAttribute("aria-label", label);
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
        "tui-system-notice", "tui-welcome-banner", "tui-update-notice", "tui-update-notice-action"
      );
    }
  }
}
