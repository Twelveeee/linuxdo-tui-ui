import { isVisible } from "../core/utils.js";

export class ComposerModule {
  constructor({ adapter, documentRef = document, windowRef = window, onModeChange, getReturnFocus } = {}) {
    this.adapter = adapter;
    this.document = documentRef;
    this.window = windowRef;
    this.onModeChange = onModeChange;
    this.getReturnFocus = getReturnFocus;
    this.composer = null;
    this.open = false;
    this.returnFocus = null;
  }

  isComposerOpen(composer) {
    if (!composer || composer.classList.contains("closed") || composer.getAttribute("aria-hidden") === "true") return false;
    return isVisible(composer, this.window);
  }

  update() {
    const composer = this.adapter.getComposer();
    const open = this.isComposerOpen(composer);
    if (this.composer && this.composer !== composer) this.composer.classList.remove("tui-composer");
    this.composer = composer;
    composer?.classList.toggle("tui-composer", open);
    this.document.documentElement.classList.toggle("tui-composer-open", open);
    this.document.body?.classList.toggle("tui-composer-open", open);
    if (open && !this.open) {
      this.open = true;
      const active = this.document.activeElement;
      this.returnFocus = active && active !== this.document.body && active !== this.document.documentElement
        && !active.closest?.("#reply-control, .composer-container, .composer-popup")
        ? active
        : this.getReturnFocus?.();
      this.onModeChange?.("insert", "reply editor active · Esc normal · mouse enabled");
      this.window.setTimeout(() => this.adapter.getComposerInput(composer)?.focus(), 0);
    } else if (!open && this.open) {
      this.open = false;
      this.onModeChange?.("normal");
      const returnFocus = this.returnFocus;
      this.returnFocus = null;
      if (returnFocus?.isConnected) {
        this.window.setTimeout(() => returnFocus.focus?.({ preventScroll: true }), 0);
      }
    }
  }

  destroy() {
    this.composer?.classList.remove("tui-composer");
    this.document.documentElement.classList.remove("tui-composer-open");
    this.document.body?.classList.remove("tui-composer-open");
    this.composer = null;
    this.open = false;
    this.returnFocus = null;
  }
}
