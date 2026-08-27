import { beforeEach, describe, expect, it, vi } from "vitest";
import { InputRouter } from "../../src/core/input-router.js";

function press(target, key, options = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event);
  return event;
}

describe("InputRouter", () => {
  beforeEach(() => { document.body.innerHTML = `<div id="page">page</div><textarea id="editor"></textarea>`; });

  it("routes Vim keys only outside editable controls", () => {
    const next = vi.fn();
    const command = vi.fn();
    const search = vi.fn();
    const router = new InputRouter({ documentRef: document, windowRef: window, actions: { next, command, search }, getContentMode: () => "tui" });
    router.start();
    press(document.querySelector("#page"), "j");
    press(document.querySelector("#editor"), "j");
    expect(press(document.querySelector("#page"), "/").defaultPrevented).toBe(true);
    expect(next).toHaveBeenCalledOnce();
    expect(command).toHaveBeenCalledOnce();
    expect(search).not.toHaveBeenCalled();
    router.stop();
  });

  it("ignores IME composition and disables navigation in Native mode", () => {
    const next = vi.fn();
    const command = vi.fn();
    const router = new InputRouter({ documentRef: document, windowRef: window, actions: { next, command }, getContentMode: () => "native" });
    router.start();
    press(document.body, "j", { isComposing: true });
    press(document.body, "j");
    press(document.body, "/");
    expect(next).not.toHaveBeenCalled();
    expect(command).toHaveBeenCalledOnce();
    router.stop();
  });

  it("preserves native controls, plaintext editors, open layers, and browser Ctrl shortcuts", () => {
    document.body.innerHTML = `<button id="search">search</button><div id="plain" contenteditable="plaintext-only"></div>`;
    const next = vi.fn();
    const open = vi.fn();
    const replyTopic = vi.fn();
    const router = new InputRouter({
      documentRef: document, windowRef: window,
      actions: { next, open, replyTopic }, getContentMode: () => "tui"
    });
    router.start();

    expect(press(document.querySelector("#search"), "Enter").defaultPrevented).toBe(false);
    expect(press(document.querySelector("#plain"), "j").defaultPrevented).toBe(false);
    expect(press(document.body, "r", { ctrlKey: true }).defaultPrevented).toBe(false);
    document.body.insertAdjacentHTML("beforeend", `<div role="dialog">dialog</div>`);
    expect(press(document.body, "j").defaultPrevented).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(replyTopic).not.toHaveBeenCalled();
    router.stop();
  });

  it("resumes Vim navigation from TUI shell controls without stealing Enter", () => {
    document.body.innerHTML = `<div class="tui-shell"><button class="tui-status-context">context</button></div>`;
    const next = vi.fn();
    const open = vi.fn();
    const button = document.querySelector("button");
    const router = new InputRouter({
      documentRef: document, windowRef: window, actions: { next, open }, getContentMode: () => "tui"
    });
    router.start();
    expect(press(button, "j").defaultPrevented).toBe(true);
    expect(press(button, "Enter").defaultPrevented).toBe(false);
    expect(next).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    router.stop();
  });

  it("uses arrow keys for selection even when the native update link has focus", () => {
    document.body.innerHTML = `<a class="alert alert-info clickable" href="">updates</a>`;
    const next = vi.fn();
    const open = vi.fn();
    const link = document.querySelector("a");
    const router = new InputRouter({
      documentRef: document, windowRef: window, actions: { next, open }, getContentMode: () => "tui"
    });
    router.start();

    expect(press(link, "ArrowDown").defaultPrevented).toBe(true);
    expect(next).toHaveBeenCalledOnce();
    expect(press(link, "Enter").defaultPrevented).toBe(false);
    expect(open).not.toHaveBeenCalled();
    router.stop();
  });

  it("does not steal Ctrl+Shift browser shortcuts and cancels an interrupted gg sequence", () => {
    const first = vi.fn();
    const next = vi.fn();
    const halfDown = vi.fn();
    const router = new InputRouter({
      documentRef: document, windowRef: window,
      actions: { first, next, halfDown }, getContentMode: () => "tui"
    });
    router.start();

    expect(press(document.body, "D", { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(halfDown).not.toHaveBeenCalled();
    expect(press(document.body, "d", { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(halfDown).toHaveBeenCalledOnce();

    press(document.body, "g");
    press(document.body, "j");
    press(document.body, "g");
    expect(next).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    press(document.body, "g");
    expect(first).toHaveBeenCalledOnce();
    router.stop();
  });
});
