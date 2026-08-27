import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppController } from "../../src/core/controller.js";
import { listMarkup, topicMarkup } from "../helpers.js";

describe("AppController integration", () => {
  let controller;
  beforeEach(() => {
    const makeStorage = () => {
      const values = new Map();
      return {
        getItem: (key) => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: (key) => values.delete(key),
        clear: () => values.clear()
      };
    };
    Object.defineProperty(window, "localStorage", { value: makeStorage(), configurable: true });
    Object.defineProperty(window, "sessionStorage", { value: makeStorage(), configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true });
    document.documentElement.className = "";
    document.documentElement.removeAttribute("style");
  });
  afterEach(() => controller?.destroy());

  it("mounts one shell, decorates native rows, and preserves link nodes", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    document.documentElement.classList.add("linuxdo-tui-booting");
    const originalLink = document.querySelector(".topic-list-item a.title");
    const originalAuthor = document.querySelector(".topic-list-item .posters a");
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.flush();
    expect(document.querySelectorAll(".tui-shell")).toHaveLength(1);
    expect(document.querySelectorAll(".tui-session-row")).toHaveLength(3);
    expect(document.querySelector(".topic-list-item a.title")).toBe(originalLink);
    expect(document.querySelector(".topic-list-item .posters a")).toBe(originalAuthor);
    expect(originalAuthor.dataset.tuiAuthor).toBe("alice");
    expect(originalAuthor.getAttribute("aria-label")).toBe("alice");
    expect(document.querySelector(".show-more.has-topics").classList.contains("tui-update-notice")).toBe(true);
    expect(document.querySelector(".alert.alert-info.clickable").classList.contains("tui-update-notice-action")).toBe(true);
    expect(document.querySelector(".welcome-banner").classList.contains("tui-welcome-banner")).toBe(true);
    expect(document.querySelectorAll(".topic-list-item:first-child .discourse-tags > li")).toHaveLength(2);
    expect(document.documentElement.dataset.tuiProfile).toBe("codex-mono");
    expect(document.documentElement.classList.contains("linuxdo-tui-booting")).toBe(false);
  });

  it("refresh merges through the native update action without reloading", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const action = document.querySelector(".alert.alert-info.clickable");
    const clicked = vi.fn();
    action.addEventListener("click", (event) => { event.preventDefault(); clicked(); });
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();

    expect(controller.registry.execute("/refresh")).toEqual({
      status: "pending",
      message: "Merging new data into the current view…"
    });
    expect(clicked).toHaveBeenCalledOnce();
    action.closest(".show-more").remove();
    expect(controller.registry.execute("/refresh")).toEqual({
      status: "info",
      message: "No new data is available to merge"
    });
  });

  it("opens a topic when the blank part of a native row is clicked", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const title = document.querySelector(".topic-list-item a.title");
    const clicked = vi.fn();
    title.click = clicked;
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    document.querySelector(".topic-list-item td.views").dispatchEvent(new window.MouseEvent("click", {
      bubbles: true, cancelable: true, button: 0
    }));
    expect(clicked).toHaveBeenCalledOnce();
    const author = document.querySelector(".topic-list-item .posters a");
    author.setAttribute("href", "#author");
    const authorClicked = vi.fn();
    author.addEventListener("click", (event) => { event.preventDefault(); authorClicked(); });
    author.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    expect(authorClicked).toHaveBeenCalledOnce();
    expect(clicked).toHaveBeenCalledOnce();
  });

  it("repairs list decorations after Discourse redraws only a row subtree", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const main = document.querySelector(".topic-list-item .main-link");
    main.innerHTML = `<div class="link-top-line"><a class="title raw-topic-link" href="/t/alpha/101">如何构建可靠 userscript</a><a class="badge-category"><span class="badge-category__name">开发调优</span></a><a class="discourse-tag">javascript</a></div>`;
    controller.flush();
    expect(main.querySelector(":scope > .tui-row-prompt")).not.toBeNull();
    expect(main.querySelector(":scope > .tui-row-id")).toBeNull();
    expect(main.querySelector(":scope > .tui-row-meta")).not.toBeNull();
    const line = main.querySelector(".link-top-line");
    line.insertAdjacentHTML("beforeend", `<a class="discourse-tag">ops</a>`);
    controller.flush();
    line.querySelectorAll(".discourse-tag").forEach((tag) => {
      tag.replaceWith(Object.assign(document.createElement("a"), { className: "discourse-tag", textContent: tag.textContent }));
    });
    document.querySelector(".topic-list-item .posters").innerHTML = `<a data-user-card="alice"><img alt="alice"></a>`;
    controller.flush();
    expect(line.querySelectorAll(".discourse-tag")[1].classList.contains("tui-mobile-overflow-tag")).toBe(true);
    expect(document.querySelector(".topic-list-item .posters a").dataset.tuiAuthor).toBe("alice");
    expect(document.querySelector(".topic-list-item .posters a").getAttribute("aria-label")).toBe("alice");
  });

  it("renders loading and empty states and highlights only rows appended after mount", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const body = document.querySelector(".topic-list-body");
    const incoming = body.querySelector(".topic-list-item").cloneNode(true);
    incoming.dataset.topicId = "999";
    incoming.querySelector("a.title").setAttribute("href", "/t/incoming/999");
    body.replaceChildren();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    expect(body.querySelector(".tui-list-empty")?.textContent).toContain("No sessions match this filter.");
    expect(body.querySelector(".tui-list-empty a")?.getAttribute("href")).toBe("/latest");

    body.setAttribute("aria-busy", "true");
    controller.flush();
    expect(body.querySelectorAll(".tui-list-skeleton")).toHaveLength(6);
    expect(body.querySelector(".tui-list-empty")).toBeNull();

    body.removeAttribute("aria-busy");
    body.appendChild(incoming);
    controller.flush();
    expect(body.querySelector(".tui-list-skeleton")).toBeNull();
    expect(incoming.classList.contains("tui-session-row")).toBe(true);
    expect(incoming.classList.contains("tui-new-session")).toBe(true);
  });

  it("opens the original post composer without changing its draft", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup({ composer: true });
    const reply = document.querySelector(".topic-post[data-post-number='12'] button.reply");
    const clicked = vi.fn();
    reply.addEventListener("click", clicked);
    const cooked = document.querySelector(".topic-post[data-post-number='12'] .cooked");
    const input = document.querySelector(".d-editor-input");
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.selection.select(document.querySelector(".topic-post[data-post-number='12']"), { scroll: false });
    controller.replySelected();
    expect(clicked).toHaveBeenCalledOnce();
    expect(document.querySelector(".topic-post[data-post-number='12'] .cooked")).toBe(cooked);
    expect(input.value).toBe("draft stays here");
    expect(document.querySelector("#reply-control").classList.contains("tui-composer")).toBe(true);
  });

  it("reports post reply unavailable instead of clicking a reply-count expander", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const post = document.querySelector(".topic-post[data-post-number='12']");
    post.querySelectorAll("button.reply, button.post-action-menu__reply, button[data-action='reply']").forEach((node) => node.remove());
    const expander = document.createElement("button");
    expander.className = "post-action-menu__show-replies show-replies";
    expander.setAttribute("aria-label", "此帖子有 45 条回复");
    const clicked = vi.fn();
    expander.addEventListener("click", clicked);
    post.querySelector(".post__menu-area, .post-menu-area").prepend(expander);
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.selection.select(post, { scroll: false });

    expect(controller.replySelected()).toEqual({
      status: "error",
      message: "Reply control for #12 is unavailable"
    });
    expect(clicked).not.toHaveBeenCalled();
  });

  it("does not apply the fixed TUI layout to a closed native composer", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup({ composer: true });
    const composer = document.querySelector("#reply-control");
    composer.className = "closed";
    composer.setAttribute("aria-hidden", "true");
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();

    expect(composer.classList.contains("tui-composer")).toBe(false);
    expect(document.documentElement.classList.contains("tui-composer-open")).toBe(false);
    expect(document.body.classList.contains("tui-composer-open")).toBe(false);
  });

  it("keeps the nested update alert clickable when selection reaches the list boundary", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const action = document.querySelector(".alert.alert-info.clickable");
    const clicked = vi.fn();
    action.addEventListener("click", (event) => { event.preventDefault(); clicked(); });
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.selection.last();
    controller.selection.move(1);

    expect(clicked).toHaveBeenCalledOnce();
    expect(action.classList.contains("tui-update-notice-action")).toBe(true);
  });

  it("returns focus to the selected post after the native composer closes", async () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup({ composer: true });
    const composer = document.querySelector("#reply-control");
    composer.className = "closed";
    composer.setAttribute("aria-hidden", "true");
    composer.style.display = "none";
    const post = document.querySelector(".topic-post[data-post-number='12']");
    post.querySelector("button.reply").addEventListener("click", () => {
      composer.className = "open";
      composer.removeAttribute("aria-hidden");
      composer.style.display = "block";
    });
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.selection.select(post, { scroll: false, focus: true });
    controller.replySelected();
    controller.flush();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(document.activeElement).toBe(document.querySelector(".d-editor-input"));
    composer.className = "closed";
    composer.setAttribute("aria-hidden", "true");
    composer.style.display = "none";
    controller.flush();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(document.activeElement).toBe(post);
  });

  it("adds accessible standalone media fallbacks and removes them in Native mode", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const cooked = document.querySelector(".topic-post[data-post-number='1'] .cooked");
    const image = cooked.querySelector("img");
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    expect(image.tabIndex).toBe(0);
    expect(image.previousElementSibling?.classList.contains("tui-media-link")).toBe(true);
    expect(image.previousElementSibling?.getAttribute("title")).toBe(image.getAttribute("src"));
    controller.setPreference("contentMode", "native");
    controller.flush();
    expect(document.querySelector(".topic-post[data-post-number='1'] .cooked")).toBe(cooked);
    expect(cooked.querySelector(".tui-media-link")).toBeNull();
    expect(image.hasAttribute("tabindex")).toBe(false);
  });

  it("builds conversation rails only from real post numbers and reply metadata", () => {
    history.replaceState({}, "", "/t/tui/42/11");
    document.body.innerHTML = topicMarkup();
    const standalone = document.createElement("div");
    standalone.className = "topic-post";
    standalone.dataset.postNumber = "11";
    standalone.innerHTML = `<article><div class="topic-body"><div class="topic-meta-data"><div class="names"><a>plain</a></div></div><div class="cooked">no reply metadata</div></div></article>`;
    document.querySelector(".topic-post[data-post-number='12']").before(standalone);
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    expect(document.querySelector(".topic-post[data-post-number='1'] .tui-conversation-rail").textContent).toBe("›");
    expect(document.querySelector(".topic-post[data-post-number='11'] .tui-conversation-rail").textContent).toBe("│");
    expect(document.querySelector(".topic-post[data-post-number='12'] .tui-conversation-rail").textContent).toBe("└─");
  });

  it("repairs post metadata after Discourse redraws only a post body", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const body = document.querySelector(".topic-post[data-post-number='12'] .topic-body");
    body.innerHTML = `<div class="topic-meta-data"><div class="names"><span class="full-name"><a data-user-card="neo">neo</a></span></div><span class="reply-to-tab">回复 #1</span><span class="relative-date">8m</span></div><div class="cooked"><p>键盘和鼠标应该同时可用。</p><blockquote>复用原生 composer。</blockquote></div><div class="post-menu-area"><button>赞</button><button class="reply">回复</button></div>`;
    controller.flush();
    expect(body.querySelector(":scope > .topic-meta-data").classList.contains("tui-post-line")).toBe(true);
    expect(body.querySelector(".tui-post-number")?.textContent).toBe("#12");
    expect(document.querySelector(".topic-post[data-post-number='12'] .tui-conversation-rail")?.textContent).toBe("└─");
  });

  it("styles topic notices, post actions, and related topics without moving native nodes", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const notice = document.querySelector(".post-notice.new-user");
    const actions = document.querySelector("[aria-label='帖子操作']");
    const relatedBody = document.querySelector(".topic-list-body");
    const timeline = document.querySelector(".topic-navigation");
    const timelineParent = timeline.parentNode;
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();

    expect(notice.classList.contains("tui-post-notice")).toBe(true);
    expect(actions.classList.contains("tui-post-actions")).toBe(true);
    expect(actions.querySelector(".post-controls").classList.contains("tui-post-actions-bar")).toBe(true);
    expect(relatedBody.classList.contains("tui-related-topics")).toBe(true);
    expect(relatedBody.querySelector(".topic-list-item").classList.contains("tui-related-topic-row")).toBe(true);
    expect(document.querySelector(".tui-related-caption")).toBeNull();
    expect(timeline.parentNode).toBe(timelineParent);
    expect(document.querySelector(".tui-native-context-slot")).toBeNull();

    const contextNode = document.querySelector(".tui-context-body").firstElementChild;
    controller.flush();
    controller.selection.refresh();
    expect(document.querySelector(".tui-context-body").firstElementChild).toBe(contextNode);

    controller.setPreference("contentMode", "native");
    controller.flush();
    expect(notice.classList.contains("tui-post-notice")).toBe(false);
    expect(actions.classList.contains("tui-post-actions")).toBe(false);
    expect(relatedBody.classList.contains("tui-related-topics")).toBe(false);
    expect(document.querySelector(".tui-related-caption")).toBeNull();
  });

  it("ignores scroll-time topic class churn while retaining structural refreshes", async () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.scheduler.cancel();
    const update = vi.spyOn(controller.transcript, "update");
    const post = document.querySelector(".topic-post[data-post-number='1']");
    post.classList.add("read-state");
    await new Promise((resolve) => window.setTimeout(resolve, 24));
    expect(update).not.toHaveBeenCalled();

    post.querySelector(".cooked").appendChild(document.createElement("p"));
    await new Promise((resolve) => window.setTimeout(resolve, 24));
    expect(update).toHaveBeenCalled();
  });

  it("opens generated topic context without moving the native timeline", async () => {
    Object.defineProperty(window, "innerWidth", { value: 390, writable: true, configurable: true });
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const context = document.querySelector(".topic-navigation");
    const originalParent = context.parentNode;
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const nav = document.querySelector(".tui-nav");
    document.querySelector(".tui-nav-toggle").click();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(nav.classList.contains("is-mobile-open")).toBe(true);
    expect(nav.getAttribute("aria-modal")).toBe("true");
    const trigger = document.querySelector(".tui-status-context");
    trigger.focus();
    trigger.click();
    controller.flush();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(nav.classList.contains("is-mobile-open")).toBe(false);
    expect(nav.hasAttribute("inert")).toBe(true);
    expect(nav.hasAttribute("aria-modal")).toBe(false);
    expect(document.querySelector(".tui-context").classList.contains("is-overlay-open")).toBe(true);
    expect(document.querySelector(".tui-context").getAttribute("aria-modal")).toBe("true");
    expect(context.parentNode).toBe(originalParent);
    expect(document.querySelector(".tui-native-context-slot")).toBeNull();
    expect(document.querySelector(".tui-context-body")?.textContent).toContain("TOPIC");
    expect(document.querySelector(".tui-context-body")?.textContent).not.toContain("1 / 12 posts");
    document.querySelector(".tui-context-close").dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", bubbles: true, cancelable: true
    }));
    controller.flush();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(context.parentNode).toBe(originalParent);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps a closed narrow navigation drawer out of the tab order and restores focus on Escape", async () => {
    Object.defineProperty(window, "innerWidth", { value: 390, writable: true, configurable: true });
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const nav = document.querySelector(".tui-nav");
    const trigger = document.querySelector(".tui-nav-toggle");
    expect(nav.hasAttribute("inert")).toBe(true);
    expect(nav.getAttribute("aria-hidden")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    trigger.focus();
    trigger.click();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(nav.hasAttribute("inert")).toBe(false);
    expect(nav.hasAttribute("aria-hidden")).toBe(false);
    expect(nav.getAttribute("aria-modal")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(nav.contains(document.activeElement)).toBe(true);

    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", bubbles: true, cancelable: true
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(nav.hasAttribute("inert")).toBe(true);
    expect(nav.getAttribute("aria-hidden")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("does not reinterpret Enter on a topic as opening the post author link", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const authorLink = document.querySelector(".topic-post[data-post-number='1'] a");
    const clicked = vi.fn();
    authorLink.addEventListener("click", clicked);
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(clicked).not.toHaveBeenCalled();
  });

  it("leaves native topic timeline in place and never carries it into a later list route", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.flush();
    const topicContext = document.querySelector("#main-outlet .topic-navigation");
    expect(topicContext).not.toBeNull();
    expect(document.querySelector(".tui-native-context-slot")).toBeNull();

    const template = document.createElement("template");
    template.innerHTML = listMarkup();
    document.querySelector("#main-outlet-wrapper").replaceWith(template.content.querySelector("#main-outlet-wrapper"));
    history.replaceState({}, "", "/latest");
    controller.flush();
    expect(topicContext.isConnected).toBe(false);
    expect(document.querySelector("#main-outlet > .topic-navigation .topic-timeline")?.textContent).toBe("list route residue");
    expect(document.documentElement.classList.contains("tui-route-list")).toBe(true);
    expect(document.querySelectorAll(".tui-session-row")).toHaveLength(3);
  });

  it("replaces superseded native header controls instead of accumulating copies", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    const replacement = document.createElement("div");
    replacement.className = "panel";
    replacement.innerHTML = `<button>new account</button>`;
    document.querySelector(".d-header .contents").appendChild(replacement);
    controller.flush();
    expect(document.querySelectorAll(".tui-native-actions > .panel")).toHaveLength(1);
    expect(document.querySelector(".tui-native-actions > .panel")).toBe(replacement);
  });

  it("resolves the unstored mobile density to comfortable while preserving an explicit compact choice", () => {
    Object.defineProperty(window, "innerWidth", { value: 390, writable: true, configurable: true });
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    expect(document.documentElement.dataset.tuiDensity).toBe("comfortable");
    controller.setPreference("density", "compact");
    controller.flush();
    expect(document.documentElement.dataset.tuiDensity).toBe("compact");
  });

  it("restores native content mode without removing the original page", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.setPreference("contentMode", "native");
    controller.flush();
    expect(document.querySelectorAll(".tui-session-row")).toHaveLength(0);
    expect(document.querySelectorAll(".topic-list-item")).toHaveLength(3);
    expect(document.querySelector(".topic-list-item .posters a").hasAttribute("aria-label")).toBe(false);
    expect(document.querySelector(".d-header .contents > .panel")).not.toBeNull();
    expect(document.querySelector(".list-controls > #create-topic")).not.toBeNull();
    expect(document.documentElement.dataset.tuiContentMode).toBe("native");
  });

  it("temporarily uses Native content when a route enhancement fails", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.list.mount = () => { throw new Error("fixture list fault"); };
    controller.start();
    controller.flush();
    expect(controller.started).toBe(true);
    expect(controller.state.contentMode).toBe("native");
    expect(document.documentElement.dataset.tuiContentMode).toBe("native");
    expect(document.querySelectorAll(".topic-list-item")).toHaveLength(3);
    expect(document.querySelectorAll(".tui-session-row")).toHaveLength(0);
    expect(document.querySelectorAll(".tui-shell")).toHaveLength(1);
    controller.flush();
    expect(controller.state.contentMode).toBe("native");
    expect(document.documentElement.dataset.tuiContentMode).toBe("native");
    errorLog.mockRestore();
  });

  it("fully restores native DOM and stays paused after a core refresh failure", () => {
    history.replaceState({}, "", "/latest");
    document.body.innerHTML = listMarkup();
    const nativePanel = document.querySelector(".d-header .panel");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.selection.refresh = () => { throw new Error("selection fault"); };
    controller.flush();

    expect(controller.started).toBe(false);
    expect(controller.state.contentMode).toBe("native");
    expect(document.documentElement.classList.contains("linuxdo-tui-shell")).toBe(false);
    expect(document.documentElement.dataset.tuiContentMode).toBeUndefined();
    expect(document.querySelectorAll(".tui-shell")).toHaveLength(0);
    expect(document.querySelector(".d-header .panel")).toBe(nativePanel);
    expect(document.querySelectorAll(".tui-session-row")).toHaveLength(0);
    controller.flush();
    expect(document.querySelectorAll(".tui-shell")).toHaveLength(0);
    errorLog.mockRestore();
  });

  it("resolves a pending floor reply when the native post arrives", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.navigator.post = vi.fn(() => ({ status: "pending", message: "loading" }));
    controller.reply("99");
    expect(controller.state.pendingIntent?.postNumber).toBe(99);
    const post = document.createElement("div");
    post.className = "topic-post";
    post.dataset.postNumber = "99";
    post.innerHTML = `<article><div class="topic-body"><div class="topic-meta-data"><div class="names"><a>late</a></div></div><div class="cooked">loaded</div><div class="post-menu-area"><button class="reply">回复</button></div></div></article>`;
    const clicked = vi.fn();
    post.querySelector("button.reply").addEventListener("click", clicked);
    document.querySelector(".post-stream").appendChild(post);
    controller.transcript.update();
    controller.processPendingIntent();
    expect(clicked).toHaveBeenCalledOnce();
    expect(controller.state.pendingIntent).toBeNull();
  });

  it("expires a pending floor reply without waiting for another DOM mutation", () => {
    vi.useFakeTimers();
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    controller = new AppController({ documentRef: document, windowRef: window });
    controller.start();
    controller.flush();
    controller.navigator.post = vi.fn(() => ({ status: "pending", message: "loading" }));
    controller.reply("99");
    vi.advanceTimersByTime(15_001);
    expect(controller.state.pendingIntent).toBeNull();
    vi.useRealTimers();
  });
});
