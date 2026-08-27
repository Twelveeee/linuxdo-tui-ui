import { createElement } from "../core/utils.js";

export class CommandLine {
  constructor({ documentRef = document, registry, onOpen, onClose, onResult } = {}) {
    this.document = documentRef;
    this.registry = registry;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onResult = onResult;
    this.history = [];
    this.historyIndex = 0;
    this.suggestionIndex = 0;
    this.root = null;
    this.input = null;
    this.menu = null;
    this.previousFocus = null;
  }

  mount(parent) {
    if (this.root) return this.root;
    this.input = createElement(this.document, "input", {
      className: "tui-command-input",
      attributes: {
        type: "text", autocomplete: "off", spellcheck: "false", role: "combobox",
        "aria-label": "TUI command", "aria-autocomplete": "list",
        "aria-controls": "linuxdo-tui-command-completions", "aria-expanded": "false"
      }
    });
    this.menu = createElement(this.document, "div", {
      className: "tui-command-completions", attributes: {
        id: "linuxdo-tui-command-completions", role: "listbox", "aria-label": "Command completions"
      }
    });
    this.root = createElement(this.document, "div", { className: "tui-command", attributes: { hidden: "" } }, [
      this.menu,
      createElement(this.document, "div", { className: "tui-command-row" }, [
        createElement(this.document, "span", { className: "tui-mode-chip", text: "COMMAND" }),
        this.input,
        createElement(this.document, "span", { className: "tui-command-hints", text: "[↑↓] select  [Enter] run  [Tab] complete  [Esc] cancel" })
      ])
    ]);
    parent.appendChild(this.root);
    this.input.addEventListener("input", () => { this.suggestionIndex = 0; this.renderSuggestions(); });
    this.input.addEventListener("keydown", (event) => this.handleKeydown(event));
    this.menu.addEventListener("mousedown", (event) => {
      const item = event.target.closest?.("[data-command]");
      if (!item) return;
      event.preventDefault();
      this.input.value = `/${item.dataset.command}`;
      this.suggestionIndex = this.registry.suggestions(this.input.value)
        .findIndex((command) => command.name === item.dataset.command);
      if (this.suggestionIndex < 0) this.suggestionIndex = 0;
      this.renderSuggestions();
      this.input.focus();
    });
    return this.root;
  }

  open(initial = "/") {
    if (!this.root) return;
    const active = this.document.activeElement;
    if (active && active !== this.document.body && !active.closest?.(".tui-command")) this.previousFocus = active;
    this.root.hidden = false;
    this.input.value = /^[:/]/.test(initial) ? initial : `/${initial}`;
    this.historyIndex = this.history.length;
    this.suggestionIndex = 0;
    this.renderSuggestions();
    this.input.focus();
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
    this.onOpen?.();
  }

  close({ restoreFocus = true } = {}) {
    if (!this.root || this.root.hidden) return;
    const previousFocus = this.previousFocus;
    this.previousFocus = null;
    this.root.hidden = true;
    this.input.value = "";
    this.input.setAttribute("aria-expanded", "false");
    this.input.removeAttribute("aria-activedescendant");
    this.menu.replaceChildren();
    this.onClose?.({ restoreFocus });
    if (restoreFocus && previousFocus?.isConnected) this.document.defaultView?.setTimeout(() => previousFocus.focus?.(), 0);
  }

  handleKeydown(event) {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      this.completeSuggestion();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      if (event.ctrlKey) this.navigateHistory(delta);
      else this.navigateSuggestions(delta);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const line = this.lineForSuggestion().trim();
      this.input.value = line;
      if (line && this.history.at(-1) !== line) this.history.push(line);
      this.history = this.history.slice(-20);
      this.historyIndex = this.history.length;
      const result = this.registry.execute(line);
      this.onResult?.(result);
      if (result?.keepOpen) this.renderSuggestions();
      else this.close({ restoreFocus: false });
    }
  }

  navigateHistory(delta) {
    if (!this.history.length) return;
    this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + delta));
    this.input.value = this.history[this.historyIndex] || "/";
    this.suggestionIndex = 0;
    this.renderSuggestions();
  }

  navigateSuggestions(delta) {
    const suggestions = this.registry.suggestions(this.input.value);
    if (!suggestions.length) return;
    this.suggestionIndex = (this.suggestionIndex + delta + suggestions.length) % suggestions.length;
    this.renderSuggestions();
    this.menu.querySelector(".tui-completion.is-active")?.scrollIntoView?.({ block: "nearest" });
  }

  lineForSuggestion() {
    const suggestion = this.registry.suggestions(this.input.value)[this.suggestionIndex];
    if (!suggestion) return this.input.value;
    const source = this.input.value.trim();
    const prefix = source.startsWith(":") ? ":" : "/";
    const body = source.replace(/^[:/]/, "").trimStart();
    const separator = body.search(/\s/);
    const rawArgs = separator < 0 ? "" : body.slice(separator).trim();
    return `${prefix}${suggestion.name}${rawArgs ? ` ${rawArgs}` : ""}`;
  }

  completeSuggestion() {
    const line = this.lineForSuggestion();
    if (line === this.input.value) return;
    this.input.value = line;
    this.suggestionIndex = 0;
    this.renderSuggestions();
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  renderSuggestions() {
    const suggestions = this.registry.suggestions(this.input.value);
    this.suggestionIndex = Math.min(this.suggestionIndex, Math.max(0, suggestions.length - 1));
    this.menu.replaceChildren(...suggestions.map((command, index) => createElement(this.document, "button", {
      className: `tui-completion${index === this.suggestionIndex ? " is-active" : ""}`,
      attributes: {
        id: `linuxdo-tui-command-${command.name}`, type: "button", role: "option",
        "aria-selected": index === this.suggestionIndex ? "true" : "false"
      },
      dataset: { command: command.name }
    }, [
      createElement(this.document, "span", { text: command.name }),
      createElement(this.document, "span", { text: command.description })
    ])));
    this.menu.hidden = !suggestions.length;
    this.input.setAttribute("aria-expanded", suggestions.length ? "true" : "false");
    const active = suggestions[this.suggestionIndex];
    if (active) this.input.setAttribute("aria-activedescendant", `linuxdo-tui-command-${active.name}`);
    else this.input.removeAttribute("aria-activedescendant");
  }

  destroy() {
    this.root?.remove();
    this.root = this.input = this.menu = null;
    this.previousFocus = null;
  }
}
