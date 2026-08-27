import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const artifact = resolve(root, "linuxdo-tui.user.js");

async function loadFixture(page, name, path, { rows = 0, beforeScript } = {}) {
  const html = await readFile(resolve(root, "tests/fixtures", name), "utf8");
  await page.route(`https://linux.do${path}`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: html }));
  await page.goto(`https://linux.do${path}`);
  if (rows) {
    await page.evaluate((targetCount) => {
      const body = document.querySelector(".topic-list-body");
      const seeds = [...body.querySelectorAll(".topic-list-item")];
      for (let index = seeds.length; index < targetCount; index += 1) {
        const row = seeds[index % seeds.length].cloneNode(true);
        const id = String(9000 + index);
        row.dataset.topicId = id;
        const title = row.querySelector("a.title, a.raw-topic-link");
        title.href = `/t/generated-${id}/${id}`;
        title.textContent = `Generated Linux session ${id}`;
        body.appendChild(row);
      }
    }, rows);
  }
  if (beforeScript) await beforeScript(page);
  await page.addScriptTag({ path: artifact });
  await page.waitForFunction(() => document.documentElement.classList.contains("linuxdo-tui-shell")
    && !document.documentElement.classList.contains("linuxdo-tui-booting"));
  await page.waitForTimeout(80);
}

async function wireNativeComposer(page) {
  await page.evaluate(() => {
    for (const button of document.querySelectorAll(
      ".post-menu-area button.reply, .post-menu-area button.post-action-menu__reply, #topic-footer-buttons button.reply"
    )) {
      button.addEventListener("click", () => {
        const composer = document.querySelector("#reply-control");
        composer.classList.remove("closed");
        composer.removeAttribute("aria-hidden");
        composer.style.display = "block";
      });
    }
  });
}

