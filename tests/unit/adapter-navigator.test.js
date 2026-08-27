import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscourseAdapter, ROUTE_KIND } from "../../src/core/discourse-adapter.js";
import { Navigator } from "../../src/core/navigator.js";
import { listMarkup, topicMarkup } from "../helpers.js";

describe("DiscourseAdapter and Navigator", () => {
  beforeEach(() => { document.body.innerHTML = ""; history.replaceState({}, "", "/latest"); });

  it("classifies list and topic routes", () => {
    document.body.innerHTML = listMarkup();
    const adapter = new DiscourseAdapter(document, window);
    expect(adapter.classifyRoute()).toBe(ROUTE_KIND.list);
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    expect(adapter.classifyRoute()).toBe(ROUTE_KIND.topic);
  });

  it("prefers a native internal link and falls back to assign", () => {
    document.body.innerHTML = listMarkup();
    const adapter = new DiscourseAdapter(document, window);
    const click = vi.fn();
    adapter.findInternalLink("/latest").addEventListener("click", (event) => { event.preventDefault(); click(); });
    const assign = vi.fn();
    const navigator = new Navigator({ adapter, windowRef: window, assign });
    expect(navigator.go("latest").native).toBe(true);
    expect(click).toHaveBeenCalledOnce();
    navigator.go("categories");
    expect(assign).toHaveBeenCalledWith("/categories");
  });

  it("finds localized native reply controls", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const adapter = new DiscourseAdapter(document, window);
    const post = adapter.getTopicPosts()[1];
    expect(adapter.getTopicReplyControl()?.textContent).toContain("回复话题");
    expect(adapter.getPostReplyControl(post)?.textContent).toBe("回复");
  });

  it("never mistakes a reply-count expander for the native post reply action", () => {
    history.replaceState({}, "", "/t/tui/42");
    document.body.innerHTML = topicMarkup();
    const adapter = new DiscourseAdapter(document, window);
    const post = adapter.getTopicPosts()[1];
    const menu = post.querySelector(".post__menu-area, .post-menu-area");
    menu.querySelector("button.reply")?.remove();
    const expander = document.createElement("button");
    expander.className = "post-action-menu__show-replies show-replies";
    expander.setAttribute("aria-label", "此帖子有 45 条回复");
    const actual = document.createElement("button");
    actual.className = "post-action-menu__reply";
    actual.setAttribute("aria-label", "回复此帖子");
    menu.prepend(expander, actual);

    expect(adapter.getPostReplyControl(post)).toBe(actual);
    actual.remove();
    expect(adapter.getPostReplyControl(post)).toBeNull();
    expect(adapter.triggerPostReply(post)).toBe(false);

    const localizedFallback = document.createElement("button");
    localizedFallback.setAttribute("aria-label", "回复 @neo 发布的帖子 #12");
    localizedFallback.textContent = "图标";
    menu.append(localizedFallback);
    expect(adapter.getPostReplyControl(post)).toBe(localizedFallback);
  });

  it("recognizes the current nested topic-update alert without replacing its action", () => {
    document.body.innerHTML = listMarkup();
    const unrelated = document.createElement("button");
    unrelated.className = "alert alert-info clickable";
    unrelated.textContent = "unrelated account notice";
    document.body.prepend(unrelated);
    const adapter = new DiscourseAdapter(document, window);
    const notice = document.querySelector(".show-more.has-topics");
    const action = notice.querySelector(".alert.alert-info.clickable");
    const clicked = vi.fn();
    const unrelatedClicked = vi.fn();
    action.addEventListener("click", (event) => { event.preventDefault(); clicked(); });
    unrelated.addEventListener("click", unrelatedClicked);

    expect(adapter.getTopicUpdateNotices()).toEqual([notice]);
    expect(adapter.getTopicUpdateAction(notice)).toBe(action);
    expect(adapter.getLoadMoreControl()).toBe(action);
    adapter.getLoadMoreControl().click();
    expect(clicked).toHaveBeenCalledOnce();
    expect(unrelatedClicked).not.toHaveBeenCalled();
  });
});
