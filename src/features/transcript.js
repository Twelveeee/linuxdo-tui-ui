import { createElement, textContent } from "../core/utils.js";

function postMeta(post) {
  const number = post.getAttribute("data-post-number") || textContent(post.querySelector(".linuxfloor"), "?").replace(/^#/, "");
  const author = textContent(
    post.querySelector(".topic-meta-data .full-name a, .names .full-name a, .names .username a, .names a"),
    "anonymous"
  );
  const time = textContent(post.querySelector(".relative-date, time, .post-date"), "");
  const replyNode = post.querySelector(".reply-to-tab, [data-reply-to-post-number]");
  const replyTo = textContent(replyNode, "");
  const replyToNumber = post.getAttribute("data-reply-to-post-number")
    || replyNode?.getAttribute("data-reply-to-post-number")
    || replyNode?.getAttribute("data-post-number")
    || replyTo.match(/#(\d+)/)?.[1]
    || "";
  return { number, author, time, replyTo, replyToNumber };
}

function mediaLabel(image, source) {
  const alt = image.getAttribute("alt")?.trim();
  if (!source || source.startsWith("data:")) return alt || "image";
  try {
    const url = new URL(source, "https://linux.do");
    const filename = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1) || "");
    return filename || url.href;
  } catch { return alt || source; }
}

export class TranscriptModule {
  constructor({ adapter, shell, documentRef = document, windowRef = window } = {}) {
    this.adapter = adapter;
    this.shell = shell;
    this.document = documentRef;
    this.window = windowRef;
    this.mounted = false;
    this.signatures = new Map();
    this.mediaTabIndex = new Map();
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
    const liveKeys = new Set();
    posts.forEach((post, index) => {
      const meta = metadata[index];
      const key = String(meta.number || index);
      const rail = meta.number === "1" ? "›"
        : (index === posts.length - 1 ? "└─" : (meta.replyToNumber ? "├─" : "│"));
      const media = [...post.querySelectorAll(".cooked img")].map((image) => image.getAttribute("src") || "").join("|");
      const signature = [meta.number, meta.author, meta.time, meta.replyToNumber, rail, media].join("\u001f");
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
    if (!article.querySelector(":scope > .tui-conversation-rail")
      || (line && (!line.classList.contains("tui-post-line")
        || !line.querySelector(":scope > .tui-post-number, .linuxfloor")))) return false;
    return [...post.querySelectorAll(".cooked img")].every((image) =>
      image.closest("a[href]") || (image.tabIndex === 0 && image.previousElementSibling?.classList.contains("tui-media-link"))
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
        let fallback = image.previousElementSibling?.classList.contains("tui-media-link")
          ? image.previousElementSibling : image.nextElementSibling;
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
      title: this.adapter.getTopicTitle(), postNumber: meta.number, author: meta.author,
      time: meta.time, replyTo: meta.replyTo, count: this.adapter.getTopicPosts().length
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
      if (tabindex === null) image.removeAttribute("tabindex"); else image.setAttribute("tabindex", tabindex);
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
}