async function runCommand(page, command) {
  await page.keyboard.press("/");
  await page.locator(".tui-command-input").fill(`/${command}`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(50);
}

async function minimumOpaqueControlContrast(page, selector) {
  return page.locator(selector).evaluateAll((buttons) => {
    if (!buttons.length) return 0;
    const channels = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const luminance = (value) => {
      const [red, green, blue] = channels(value).map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    return Math.min(...buttons.map((button) => {
      const style = getComputedStyle(button);
      const foreground = luminance(style.color);
      const background = luminance(style.backgroundColor);
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    }));
  });
}

test("Codex list supports keyboard selection and command mode", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await loadFixture(page, "list.html", "/latest", {
    rows: 30,
    beforeScript: (fixturePage) => fixturePage.evaluate(() => {
      window.__tuiUpdateClicks = 0;
      window.__tuiSearchClicks = 0;
      document.querySelector(".alert.alert-info.clickable").addEventListener("click", (event) => {
        event.preventDefault();
        window.__tuiUpdateClicks += 1;
      });
      document.querySelector(".search-dropdown button").addEventListener("click", () => {
        window.__tuiSearchClicks += 1;
      });
    })
  });
  await expect(page.locator(".tui-session-row")).toHaveCount(30);
  const updateNotice = page.locator(".show-more.has-topics");
  const updateAction = updateNotice.locator(".alert.alert-info.clickable");
  await expect(updateNotice).toHaveClass(/tui-update-notice/);
  await expect(updateAction).toHaveClass(/tui-update-notice-action/);
  await expect(updateAction).toBeVisible();
  const listCompatibility = await page.evaluate(() => {
    const notice = document.querySelector(".show-more.has-topics").getBoundingClientRect();
    const action = document.querySelector(".alert.alert-info.clickable").getBoundingClientRect();
    const table = document.querySelector(".topic-list").getBoundingClientRect();
    const tags = [...document.querySelectorAll(".topic-list-item:first-child .discourse-tag")]
      .map((node) => node.getBoundingClientRect());
    const tagIcon = document.querySelector(".topic-list-item:first-child .tag-icon");
    const timeline = document.querySelector("#main-outlet > .topic-navigation");
    const welcome = document.querySelector(".welcome-banner");
    const welcomeSearch = welcome?.querySelector(".welcome-banner__search-menu, form");
    const rowHeights = [...document.querySelectorAll(".topic-list-item")]
      .map((node) => node.getBoundingClientRect().height);
    const cells = [...document.querySelector(".topic-list-item").children]
      .map((node) => node.getBoundingClientRect());
    const posters = [...document.querySelectorAll(".topic-list-item:first-child .posters a")]
      .map((node) => getComputedStyle(node).display);
    return {
      noticePosition: getComputedStyle(document.querySelector(".show-more.has-topics")).position,
      noticeWidth: notice.width,
      actionWidth: action.width,
      tableWidth: table.width,
      tagTops: tags.map((rect) => rect.top),
      tagLefts: tags.map((rect) => rect.left),
      tagIconDisplay: tagIcon ? getComputedStyle(tagIcon).display : "missing",
      timelineDisplay: timeline ? getComputedStyle(timeline).display : "missing",
      welcomeHeight: welcome?.getBoundingClientRect().height || 0,
      welcomeSearchDisplay: welcomeSearch ? getComputedStyle(welcomeSearch).display : "missing",
      maxRowHeight: Math.max(...rowHeights),
      cellsDoNotOverlap: cells.every((rect, index) => !cells[index + 1] || rect.right <= cells[index + 1].left + 1),
      posters,
      rowIds: document.querySelectorAll(".tui-row-id").length
    };
  });
  expect(listCompatibility.noticePosition).toBe("static");
  expect(Math.abs(listCompatibility.actionWidth - listCompatibility.tableWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(listCompatibility.noticeWidth - listCompatibility.tableWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(listCompatibility.tagTops[0] - listCompatibility.tagTops[1])).toBeLessThanOrEqual(1);
  expect(listCompatibility.tagLefts[1]).toBeGreaterThan(listCompatibility.tagLefts[0]);
  expect(listCompatibility.tagIconDisplay).toBe("none");
  expect(listCompatibility.timelineDisplay).toBe("none");
  expect(listCompatibility.welcomeHeight).toBeLessThanOrEqual(60);
  expect(listCompatibility.welcomeSearchDisplay).toBe("none");
  expect(listCompatibility.maxRowHeight).toBeLessThanOrEqual(72);
  expect(listCompatibility.cellsDoNotOverlap).toBe(true);
  expect(listCompatibility.posters).toEqual(["flex", "none"]);
  expect(listCompatibility.rowIds).toBe(0);

  await page.keyboard.press("/");
  await expect(page.locator("html")).toHaveAttribute("data-tui-mode", "command");
  await expect(page.locator(".tui-command-input")).toHaveValue("/");
  await expect.poll(() => page.evaluate(() => window.__tuiSearchClicks)).toBe(0);
  await page.locator(".tui-command-input").fill("/re");
  await expect(page.locator(".tui-completion.is-active")).toContainText("refresh");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".tui-completion.is-active")).toContainText("reply");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".tui-completion.is-active")).toContainText("refresh");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.__tuiUpdateClicks)).toBe(1);
  await expect(page.locator("html")).toHaveAttribute("data-tui-mode", "normal");

  await updateAction.focus();
  const beforeArrow = await page.evaluate(() => ({
    key: document.querySelector(".tui-selected")?.dataset.tuiKey, y: globalThis.scrollY
  }));
  await page.keyboard.press("ArrowDown");
  const afterArrow = await page.evaluate(() => ({
    key: document.querySelector(".tui-selected")?.dataset.tuiKey, y: globalThis.scrollY
  }));
  expect(beforeArrow.key).toBe("topic:8421");
  expect(afterArrow.key).toBe("topic:8419");
  expect(afterArrow.y).toBe(beforeArrow.y);

  await page.keyboard.press("End");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => page.evaluate(() => window.__tuiUpdateClicks)).toBe(2);
  const author = page.locator(".topic-list-item .posters a").first();
  await expect(author).toBeVisible();
  await expect(author).toHaveAttribute("aria-label", "twelve");
  await page.evaluate(() => {
    window.__tuiAuthorClicks = 0;
    document.querySelector(".topic-list-item .posters a").addEventListener("click", () => { window.__tuiAuthorClicks += 1; });
  });
  await author.click();
  await expect.poll(() => page.evaluate(() => window.__tuiAuthorClicks)).toBe(1);
  await page.evaluate(() => {
    window.__tuiRowOpens = 0;
    document.querySelector(".topic-list-item a.title").addEventListener("click", (event) => {
      event.preventDefault();
      window.__tuiRowOpens += 1;
    });
  });
  await page.locator(".topic-list-item td.views").first().click();
  await expect.poll(() => page.evaluate(() => window.__tuiRowOpens)).toBe(1);
  await expect.poll(() => page.locator(".topic-list-item").first().evaluate((row) =>
    getComputedStyle(row.querySelector(".tui-row-prompt"), "::before").content
  )).toContain("›");
  await expect(page).toHaveScreenshot("list-codex-desktop.png");
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press("j");
  await page.keyboard.press("/");
  await page.locator(".tui-command-input").fill("/latest");
  await expect(page.locator("html")).toHaveAttribute("data-tui-mode", "command");
  await expect(page).toHaveScreenshot("list-command-codex.png");
});

