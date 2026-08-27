import { describe, expect, it, vi } from "vitest";
import { createDefaultCommands } from "../../src/shell/command-registry.js";
import { CommandLine } from "../../src/shell/command-line.js";

function key(target, value, options = {}) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...options }));
}

describe("CommandLine", () => {
  it("uses arrows for suggestions and Enter runs the selected command", () => {
    const refresh = vi.fn(() => ({ status: "pending", message: "merging" }));
    const context = {
      navigator: { go: vi.fn(() => ({ status: "success" })), tag: vi.fn(), back: vi.fn(), forward: vi.fn() },
      open: vi.fn(), search: vi.fn(), refresh, reply: vi.fn(), theme: vi.fn(), preference: vi.fn(), help: vi.fn()
    };
    const commandLine = new CommandLine({
      registry: createDefaultCommands(() => context),
      documentRef: document
    });
    commandLine.mount(document.body);

    commandLine.open("/re");
    expect(commandLine.input.getAttribute("aria-activedescendant")).toBe("linuxdo-tui-command-refresh");
    key(commandLine.input, "ArrowDown");
    expect(commandLine.input.getAttribute("aria-activedescendant")).toBe("linuxdo-tui-command-reply");
    key(commandLine.input, "ArrowUp");
    expect(commandLine.input.getAttribute("aria-activedescendant")).toBe("linuxdo-tui-command-refresh");
    key(commandLine.input, "Enter");
    expect(refresh).toHaveBeenCalledOnce();
    expect(commandLine.root.hidden).toBe(true);
  });

  it("keeps bounded history on Ctrl+Arrow without taking over palette arrows", () => {
    const context = {
      navigator: { go: vi.fn(() => ({ status: "success" })), tag: vi.fn(), back: vi.fn(), forward: vi.fn() },
      open: vi.fn(), search: vi.fn(), refresh: vi.fn(), reply: vi.fn(), theme: vi.fn(), preference: vi.fn(), help: vi.fn()
    };
    const commandLine = new CommandLine({ registry: createDefaultCommands(() => context), documentRef: document });
    commandLine.mount(document.body);
    commandLine.open("/latest"); key(commandLine.input, "Enter");
    commandLine.open("/hot"); key(commandLine.input, "Enter");
    commandLine.open();
    key(commandLine.input, "ArrowUp", { ctrlKey: true });
    expect(commandLine.input.value).toBe("/hot");
    key(commandLine.input, "ArrowUp", { ctrlKey: true });
    expect(commandLine.input.value).toBe("/latest");
    key(commandLine.input, "ArrowDown", { ctrlKey: true });
    expect(commandLine.input.value).toBe("/hot");
    key(commandLine.input, "ArrowDown", { ctrlKey: true });
    expect(commandLine.input.value).toBe("/");
  });

  it("returns focus to the control that opened command mode", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();
    const commandLine = new CommandLine({
      registry: createDefaultCommands(() => ({ navigator: {}, open() {}, search() {}, refresh() {}, reply() {}, theme() {}, preference() {}, help() {} })),
      documentRef: document
    });
    commandLine.mount(document.body);
    commandLine.open();
    key(commandLine.input, "Escape");
    return new Promise((resolve) => window.setTimeout(resolve, 0)).then(() => {
      expect(document.activeElement).toBe(trigger);
      commandLine.destroy();
    });
  });
});
