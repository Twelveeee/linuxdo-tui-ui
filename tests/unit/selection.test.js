import { beforeEach, describe, expect, it, vi } from "vitest";
import { SelectionManager } from "../../src/core/selection-manager.js";

describe("SelectionManager", () => {
  beforeEach(() => {
    document.body.innerHTML = [1, 2, 3].map((number) =>
      `<div data-tui-selectable="true" data-tui-key="topic:${number}"><a href="/t/${number}">${number}</a></div>`
    ).join("");
    for (const item of document.querySelectorAll("[data-tui-selectable]")) {
      item.scrollIntoView = vi.fn();
      item.getBoundingClientRect = () => ({ top: Number(item.dataset.tuiKey.at(-1)) * 50, bottom: Number(item.dataset.tuiKey.at(-1)) * 50 + 40 });
    }
  });

  it("moves, clamps, and restores selection by stable key", () => {
    const boundary = vi.fn();
    const manager = new SelectionManager({ documentRef: document, windowRef: window, onBoundary: boundary });
    expect(manager.refresh().dataset.tuiKey).toBe("topic:1");
    expect(manager.move(1).dataset.tuiKey).toBe("topic:2");
    manager.last();
    manager.move(1);
    expect(boundary).toHaveBeenCalledWith("end");
    expect(document.querySelectorAll(".tui-selected")).toHaveLength(1);
  });

  it("syncs keyboard selection from mouse targets", () => {
    const manager = new SelectionManager({ documentRef: document, windowRef: window });
    manager.refresh();
    manager.syncFromPointer(document.querySelector("[data-tui-key='topic:3'] a"));
    expect(manager.activeKey).toBe("topic:3");
  });

  it("does not re-emit or scroll when refresh keeps the same selection", () => {
    const onChange = vi.fn();
    const manager = new SelectionManager({ documentRef: document, windowRef: window, onChange });
    const selected = manager.refresh();
    manager.refresh();
    manager.select(selected);
    expect(onChange).toHaveBeenCalledOnce();
    expect(selected.scrollIntoView).not.toHaveBeenCalled();
  });
});