test("ultrawide list uses the available canvas without restoring a topic timeline", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await loadFixture(page, "list.html", "/latest", { rows: 30 });
  const geometry = await page.evaluate(() => {
    const wrapper = document.querySelector("#main-outlet-wrapper").getBoundingClientRect();
    const outlet = document.querySelector("#main-outlet").getBoundingClientRect();
    const table = document.querySelector(".topic-list").getBoundingClientRect();
    const timeline = document.querySelector("#main-outlet > .topic-navigation");
    return {
      wrapperLeft: wrapper.left, wrapperRight: wrapper.right, wrapperWidth: wrapper.width,
      outletRight: outlet.right, tableWidth: table.width,
      viewportWidth: globalThis.innerWidth,
      timelineDisplay: timeline ? getComputedStyle(timeline).display : "missing"
    };
  });
  expect(geometry.wrapperLeft).toBe(0);
  expect(geometry.wrapperRight).toBe(geometry.viewportWidth);
  expect(geometry.wrapperWidth).toBe(geometry.viewportWidth);
  expect(geometry.outletRight).toBe(geometry.viewportWidth);
  expect(geometry.tableWidth).toBeGreaterThan(2200);
  expect(geometry.timelineDisplay).toBe("none");
  await expect(page).toHaveScreenshot("list-codex-ultrawide.png");

  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816");
  const topicGeometry = await page.evaluate(() => {
    const outletNode = document.querySelector("#main-outlet");
    const outlet = outletNode.getBoundingClientRect();
    const outletStyle = getComputedStyle(outletNode);
    const contentLeft = outlet.left + Number.parseFloat(outletStyle.paddingLeft);
    const contentRight = outlet.right - Number.parseFloat(outletStyle.paddingRight);
    const row = document.querySelector(".container.posts > .row").getBoundingClientRect();
    const stream = document.querySelector(".post-stream").getBoundingClientRect();
    return {
      contentCenter: (contentLeft + contentRight) / 2,
      rowLeft: row.left,
      rowRight: row.right,
      streamCenter: (stream.left + stream.right) / 2,
      streamWidth: stream.width
    };
  });
  expect(Math.abs(topicGeometry.streamCenter - topicGeometry.contentCenter)).toBeLessThanOrEqual(2);
  expect(topicGeometry.rowLeft).toBeLessThan(topicGeometry.streamCenter);
  expect(topicGeometry.rowRight).toBeGreaterThan(topicGeometry.streamCenter);
  expect(topicGeometry.streamWidth).toBeLessThanOrEqual(980);
  await expect(page.locator("#main-outlet .topic-navigation")).toBeHidden();
  await expect(page.locator(".tui-native-context-slot")).toHaveCount(0);
  await expect(page.locator("#topic-footer-buttons button.reply")).toBeVisible();
  expect(await minimumOpaqueControlContrast(page, "#topic-footer-buttons button.reply")).toBeGreaterThanOrEqual(4.5);
  await expect(page).toHaveScreenshot("topic-codex-ultrawide.png");
});

test("ultrawide topic scrolling does not repaint context or jump the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816", {
    beforeScript: (fixturePage) => fixturePage.evaluate(() => {
      const stream = document.querySelector(".post-stream");
      const seed = stream.querySelector(".topic-post[data-post-number='12']");
      for (let number = 13; number <= 32; number += 1) {
        const post = seed.cloneNode(true);
        post.dataset.postNumber = String(number);
        post.querySelector(".cooked").innerHTML = `<p>稳定滚动回归内容 ${number}</p><p>${"TUI transcript line ".repeat(12)}</p>`;
        stream.appendChild(post);
      }
    })
  });
  const stability = await page.evaluate(async () => {
    const contextBody = document.querySelector(".tui-context-body");
    const initialContextNode = contextBody.firstElementChild;
    let contextMutations = 0;
    const observer = new MutationObserver((records) => {
      contextMutations += records.filter((record) => record.type === "childList").length;
    });
    observer.observe(contextBody, { childList: true, subtree: true });
    const timeline = document.querySelector(".topic-timeline");
    const posts = [...document.querySelectorAll(".topic-post")];
    const positions = [];
    const maxScroll = document.documentElement.scrollHeight - globalThis.innerHeight;
    for (let index = 1; index <= 6; index += 1) {
      const target = Math.round(maxScroll * index / 6);
      globalThis.scrollTo({ top: target, behavior: "auto" });
      timeline.classList.toggle("timeline-scrolling", index % 2 === 0);
      timeline.textContent = `${index} / ${posts.length} posts`;
      posts[Math.min(index, posts.length - 1)].classList.toggle("read-state", index % 2 === 0);
      await new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
      positions.push({ target, actual: globalThis.scrollY });
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 30));
    observer.disconnect();
    return {
      contextMutations,
      contextNodeStable: contextBody.firstElementChild === initialContextNode,
      maxDeviation: Math.max(...positions.map(({ target, actual }) => Math.abs(target - actual))),
      selected: document.querySelector(".tui-selected")?.dataset.tuiKey,
      timelineDisplay: getComputedStyle(document.querySelector(".topic-navigation")).display
    };
  });
  expect(stability.contextMutations).toBe(0);
  expect(stability.contextNodeStable).toBe(true);
  expect(stability.maxDeviation).toBeLessThanOrEqual(1);
  expect(stability.selected).toBe("post:1");
  expect(stability.timelineDisplay).toBe("none");
  const virtualReplacement = await page.evaluate(async () => {
    const post = document.querySelector(".topic-post[data-post-number='30']");
    const before = post.getBoundingClientRect();
    const beforeTop = before.top + globalThis.scrollY;
    const nativeClone = post.cloneNode(true);
    nativeClone.classList.remove("tui-transcript-post", "tui-selected", "read-state");
    delete nativeClone.dataset.tuiSelectable;
    delete nativeClone.dataset.tuiKey;
    nativeClone.removeAttribute("role");
    nativeClone.removeAttribute("aria-current");
    nativeClone.removeAttribute("tabindex");
    nativeClone.querySelectorAll("[data-linuxdo-tui-injected='true']").forEach((node) => node.remove());
    nativeClone.querySelectorAll(".tui-post-line").forEach((node) => node.classList.remove("tui-post-line"));
    nativeClone.querySelectorAll(".tui-post-actions").forEach((node) => node.classList.remove("tui-post-actions"));
    nativeClone.querySelectorAll(".tui-post-actions-bar").forEach((node) => node.classList.remove("tui-post-actions-bar"));
    post.replaceWith(nativeClone);
    const immediate = nativeClone.getBoundingClientRect();
    const immediateTop = immediate.top + globalThis.scrollY;
    await new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
    await new Promise((resolve) => globalThis.setTimeout(resolve, 40));
    const decorated = document.querySelector(".topic-post[data-post-number='30']");
    const after = decorated.getBoundingClientRect();
    return {
      enhanced: decorated.classList.contains("tui-transcript-post"),
      heightDrift: Math.max(Math.abs(before.height - immediate.height), Math.abs(before.height - after.height)),
      topDrift: Math.max(Math.abs(beforeTop - immediateTop), Math.abs(beforeTop - (after.top + globalThis.scrollY)))
    };
  });
  expect(virtualReplacement.enhanced).toBe(true);
  expect(virtualReplacement.heightDrift).toBeLessThanOrEqual(2);
  expect(virtualReplacement.topDrift).toBeLessThanOrEqual(2);
  await expect(page).toHaveScreenshot("topic-scroll-stable-ultrawide.png");
});

