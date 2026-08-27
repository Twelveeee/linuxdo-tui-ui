import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const script = await readFile(resolve(root, "linuxdo-tui.user.js"), "utf8");
const names = (process.env.LINUXDO_SMOKE_BROWSERS || "chromium").split(",").map((item) => item.trim());
const headed = process.env.LINUXDO_SMOKE_HEADED === "1";
const viewport = {
  width: Number(process.env.LINUXDO_SMOKE_WIDTH || 1920),
  height: Number(process.env.LINUXDO_SMOKE_HEIGHT || 1200)
};
const engines = {
  chromium: { engine: chromium, options: {} },
  chrome: { engine: chromium, options: { channel: "chrome" } }
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function gotoWithRetry(page, url, attempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
      if (response?.ok()) return response;
      lastError = new Error(`${url} returned ${response?.status() || "no response"}`);
    } catch (error) { lastError = error; }
    if (attempt < attempts) await page.waitForTimeout(1000 * attempt);
  }
  throw lastError;
}

for (const name of names) {
  const entry = engines[name];
  if (!entry) throw new Error(`Unknown browser: ${name}`);
  const browser = await entry.engine.launch({ headless: !headed, ...entry.options });
  try {
    const context = await browser.newContext({ locale: "zh-CN", colorScheme: "dark", viewport });
    await context.addInitScript({ content: script });
    const page = await context.newPage();
    await gotoWithRetry(page, "https://linux.do/latest");
    await page.waitForFunction(() => document.documentElement.classList.contains("linuxdo-tui-shell"), null, { timeout: 20_000 });
    await page.waitForSelector(".topic-list-item", { timeout: 30_000 });
    const list = await page.evaluate(() => ({
      shells: document.querySelectorAll(".tui-shell").length,
      rows: document.querySelectorAll(".topic-list-item").length,
      decorated: document.querySelectorAll(".tui-session-row").length,
      originalLinks: document.querySelectorAll(".topic-list-item a[href]").length,
      visibleRowIds: document.querySelectorAll(".tui-row-id").length,
      firstTopicHref: document.querySelector(".topic-list-item a.title[href], .topic-list-item a.raw-topic-link[href]")?.getAttribute("href") || "",
      route: document.documentElement.dataset.tuiRoute,
      maxRowHeight: Math.max(...[...document.querySelectorAll(".topic-list-item")]
        .map((row) => row.getBoundingClientRect().height)),
      layout: (() => {
        const wrapper = document.querySelector("#main-outlet-wrapper")?.getBoundingClientRect();
        const cells = [...document.querySelector(".topic-list-item")?.children || []]
          .map((node) => node.getBoundingClientRect());
        return {
          wrapperLeft: wrapper?.left ?? -1,
          wrapperRight: wrapper?.right ?? -1,
          clientWidth: document.documentElement.clientWidth,
          cellsDoNotOverlap: cells.every((rect, index) =>
            !cells[index + 1] || rect.right <= cells[index + 1].left + 1
          )
        };
      })(),
      visibleListTimelines: [...document.querySelectorAll(
        ".topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container"
      )].filter((node) => {
        const rect = node.getBoundingClientRect();
        const style = globalThis.getComputedStyle(node);
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      }).length,
      closedComposer: (() => {
        const composer = document.querySelector("#reply-control.closed");
        if (!composer) return null;
        return {
          enhanced: composer.classList.contains("tui-composer"),
          height: composer.getBoundingClientRect().height
        };
      })(),
      update: (() => {
        const notice = document.querySelector(".show-more.has-topics");
        const action = notice?.querySelector(".alert.alert-info.clickable") || null;
        if (!notice || !action) return null;
        return {
          position: globalThis.getComputedStyle(notice).position,
          noticeWidth: notice.getBoundingClientRect().width,
          actionWidth: action.getBoundingClientRect().width,
          actionEnhanced: action.classList.contains("tui-update-notice-action")
        };
      })(),
      tags: (() => {
        const tags = [...document.querySelectorAll(".topic-list-item:first-of-type .discourse-tag")];
        if (!tags.length) return null;
        const rects = tags.map((tag) => tag.getBoundingClientRect());
        const icon = document.querySelector(".topic-list-item:first-of-type .discourse-tags :is(.tag-icon, .d-icon)");
        return {
          horizontal: rects.every((rect) => Math.abs(rect.top - rects[0].top) <= 1),
          iconDisplay: icon ? globalThis.getComputedStyle(icon).display : "missing"
        };
      })(),
      welcome: (() => {
        const banner = document.querySelector(".welcome-banner");
        if (!banner) return null;
        const search = banner.querySelector(".welcome-banner__search-menu, .search-menu, form");
        return {
          height: banner.getBoundingClientRect().height,
          enhanced: banner.classList.contains("tui-welcome-banner"),
          searchDisplay: search ? globalThis.getComputedStyle(search).display : "missing"
        };
      })()
    }));
    assert(list.shells === 1, "shell count is not one");
    assert(list.rows > 0 && list.decorated === list.rows, "list decoration is incomplete");
    assert(list.originalLinks > 0, "native topic links are missing");
    assert(list.visibleRowIds === 0, "topic ids are still rendered in list rows");
    assert(/^\/t\//.test(list.firstTopicHref), "first native topic link is unavailable");
    assert(list.route === "list", "latest was not classified as a list");
    assert(list.maxRowHeight < 100, "topic rows expanded beyond the compact TUI list layout");
    assert(Math.abs(list.layout.wrapperLeft) <= 1, "main wrapper did not expand to the viewport left edge");
    assert(Math.abs(list.layout.wrapperRight - list.layout.clientWidth) <= 1,
      "main wrapper did not expand to the viewport right edge");
    assert(list.layout.cellsDoNotOverlap, "topic list cells overlap adjacent statistic columns");
    assert(list.visibleListTimelines === 0, "a topic timeline is visible on the list route");
    if (list.closedComposer) {
      assert(!list.closedComposer.enhanced, "closed composer received the fixed TUI layout");
      assert(list.closedComposer.height <= 1, "closed composer covers list content");
    }
    if (list.update) {
      assert(list.update.position === "static", "topic-update notice kept its floating native position");
      assert(list.update.actionEnhanced, "topic-update action was not enhanced");
      assert(Math.abs(list.update.noticeWidth - list.update.actionWidth) <= 2, "topic-update action does not fill its row");
    }
    if (list.tags) {
      assert(list.tags.horizontal, "topic tags are not laid out horizontally");
      assert(["none", "missing"].includes(list.tags.iconDisplay), "topic tag icons remain visible");
    }
    if (list.welcome) {
      assert(list.welcome.enhanced, "welcome banner was not converted to a compact notice");
      assert(list.welcome.height <= 64, "welcome banner still consumes excessive vertical space");
      assert(["none", "missing"].includes(list.welcome.searchDisplay), "welcome banner search remains expanded");
    }

    await page.evaluate(() => {
      document.activeElement?.blur?.();
      document.querySelector(".alert.alert-info.clickable")?.focus?.();
      globalThis.__tuiArrowBefore = {
        key: document.querySelector(".tui-selected")?.dataset.tuiKey || "",
        y: globalThis.scrollY
      };
    });
    await page.keyboard.press("ArrowDown");
    const arrow = await page.evaluate(() => ({
      before: globalThis.__tuiArrowBefore,
      after: {
        key: document.querySelector(".tui-selected")?.dataset.tuiKey || "",
        y: globalThis.scrollY
      }
    }));
    assert(arrow.before.key && arrow.after.key && arrow.before.key !== arrow.after.key,
      "ArrowDown did not switch the selected topic");
    assert(Math.abs(arrow.after.y - arrow.before.y) <= 1,
      "ArrowDown scrolled the page instead of switching the visible topic");
    console.log(`${name}: ${list.rows} list rows, native links preserved`);

    const topicLink = page.locator(".topic-list-item a.title[href], .topic-list-item a.raw-topic-link[href]").first();
    assert(await topicLink.getAttribute("href") === list.firstTopicHref, "native topic href changed before navigation");
    await topicLink.click();
    await page.waitForURL(/\/t\//, { timeout: 30_000 });
    await page.waitForSelector(".topic-post .cooked", { timeout: 30_000 });
    await page.waitForFunction(() => document.documentElement.dataset.tuiRoute === "topic", null, { timeout: 20_000 });
    const topic = await page.evaluate(() => {
      const visible = (node) => {
        const rect = node.getBoundingClientRect();
        const style = globalThis.getComputedStyle(node);
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      };
      const actionAreas = [...document.querySelectorAll(
        ".topic-post :is(.post-menu-area, .post__menu-area, [aria-label='帖子操作'], [aria-label='Post actions'])"
      )].filter((node, index, nodes) => !nodes.some((parent, parentIndex) =>
        parentIndex !== index && parent.contains(node)
      ));
      return {
        shells: document.querySelectorAll(".tui-shell").length,
        posts: document.querySelectorAll(".topic-post").length,
        decorated: document.querySelectorAll(".tui-transcript-post").length,
        cooked: document.querySelectorAll(".topic-post .cooked").length,
        visibleTimelines: [...document.querySelectorAll(
          ".topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container"
        )].filter(visible).length,
        movedTimelines: document.querySelectorAll(".tui-context .topic-navigation, .tui-native-context-slot").length,
        contextHasSummary: Boolean(document.querySelector(".tui-context-body .tui-context-label")),
        actions: actionAreas.map((node) => ({
          enhanced: node.classList.contains("tui-post-actions"),
          width: node.getBoundingClientRect().width,
          hostWidth: (() => {
            const host = node.closest(".post__regular") || node.closest(".topic-body");
            if (!host) return 0;
            const rect = host.getBoundingClientRect();
            const style = globalThis.getComputedStyle(host);
            return rect.width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
          })()
        })),
        notices: [...document.querySelectorAll(".post-notice.new-user")].map((node) => ({
          enhanced: node.classList.contains("tui-post-notice"),
          width: node.getBoundingClientRect().width
        }))
      };
    });
    assert(topic.shells === 1, "topic route mounted more than one shell");
    assert(topic.posts > 0 && topic.decorated === topic.posts, "topic decoration is incomplete");
    assert(topic.cooked === topic.posts, "native cooked post bodies are missing");
    assert(topic.visibleTimelines === 0, "native topic timeline remains visible in TUI mode");
    assert(topic.movedTimelines === 0, "native topic timeline was moved into the TUI context");
    assert(topic.contextHasSummary, "stable topic summary context is missing");
    assert(topic.actions.length > 0 && topic.actions.every((action) => action.enhanced),
      "native post actions were not consistently enhanced");
    assert(topic.actions.every((action) => action.hostWidth > 0 && Math.abs(action.width - action.hostWidth) <= 3),
      "native post actions do not fill the post content width");
    assert(topic.notices.every((notice) => notice.enhanced && notice.width > 0),
      "new-user post notice is compressed or not enhanced");

    const stableContext = await page.evaluate(async () => {
      const body = document.querySelector(".tui-context-body");
      const first = body?.firstElementChild;
      const post = document.querySelector(".topic-post");
      if (!body || !first || !post) return { available: false };
      let childMutations = 0;
      const observer = new globalThis.MutationObserver((records) => {
        childMutations += records.filter((record) => record.type === "childList").length;
      });
      observer.observe(body, { childList: true, subtree: true });
      post.classList.toggle("tui-live-smoke-read-state");
      await new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
      await new Promise((resolve) => globalThis.setTimeout(resolve, 40));
      observer.disconnect();
      post.classList.remove("tui-live-smoke-read-state");
      return { available: true, sameNode: body.firstElementChild === first, childMutations };
    });
    assert(stableContext.available && stableContext.sameNode && stableContext.childMutations === 0,
      "a harmless post state mutation repainted the topic context");

    await page.evaluate(() => globalThis.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" }));
    await page.waitForTimeout(500);
    const related = await page.evaluate(() => {
      const body = document.querySelector(".more-topics__container .topic-list-body, .related-topics .topic-list-body");
      if (!body) return null;
      return {
        enhanced: body.classList.contains("tui-related-topics"),
        rows: body.querySelectorAll(".tui-related-topic-row").length,
        heading: body.closest(".more-topics__container")?.querySelector(
          "h3, .more-topics__title, .suggested-topics-title"
        )?.textContent?.trim() || ""
      };
    });
    if (related) {
      assert(related.enhanced && related.rows > 0,
        "topic related list is not using the TUI layout");
    }
    console.log(`${name}: ${topic.posts} topic posts, native cooked content preserved`);
    await context.close();
  } finally {
    await browser.close();
  }
}
