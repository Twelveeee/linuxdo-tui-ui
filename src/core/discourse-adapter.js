import { isVisible, normalizedPathname, textContent } from "./utils.js";

export const ROUTE_KIND = Object.freeze({ list: "list", topic: "topic", other: "other" });
const LIST_PATH = /^\/(?:$|latest\/?$|hot\/?$|new\/?$|unread\/?$|top(?:\/.*)?$|categories\/?$|c\/|tag\/)/;

function labelMatches(element, labels) {
  const values = [
    element?.getAttribute?.("aria-label"), element?.getAttribute?.("title"), element?.textContent
  ].filter(Boolean).map((value) => value.replace(/\s+/g, " ").trim());
  return values.some((value) => labels.some((label) => label.test(value)));
}

export class DiscourseAdapter {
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
    try { return Boolean(this.window.matchMedia?.("(prefers-color-scheme: dark)").matches); }
    catch { return true; }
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
    return [...this.document.querySelectorAll("a[href]")].find((link) =>
      normalizedPathname(link.getAttribute("href")) === target && isVisible(link, this.window)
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
    return candidates.filter((candidate) => !candidates.some((parent) =>
      parent !== candidate && parent.contains(candidate)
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
    return [...scope.querySelectorAll("button, [role='button']")].find((button) =>
      isVisible(button, this.window) && labelMatches(button, labels)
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
        "button[data-action='reply']",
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
}