test("appearance palette previews Operator Amber at tablet width", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await loadFixture(page, "list.html", "/latest");
  await runCommand(page, "theme amber");
  await page.locator(".tui-status-theme").click();
  await expect(page.locator(".tui-palette")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-tui-profile", "operator-amber");
  await expect(page).toHaveScreenshot("palette-amber-tablet.png");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tui-status-theme")).toBeFocused();
});

test("mobile list keeps core metadata without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadFixture(page, "list.html", "/latest", { rows: 30 });
  await expect(page.locator(".tui-session-row")).toHaveCount(30);
  const nav = page.locator(".tui-nav");
  const navToggle = page.locator(".tui-nav-toggle");
  await expect(nav).toHaveAttribute("inert", "");
  await expect(nav).toHaveAttribute("aria-hidden", "true");
  await navToggle.click();
  await expect(nav).not.toHaveAttribute("inert", "");
  await expect(nav).not.toHaveAttribute("aria-hidden", "true");
  await expect(navToggle).toHaveAttribute("aria-expanded", "true");
  await expect(nav.locator(".tui-nav-link.is-active")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nav).toHaveAttribute("inert", "");
  await expect(navToggle).toHaveAttribute("aria-expanded", "false");
  await expect(navToggle).toBeFocused();
  await page.evaluate(() => {
    window.__tuiMobileTagClicks = 0;
    const list = document.querySelector(".topic-list-item .discourse-tags");
    for (const name of ["service", "ops", "guide"]) {
      const item = document.createElement("li");
      const tag = document.createElement("a");
      tag.className = "discourse-tag";
      tag.href = `/tag/${name}`;
      tag.textContent = name;
      tag.addEventListener("click", (event) => { event.preventDefault(); window.__tuiMobileTagClicks += 1; });
      item.appendChild(tag);
      list.appendChild(item);
    }
  });
  const firstRow = page.locator(".topic-list-item").first();
  await expect(firstRow.locator(".posters a").first()).toBeVisible();
  await expect(firstRow.locator(".badge-category")).toBeVisible();
  await expect(firstRow.locator(".discourse-tag").first()).toBeVisible();
  await expect(firstRow.locator(".tui-mobile-tags-toggle")).toHaveText("+4 tags");
  await expect(firstRow.locator(".discourse-tag").last()).toBeHidden();
  await firstRow.locator(".tui-mobile-tags-toggle").click();
  await expect(firstRow.locator(".discourse-tag").last()).toBeVisible();
  await firstRow.locator(".discourse-tag").last().click();
  await expect.poll(() => page.evaluate(() => window.__tuiMobileTagClicks)).toBe(1);
  await firstRow.locator(".tui-mobile-tags-toggle").click();
  const geometry = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(geometry.width).toBeLessThanOrEqual(geometry.viewport + 1);
  await expect(page).toHaveScreenshot("list-mobile-codex.png");
  await page.evaluate(() => {
    const body = document.querySelector(".topic-list-body");
    window.__tuiIncomingRow = body.querySelector(".topic-list-item").cloneNode(true);
    window.__tuiIncomingRow.classList.remove("tui-session-row", "tui-selected", "tui-new-session", "tui-mobile-tags-open");
    window.__tuiIncomingRow.removeAttribute("role");
    window.__tuiIncomingRow.removeAttribute("tabindex");
    delete window.__tuiIncomingRow.dataset.tuiSelectable;
    delete window.__tuiIncomingRow.dataset.tuiKey;
    window.__tuiIncomingRow.querySelectorAll("[data-linuxdo-tui-injected='true']").forEach((node) => node.remove());
    window.__tuiIncomingRow.querySelectorAll(".tui-mobile-overflow-tag").forEach((node) => node.classList.remove("tui-mobile-overflow-tag"));
    window.__tuiIncomingRow.querySelectorAll(".tui-mobile-overflow-item").forEach((node) => node.classList.remove("tui-mobile-overflow-item"));
    window.__tuiIncomingRow.dataset.topicId = "99999";
    window.__tuiIncomingRow.querySelector("a.title, a.raw-topic-link").href = "/t/incoming/99999";
    body.replaceChildren();
  });
  await expect(page.locator(".tui-list-empty")).toBeVisible();
  await page.evaluate(() => document.querySelector(".topic-list-body").setAttribute("aria-busy", "true"));
  await expect(page.locator(".tui-list-skeleton")).toHaveCount(6);
  await page.evaluate(() => {
    const body = document.querySelector(".topic-list-body");
    body.removeAttribute("aria-busy");
    body.appendChild(window.__tuiIncomingRow);
  });
  const incoming = page.locator(".topic-list-item[data-topic-id='99999']");
  await expect(incoming).toHaveClass(/tui-new-session/);
  await page.waitForTimeout(550);
  await expect(incoming).not.toHaveClass(/tui-new-session/);
});

