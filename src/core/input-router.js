import { isEditable, isModalContext, isNativeControl } from "./utils.js";

export const INTERACTION_MODE = Object.freeze({ normal: "normal", command: "command", insert: "insert" });
const SHELL_SHORTCUT_KEYS = new Set([
  ":", "?", "/", "j", "k", "g", "G", "r", "R", "ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"
]);
const SELECTION_SHORTCUT_KEYS = new Set([
  "j", "k", "g", "G", "ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"
]);

export class InputRouter {
  constructor({ documentRef = document, windowRef = window, actions, getContentMode, onModeChange } = {}) {
    this.document = documentRef;
    this.window = windowRef;
    this.actions = actions;
    this.getContentMode = getContentMode;
    this.onModeChange = onModeChange;
    this.mode = INTERACTION_MODE.normal;
    this.composing = false;
    this.gPendingUntil = 0;
    this.abortController = null;
  }

  start() {
    if (this.abortController) return;
    this.abortController = new AbortController();
    const signal = this.abortController.signal;
    this.document.addEventListener("keydown", (event) => this.handleKeydown(event), { signal });
    this.document.addEventListener("compositionstart", () => { this.composing = true; }, { signal });
    this.document.addEventListener("compositionend", () => { this.composing = false; }, { signal });
    this.document.addEventListener("focusin", (event) => this.handleFocus(event.target), { signal });
    this.document.addEventListener("focusout", () => this.window.setTimeout(() => this.handleFocus(this.document.activeElement), 0), { signal });
  }

  setMode(mode) {
    if (!Object.values(INTERACTION_MODE).includes(mode) || mode === this.mode) return;
    this.mode = mode;
    this.onModeChange?.(mode);
  }

  handleFocus(target) {
    if (this.mode === INTERACTION_MODE.command && target?.closest?.(".tui-command")) return;
    this.setMode(isEditable(target) ? INTERACTION_MODE.insert : INTERACTION_MODE.normal);
  }

  handleKeydown(event) {
    if (event.defaultPrevented || event.isComposing || this.composing) return;
    if (event.metaKey || event.altKey) return;
    if (event.ctrlKey && (event.shiftKey || !["d", "u"].includes(event.key.toLowerCase()))) return;
    if (this.mode === INTERACTION_MODE.command) return;
    if (isEditable(event.target)) {
      this.setMode(INTERACTION_MODE.insert);
      return;
    }
    if (isModalContext(event.target, this.document, this.window)) return;
    const ownShellShortcut = Boolean(
      event.target?.closest?.(".tui-shell")
      && !event.target.closest?.(".tui-native-actions")
      && (SHELL_SHORTCUT_KEYS.has(event.key) || (event.ctrlKey && ["d", "u"].includes(event.key.toLowerCase())))
    );
    const selectionShortcut = SELECTION_SHORTCUT_KEYS.has(event.key)
      || (event.ctrlKey && ["d", "u"].includes(event.key.toLowerCase()));
    if (isNativeControl(event.target) && !ownShellShortcut && !selectionShortcut) return;
    if (this.mode === INTERACTION_MODE.insert) this.setMode(INTERACTION_MODE.normal);
    if (event.key !== "g") this.gPendingUntil = 0;

    if (event.key === "/" || event.key === ":") return this.run(event, "command");
    if (event.key === "?") return this.run(event, "help");
    if (this.getContentMode?.() === "native") return;
    if (event.key === "j" || event.key === "ArrowDown") return this.run(event, "next");
    if (event.key === "k" || event.key === "ArrowUp") return this.run(event, "previous");
    if (event.key === "Home") return this.run(event, "first");
    if (event.key === "End" || event.key === "G") return this.run(event, "last");
    if (event.key === "PageDown") return this.run(event, "pageDown");
    if (event.key === "PageUp") return this.run(event, "pageUp");
    if (event.ctrlKey && event.key.toLowerCase() === "d") return this.run(event, "halfDown");
    if (event.ctrlKey && event.key.toLowerCase() === "u") return this.run(event, "halfUp");
    if (event.key === "Enter") return this.run(event, "open");
    if (event.key === "r") return this.run(event, "replyTopic");
    if (event.key === "R") return this.run(event, "replySelected");
    if (event.key === "Escape") return this.run(event, "escape");
    if (event.key === "g") {
      const now = Date.now();
      if (now <= this.gPendingUntil) {
        this.gPendingUntil = 0;
        return this.run(event, "first");
      }
      this.gPendingUntil = now + 700;
    }
  }

  run(event, action) {
    const handler = this.actions?.[action];
    if (!handler) return;
    const handled = handler(event);
    if (handled !== false) event.preventDefault();
  }

  stop() {
    this.abortController?.abort();
    this.abortController = null;
    this.mode = INTERACTION_MODE.normal;
  }
}