test("selected post opens native composer and enters INSERT", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816", {
    beforeScript: (fixturePage) => fixturePage.evaluate(() => {
      window.__tuiPollClicks = 0;
      window.__tuiComplexNodes = {
        table: document.querySelector(".cooked table"),
        poll: document.querySelector(".cooked .poll"),
        frame: document.querySelector(".cooked iframe")
      };
      document.querySelector(".poll-option").addEventListener("click", () => { window.__tuiPollClicks += 1; });
    })
  });
  await expect(page.locator(".onebox")).toBeVisible();
  const image = page.locator("img[alt='TUI layout preview']");
  await expect(image).toBeVisible();
  await expect(page.locator(".cooked .md-table")).toBeVisible();
  await expect(page.locator(".cooked .poll")).toBeVisible();
  await expect(page.locator(".cooked iframe[title='Embedded TUI demo']")).toBeVisible();
  await expect(page.locator("#main-outlet .topic-navigation")).toBeHidden();
  await expect(page.locator(".tui-native-context-slot")).toHaveCount(0);
  await expect(page.locator(".post-notice.new-user")).toHaveClass(/tui-post-notice/);
  await expect(page.locator("[aria-label='帖子操作']")).toHaveCount(3);
  await expect(page.locator("[aria-label='帖子操作']").first()).toHaveClass(/tui-post-actions/);
  await expect(page.locator(".topic-list-body")).toHaveClass(/tui-related-topics/);
  await expect(page.locator(".more-topics__container .suggested-topics-title")).toHaveText("RELATED SESSIONS");
  const detailCompatibility = await page.evaluate(() => {
    const notices = [...document.querySelectorAll(".post-notice.new-user")];
    const actionWidths = [...document.querySelectorAll("[aria-label='帖子操作']")]
      .map((node) => node.getBoundingClientRect().width);
    const actionLayouts = [...document.querySelectorAll("[aria-label='帖子操作']")].map((node) => {
      const area = node.getBoundingClientRect();
      const nav = node.querySelector(".post-controls").getBoundingClientRect();
      const buttons = [...node.querySelectorAll(".post-controls button")].map((button) => button.getBoundingClientRect());
      return {
        areaHeight: area.height,
        navWidth: nav.width,
        areaWidth: area.width,
        buttonTopSpread: Math.max(...buttons.map((rect) => rect.top)) - Math.min(...buttons.map((rect) => rect.top)),
        buttonHeightSpread: Math.max(...buttons.map((rect) => rect.height)) - Math.min(...buttons.map((rect) => rect.height))
      };
    });
    const actionHosts = [...document.querySelectorAll("[aria-label='帖子操作']")]
      .map((node) => node.closest(".post__regular") || node.closest(".topic-body"))
      .map((node) => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return rect.width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      });
    const relatedCells = [...document.querySelector(".tui-related-topic-row").children]
      .map((node) => node.getBoundingClientRect());
    return {
      timelineDisplay: getComputedStyle(document.querySelector("#main-outlet .topic-navigation")).display,
      noticeWidths: notices.map((node) => node.getBoundingClientRect().width),
      noticeHosts: notices.map((node) => node.closest("article").getBoundingClientRect().width - 42),
      actionWidths,
      actionHosts,
      actionLayouts,
      relatedDisplay: getComputedStyle(document.querySelector(".tui-related-topic-row")).display,
      relatedCellsDoNotOverlap: relatedCells.every((rect, index) =>
        !relatedCells[index + 1] || rect.right <= relatedCells[index + 1].left + 1
      ),
      relatedTagIcon: getComputedStyle(document.querySelector(".tui-related-topic-row .tag-icon")).display,
      boostBackground: getComputedStyle(document.querySelector(".discourse-boosts__post-menu")).backgroundColor,
      boostPillRadius: getComputedStyle(document.querySelector(".discourse-boosts__list > *")).borderRadius,
      readerAvatar: (() => {
        const avatar = document.querySelector(".small-user-list-content img.avatar");
        const rect = avatar.getBoundingClientRect();
        return { width: rect.width, height: rect.height, radius: getComputedStyle(avatar).borderRadius };
      })()
    };
  });
  expect(detailCompatibility.timelineDisplay).toBe("none");
  detailCompatibility.noticeWidths.forEach((width, index) =>
    expect(Math.abs(width - detailCompatibility.noticeHosts[index])).toBeLessThanOrEqual(2)
  );
  detailCompatibility.actionWidths.forEach((width, index) =>
    expect(Math.abs(width - detailCompatibility.actionHosts[index])).toBeLessThanOrEqual(2)
  );
  detailCompatibility.actionLayouts.forEach((layout) => {
    expect(layout.navWidth).toBeGreaterThan(layout.areaWidth * 0.75);
    expect(layout.buttonTopSpread).toBeLessThanOrEqual(1);
    expect(layout.buttonHeightSpread).toBeLessThanOrEqual(1);
    expect(layout.areaHeight).toBeLessThanOrEqual(180);
  });
  expect(detailCompatibility.relatedDisplay).toBe("grid");
  expect(detailCompatibility.relatedCellsDoNotOverlap).toBe(true);
  expect(detailCompatibility.relatedTagIcon).toBe("none");
  expect(detailCompatibility.boostBackground).not.toBe("rgb(255, 255, 255)");
  expect(detailCompatibility.boostPillRadius).toBe("0px");
  expect(detailCompatibility.readerAvatar).toEqual({ width: 18, height: 18, radius: "0px" });
  expect(await page.evaluate(() => window.__tuiComplexNodes.table === document.querySelector(".cooked table")
    && window.__tuiComplexNodes.poll === document.querySelector(".cooked .poll")
    && window.__tuiComplexNodes.frame === document.querySelector(".cooked iframe"))).toBe(true);
  await page.locator(".poll-option").first().click();
  await expect.poll(() => page.evaluate(() => window.__tuiPollClicks)).toBe(1);
  await page.evaluate(() => document.activeElement?.blur?.());
  expect(await minimumOpaqueControlContrast(page, ".cooked .poll button")).toBeGreaterThanOrEqual(4.5);
  await expect(page.locator("#reply-control")).not.toHaveClass(/tui-composer/);
  const closedComposer = await page.locator("#reply-control").evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(closedComposer.height).toBeLessThanOrEqual(1);
  await expect(page.locator(".topic-post[data-post-number='1'] .cooked")).toHaveScreenshot("topic-complex-cooked-codex.png");
  await expect(page).toHaveScreenshot("topic-codex-desktop.png");
  await runCommand(page, "media focus");
  const mediaLine = page.locator(".tui-media-link").first();
  await expect(mediaLine).toBeVisible();
  expect(await image.evaluate((node) => node.previousElementSibling === document.querySelector(".tui-media-link"))).toBe(true);
  await expect.poll(() => image.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeLessThanOrEqual(0.08);
  await image.hover();
  await expect.poll(() => image.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);
  await page.mouse.move(0, 0);
  await expect.poll(() => image.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeLessThanOrEqual(0.08);
  await image.click();
  await expect(image).toBeFocused();
  await expect.poll(() => image.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);
  await runCommand(page, "media inline");
  await wireNativeComposer(page);
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.keyboard.press("Shift+R");
  await expect(page.locator("#reply-control")).toHaveClass(/tui-composer/);
  await expect(page.locator("html")).toHaveAttribute("data-tui-mode", "insert");
  await expect(page.locator(".d-editor-input")).toHaveValue("我补充一个 Tampermonkey 的实现思路：");
  await expect(page.locator("#main-outlet .topic-navigation")).toBeHidden();
  await expect(page.locator(".submit-panel button:not(.btn-primary)")).toBeVisible();
  await expect(page.locator(".submit-panel button.btn-primary")).toBeVisible();
  expect(await minimumOpaqueControlContrast(page,
    ".tui-composer .d-editor-button-bar button, .tui-composer .submit-panel button:not(.btn-primary)"
  )).toBeGreaterThanOrEqual(4.5);
  const composerLayout = await page.evaluate(() => {
    const composer = document.querySelector("#reply-control").getBoundingClientRect();
    const editor = document.querySelector(".d-editor-textarea-wrapper").getBoundingClientRect();
    const preview = document.querySelector(".d-editor-preview").getBoundingClientRect();
    const submit = document.querySelector(".submit-panel button.btn-primary").getBoundingClientRect();
    return {
      composerLeft: composer.left, composerRight: composer.right, composerWidth: composer.width,
      navRight: document.querySelector(".tui-nav").getBoundingClientRect().right,
      editorRight: editor.right, previewLeft: preview.left, submitBottom: submit.bottom,
      viewportWidth: window.innerWidth, viewportHeight: window.innerHeight
    };
  });
  expect(Math.abs(composerLayout.composerLeft - composerLayout.navRight)).toBeLessThanOrEqual(1);
  expect(composerLayout.composerRight).toBe(composerLayout.viewportWidth);
  expect(composerLayout.composerWidth).toBeGreaterThan(1600);
  expect(composerLayout.previewLeft).toBeGreaterThan(composerLayout.editorRight);
  expect(composerLayout.submitBottom).toBeLessThanOrEqual(composerLayout.viewportHeight - 36);
  await page.waitForTimeout(100);
  await expect(page).toHaveScreenshot("topic-insert-codex.png");
});

test("Paper TTY and Native content remain available", async ({ page }) => {
  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816");
  await runCommand(page, "theme paper");
  await expect(page.locator("html")).toHaveAttribute("data-tui-profile", "paper-tty");
  await runCommand(page, "native");
  await expect(page.locator("html")).toHaveAttribute("data-tui-content-mode", "native");
  await expect(page.locator(".topic-post")).toHaveCount(3);
  await expect(page.locator(".tui-transcript-post")).toHaveCount(0);
  await expect(page).toHaveScreenshot("topic-native-paper.png");
});

test("Paper TTY topic remains readable at tablet width", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816");
  await runCommand(page, "theme paper");
  await expect(page.locator("html")).toHaveAttribute("data-tui-profile", "paper-tty");
  await expect(page.locator(".tui-transcript-post .cooked")).toHaveCount(3);
  await expect(page.locator(".tui-conversation-rail")).toHaveText(["›", "├─", "└─"]);
  await page.locator(".tui-status-context").click();
  await expect(page.locator(".tui-context")).toHaveClass(/is-overlay-open/);
  await expect(page.locator("#main-outlet .topic-navigation")).toBeHidden();
  await expect(page).toHaveScreenshot("topic-paper-tablet.png");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tui-context")).not.toHaveClass(/is-overlay-open/);
  await expect(page.locator(".tui-status-context")).toBeFocused();
});

test("mobile Operator Amber composer keeps native editor and actions usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadFixture(page, "topic.html", "/t/tampermonkey-tui/42816");
  await runCommand(page, "theme amber");
  await page.locator(".tui-nav-toggle").click();
  await expect(page.locator(".tui-nav")).toHaveClass(/is-mobile-open/);
  await expect(page.locator(".tui-nav")).toHaveAttribute("aria-modal", "true");
  await page.locator(".tui-status-context").click();
  await expect(page.locator(".tui-nav")).not.toHaveClass(/is-mobile-open/);
  await expect(page.locator(".tui-nav")).toHaveAttribute("inert", "");
  await expect(page.locator(".tui-nav")).not.toHaveAttribute("aria-modal", "true");
  await expect(page.locator(".tui-context")).toHaveClass(/is-overlay-open/);
  await expect(page.locator(".tui-context")).toHaveAttribute("aria-modal", "true");
  const sheet = await page.locator(".tui-context").evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      left: rect.left, right: rect.right, bottom: rect.bottom,
      viewportWidth: window.innerWidth, viewportHeight: window.innerHeight
    };
  });
  expect(sheet.left).toBe(0);
  expect(sheet.right).toBe(sheet.viewportWidth);
  expect(sheet.bottom).toBeLessThanOrEqual(sheet.viewportHeight - 43);
  await page.keyboard.press("Tab");
  await expect(page.locator(".tui-context-close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".tui-status-context")).toBeFocused();
  await wireNativeComposer(page);
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.keyboard.press("Shift+R");
  await expect(page.locator("html")).toHaveAttribute("data-tui-mode", "insert");
  await expect(page.locator(".d-editor-input")).toBeVisible();
  await expect(page.locator(".submit-panel button.btn-primary")).toBeVisible();
  expect(await minimumOpaqueControlContrast(page,
    ".tui-composer .d-editor-button-bar button, .tui-composer .submit-panel button:not(.btn-primary)"
  )).toBeGreaterThanOrEqual(4.5);
  const geometry = await page.evaluate(() => {
    const composer = document.querySelector("#reply-control").getBoundingClientRect();
    const editor = document.querySelector(".d-editor-textarea-wrapper").getBoundingClientRect();
    const preview = document.querySelector(".d-editor-preview").getBoundingClientRect();
    const toolbar = document.querySelector(".d-editor-button-bar").getBoundingClientRect();
    const cancel = document.querySelector(".submit-panel button:not(.btn-primary)").getBoundingClientRect();
    const submit = document.querySelector(".submit-panel button.btn-primary").getBoundingClientRect();
    return {
      width: document.documentElement.scrollWidth, viewport: window.innerWidth,
      composerLeft: composer.left, composerRight: composer.right, composerBottom: composer.bottom,
      editorBottom: editor.bottom, previewTop: preview.top, previewBottom: preview.bottom,
      toolbarTop: toolbar.top, toolbarBottom: toolbar.bottom,
      cancelTop: cancel.top, cancelBottom: cancel.bottom, submitTop: submit.top, submitBottom: submit.bottom,
      cancelHeight: cancel.height, submitHeight: submit.height, viewportHeight: window.innerHeight
    };
  });
  expect(geometry.width).toBeLessThanOrEqual(geometry.viewport + 1);
  expect(geometry.composerLeft).toBe(0);
  expect(geometry.composerRight).toBe(geometry.viewport);
  expect(geometry.composerBottom).toBeLessThanOrEqual(geometry.viewportHeight - 44);
  expect(geometry.previewTop).toBeGreaterThanOrEqual(geometry.editorBottom);
  expect(geometry.toolbarTop).toBeGreaterThanOrEqual(0);
  expect(geometry.toolbarBottom).toBeLessThanOrEqual(geometry.composerBottom);
  expect(geometry.cancelBottom).toBeLessThanOrEqual(geometry.composerBottom);
  expect(geometry.submitBottom).toBeLessThanOrEqual(geometry.composerBottom);
  expect(geometry.cancelHeight).toBeGreaterThanOrEqual(44);
  expect(geometry.submitHeight).toBeGreaterThanOrEqual(44);
  await expect(page).toHaveScreenshot("topic-mobile-insert-amber.png");
});

test("logged-out native header controls remain available", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loadFixture(page, "list.html", "/latest", {
    beforeScript: (fixturePage) => fixturePage.evaluate(() => {
      document.querySelector(".d-header .panel").innerHTML = `<button class="login-button">Log In</button><button class="sign-up-button">Sign Up</button>`;
    })
  });
  await expect(page.locator(".tui-native-actions .login-button")).toBeVisible();
  await expect(page.locator(".tui-native-actions .sign-up-button")).toBeVisible();
  await expect(page).toHaveScreenshot("list-logged-out-codex.png");
});

test("a list enhancement fault leaves native rows usable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loadFixture(page, "list.html", "/latest", {
    beforeScript: (fixturePage) => fixturePage.evaluate(() => {
      const row = document.querySelector(".topic-list-item");
      const nativeQuery = row.querySelector.bind(row);
      row.querySelector = (selector) => {
        if (selector === "a.title, a.raw-topic-link") throw new Error("fixture row redraw fault");
        return nativeQuery(selector);
      };
    })
  });
  await expect(page.locator(".topic-list-item")).toHaveCount(8);
  await expect(page.locator(".tui-session-row")).toHaveCount(0);
  await expect(page.locator(".tui-status-message")).toContainText("native content restored");
  expect(await minimumOpaqueControlContrast(page, ".d-header .panel button, #create-topic")).toBeGreaterThanOrEqual(4.5);
  await expect(page).toHaveScreenshot("list-module-fallback-codex.png");
});

test("Native fallback restores an undecorated Codex topic list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loadFixture(page, "list.html", "/latest", { rows: 30 });
  await runCommand(page, "native");
  await expect(page.locator("html")).toHaveAttribute("data-tui-content-mode", "native");
  await expect(page.locator("html")).not.toHaveClass(/linuxdo-tui-booting/);
  await expect(page.locator(".topic-list-item")).toHaveCount(30);
  await expect(page.locator(".tui-session-row")).toHaveCount(0);
  expect(await minimumOpaqueControlContrast(page, ".d-header .panel button, #create-topic")).toBeGreaterThanOrEqual(4.5);
  await expect(page).toHaveScreenshot("list-native-codex.png");
});
