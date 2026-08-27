import { createElement } from "../core/utils.js";
import { PROFILE_OPTIONS } from "../theme/profiles.js";
import { CommandLine } from "./command-line.js";

const NAV_ITEMS = Object.freeze([
  ["latest", "/latest"], ["hot", "/hot"], ["new", "/new"],
  ["unread", "/unread"], ["categories", "/categories"]
]);

const HELP_ROWS = Object.freeze([
  ["j / k · ↑ / ↓", "select previous or next item"],
  ["gg / G", "first or last loaded item"],
  ["PgUp / PgDn", "move one viewport"],
  ["Ctrl+u / Ctrl+d", "move half a viewport"],
  ["Enter", "open selected topic"],
  ["r / R", "reply to topic / selected post"],
  ["/", "open command line"],
  ["Esc", "close current layer"]
]);

function navLink(documentRef, label, href) {
  return createElement(documentRef, "a", {
    className: "tui-nav-link", text: label, attributes: { href }, dataset: { tuiNav: label }
  });
}

export class Shell {
  constructor({ adapter, ledger, store, themeManager, registry, documentRef = document, windowRef = window,
    onModeChange, onPreference, onNavToggle, onContextToggle } = {}) {
    this.adapter = adapter;
    this.ledger = ledger;
    this.store = store;
    this.themeManager = themeManager;
    this.registry = registry;
    this.document = documentRef;
    this.window = windowRef;
    this.onModeChange = onModeChange;
    this.onPreference = onPreference;
    this.onNavToggle = onNavToggle;
    this.onContextToggle = onContextToggle;
    this.root = null;
    this.topbar = null;
    this.nav = null;
    this.navToggle = null;
    this.navReturnFocus = null;
    this.currentContentMode = "tui";
    this.context = null;
    this.contextBody = null;
    this.contextBackdrop = null;
    this.contextButton = null;
    this.contextClose = null;
    this.contextReturnFocus = null;
    this.status = null;
    this.modeChip = null;
    this.path = null;
    this.statusText = null;
    this.themeButton = null;
    this.nativeSlot = null;
    this.palette = null;
    this.helpOverlay = null;
    this.paletteReturnFocus = null;
    this.helpReturnFocus = null;
    this.nativePanel = null;
    this.nativeCreate = null;
    this.commandLine = new CommandLine({
      documentRef,
      registry,
      onOpen: () => this.onModeChange?.("command"),
      onClose: () => this.onModeChange?.("normal"),
      onResult: (result) => this.showStatus(result?.message, result?.status)
    });
    this.abortController = null;
    this.statusTimer = 0;
    this.contextSignature = "";
  }

  mount() {
    if (this.root || !this.document.body) return;
    this.topbar = this.makeTopbar();
    this.nav = this.makeNav();
    this.context = createElement(this.document, "aside", {
      className: "tui-context", attributes: { "aria-label": "Topic context", tabindex: "-1" }
    }, [
      createElement(this.document, "div", { className: "tui-pane-heading tui-context-heading" }, [
        createElement(this.document, "span", { text: "CONTEXT" }),
        this.contextClose = createElement(this.document, "button", {
          className: "tui-context-close", text: "[ close ]",
          attributes: { type: "button", "aria-label": "Close topic context" },
          dataset: { tuiShellAction: "close-context" }
        })
      ]),
      this.contextBody = createElement(this.document, "div", { className: "tui-context-body" })
    ]);
    this.contextBackdrop = createElement(this.document, "div", {
      className: "tui-context-backdrop", attributes: { hidden: "" }
    });
    this.status = this.makeStatus();
    this.root = createElement(this.document, "div", { className: "tui-shell" }, [
      this.topbar, this.nav, this.contextBackdrop, this.context, this.status
    ]);
    this.document.body.appendChild(this.root);
    this.commandLine.mount(this.document.body);
    this.abortController = new AbortController();
    this.bindEvents(this.abortController.signal);
    this.syncNativeControls();
    this.syncNavAccessibility();
  }

  makeTopbar() {
    this.nativeSlot = createElement(this.document, "div", { className: "tui-native-actions" });
    return createElement(this.document, "header", { className: "tui-topbar" }, [
      createElement(this.document, "a", {
        className: "tui-brand", text: ">_ linux.do", attributes: { href: "/", "aria-label": "Linux DO home" }
      }),
      createElement(this.document, "span", { className: "tui-top-path", text: "/ latest" }),
      createElement(this.document, "nav", { className: "tui-top-tabs", attributes: { "aria-label": "Topic filters" } },
        NAV_ITEMS.slice(0, 3).map(([label, href]) => navLink(this.document, label, href))),
      this.navToggle = createElement(this.document, "button", {
        className: "tui-nav-toggle", text: "[ nav ]", attributes: {
          type: "button", "aria-label": "Toggle navigation", "aria-controls": "linuxdo-tui-navigation",
          "aria-expanded": "false"
        },
        dataset: { tuiShellAction: "collapse" }
      }),
      createElement(this.document, "button", {
        className: "tui-command-button", text: "/ command", attributes: { type: "button", "aria-label": "Open command line" },
        dataset: { tuiShellAction: "command" }
      }),
      this.nativeSlot
    ]);
  }

  makeNav() {
    const primary = NAV_ITEMS.map(([label, href]) => navLink(this.document, label, href));
    const workspace = [
      navLink(this.document, "saved", "/my/activity/bookmarks"),
      navLink(this.document, "drafts", "/my/activity/drafts"),
      navLink(this.document, "profile", "/my/preferences/account")
    ];
    return createElement(this.document, "aside", {
      className: "tui-nav", attributes: { id: "linuxdo-tui-navigation", "aria-label": "TUI navigation" }
    }, [
      createElement(this.document, "div", { className: "tui-pane-heading", text: "NAVIGATION" }),
      createElement(this.document, "nav", { className: "tui-nav-group" }, primary),
      createElement(this.document, "div", { className: "tui-pane-heading tui-workspace-heading", text: "WORKSPACE" }),
      createElement(this.document, "nav", { className: "tui-nav-group" }, workspace),
      createElement(this.document, "div", { className: "tui-nav-footer" }, [
        createElement(this.document, "button", {
          className: "tui-theme-trigger", text: "theme: codex", attributes: { type: "button" },
          dataset: { tuiShellAction: "palette" }
        }),
        createElement(this.document, "button", {
          className: "tui-nav-collapse", text: "[ collapse ]", attributes: { type: "button" },
          dataset: { tuiShellAction: "collapse" }
        })
      ])
    ]);
  }

  makeStatus() {
    this.modeChip = createElement(this.document, "button", {
      className: "tui-mode-chip", text: "NORMAL", attributes: { type: "button", "aria-label": "Open command line" },
      dataset: { tuiShellAction: "command" }
    });
    this.path = createElement(this.document, "span", { className: "tui-status-path", text: "~/linux.do/latest" });
    this.statusText = createElement(this.document, "span", {
      className: "tui-status-message", text: "j/k move · Enter open · / command · mouse enabled",
      attributes: { "aria-live": "polite" }
    });
    this.themeButton = createElement(this.document, "button", {
      className: "tui-status-theme", text: "codex-mono", attributes: { type: "button" },
      dataset: { tuiShellAction: "palette" }
    });
    this.contextButton = createElement(this.document, "button", {
      className: "tui-status-context", text: "context",
      attributes: { type: "button", "aria-label": "Open topic context", "aria-expanded": "false" },
      dataset: { tuiShellAction: "context" }
    });
    return createElement(this.document, "footer", { className: "tui-status" }, [
      this.modeChip, this.path, this.statusText, this.contextButton, this.themeButton
    ]);
  }

  bindEvents(signal) {
    this.document.addEventListener("click", (event) => {
      const action = event.target.closest?.("[data-tui-shell-action]")?.dataset.tuiShellAction;
      if (action === "command") this.commandLine.open();
      if (action === "palette") this.openPalette();
      if (action === "context") { this.toggleContextOverlay(); return; }
      if (action === "close-context") { this.closeContextOverlay(); return; }
      if (action === "collapse") {
        if ((this.window.innerWidth || 1440) < 1180) {
          if (this.isNavDrawerOpen()) this.closeNavDrawer();
          else this.openNavDrawer(event.target.closest?.("[data-tui-shell-action='collapse']"));
        } else this.onNavToggle?.();
        return;
      }
      if (this.isNavDrawerOpen() && event.target.closest?.(".tui-nav-link")) {
        this.closeNavDrawer({ restoreFocus: false });
        return;
      }
      if (this.isNavDrawerOpen() && !event.target.closest?.(".tui-nav")) {
        this.closeNavDrawer({ restoreFocus: false });
      }
      if (event.target === this.contextBackdrop) { this.closeContextOverlay(); return; }
      if (this.isContextOpen() && !event.target.closest?.(".tui-context")) this.closeContextOverlay();
      if (event.target.closest?.(".tui-overlay-backdrop") === event.target) this.closeOverlays();
    }, { signal });
    this.context.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.closeContextOverlay();
      } else if (event.key === "Tab" && (this.window.innerWidth || 1440) < 760) {
        this.trapFocus(event, this.context);
      }
    }, { signal });
    this.nav.addEventListener("keydown", (event) => {
      if (!this.isNavDrawerOpen()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        this.closeNavDrawer();
      } else if (event.key === "Tab") this.trapFocus(event, this.nav);
    }, { signal });
    this.window.addEventListener("resize", () => {
      this.syncNativeControls();
      if ((this.window.innerWidth || 1440) >= 1180) this.closeContextOverlay({ restoreFocus: false });
      if ((this.window.innerWidth || 1440) >= 1180) this.closeNavDrawer({ restoreFocus: false });
      else this.syncNavAccessibility();
    }, { signal });
  }

  syncNativeControls() {
    const panel = this.adapter.getHeaderPanel();
    if (panel && this.nativePanel && panel !== this.nativePanel) this.ledger.discard(this.nativePanel);
    if (panel && panel.parentElement !== this.nativeSlot) this.ledger.move(panel, this.nativeSlot);
    if (panel) this.nativePanel = panel;
    const create = this.adapter.getCreateTopicControl();
    if (create && this.nativeCreate && create !== this.nativeCreate) this.ledger.discard(this.nativeCreate);
    if (create && create.parentElement !== this.nativeSlot) this.ledger.move(create, this.nativeSlot, panel || null);
    if (create) this.nativeCreate = create;
  }

  update(state) {
    if (!this.root) return;
    this.currentContentMode = state.contentMode;
    if (state.contentMode === "native") {
      if (this.nativeCreate) this.ledger.restore(this.nativeCreate);
      if (this.nativePanel) this.ledger.restore(this.nativePanel);
    } else this.syncNativeControls();
    const pathname = this.window.location?.pathname || "/";
    this.path.textContent = `~/linux.do${pathname === "/" ? "/latest" : pathname}`;
    this.topbar.querySelector(".tui-top-path").textContent = `/ ${pathname.split("/").filter(Boolean)[0] || "latest"}`;
    for (const link of this.root.querySelectorAll("[data-tui-nav]")) {
      const target = link.getAttribute("href")?.replace(/\/$/, "");
      const active = pathname === target || (target !== "/" && pathname.startsWith(`${target}/`));
      link.classList.toggle("is-active", active);
      link.textContent = `${active ? "› " : "  "}${link.dataset.tuiNav}`;
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }
    this.themeButton.textContent = state.profile;
    this.root.querySelector(".tui-theme-trigger").textContent = `theme: ${state.profile.replace(/-.*/, "")}`;
    if ((this.window.innerWidth || 1440) >= 1180) this.nav.classList.remove("is-mobile-open");
    this.nav.classList.toggle("is-collapsed", state.navCollapsed);
    this.document.documentElement.dataset.tuiNavCollapsed = String(state.navCollapsed);
    this.document.documentElement.style.setProperty("--tui-nav-width", `${state.navWidth}px`);
    this.document.documentElement.dataset.tuiRoute = state.routeKind;
    this.document.documentElement.dataset.tuiContentMode = state.contentMode;
    this.document.documentElement.dataset.tuiDensity = state.density;
    this.document.documentElement.dataset.tuiMediaMode = state.mediaMode;
    this.context.hidden = state.routeKind !== "topic" || state.contentMode !== "tui";
    this.contextButton.hidden = state.routeKind !== "topic" || state.contentMode !== "tui";
    if (this.context.hidden) this.closeContextOverlay({ restoreFocus: false });
    if (state.contentMode !== "tui") this.nav.classList.remove("is-mobile-open");
    this.syncNavAccessibility();
  }

  isNavDrawerOpen() {
    return (this.window.innerWidth || 1440) < 1180 && Boolean(this.nav?.classList.contains("is-mobile-open"));
  }

  syncNavAccessibility({ restoreFocus = true } = {}) {
    if (!this.nav) return;
    const narrow = (this.window.innerWidth || 1440) < 1180;
    const visible = this.currentContentMode === "tui"
      && (narrow ? this.isNavDrawerOpen() : !this.nav.classList.contains("is-collapsed"));
    this.nav.toggleAttribute("inert", !visible);
    if (visible) this.nav.removeAttribute("aria-hidden");
    else this.nav.setAttribute("aria-hidden", "true");
    this.navToggle?.setAttribute("aria-expanded", String(visible));
    if (narrow && visible) {
      this.nav.setAttribute("role", "dialog");
      this.nav.setAttribute("aria-modal", "true");
    } else {
      this.nav.removeAttribute("role");
      this.nav.removeAttribute("aria-modal");
    }
    if (!visible && restoreFocus && this.nav.contains(this.document.activeElement)) {
      const target = this.currentContentMode === "tui" ? this.navToggle : this.modeChip;
      if (target?.isConnected) this.window.setTimeout(() => target.focus?.(), 0);
    }
  }

  openNavDrawer(trigger = this.navToggle) {
    if (!this.nav || (this.window.innerWidth || 1440) >= 1180 || this.currentContentMode !== "tui") return;
    this.closeContextOverlay({ restoreFocus: false });
    this.navReturnFocus = trigger?.isConnected ? trigger : this.document.activeElement;
    this.nav.classList.add("is-mobile-open");
    this.syncNavAccessibility({ restoreFocus: false });
    const target = this.nav.querySelector(".tui-nav-link.is-active, .tui-nav-link, button");
    if (target) this.window.setTimeout(() => target.focus?.(), 0);
  }

  closeNavDrawer({ restoreFocus = true } = {}) {
    if (!this.nav) return;
    const wasOpen = this.nav.classList.contains("is-mobile-open");
    const returnFocus = this.navReturnFocus || this.navToggle;
    this.nav.classList.remove("is-mobile-open");
    this.navReturnFocus = null;
    this.syncNavAccessibility({ restoreFocus: false });
    if (wasOpen && restoreFocus && returnFocus?.isConnected) {
      this.window.setTimeout(() => returnFocus.focus?.(), 0);
    }
  }

  isContextOpen() {
    return Boolean(this.context?.classList.contains("is-overlay-open"));
  }

  toggleContextOverlay() {
    if ((this.window.innerWidth || 1440) >= 1180 || this.context?.hidden) return;
    if (this.isContextOpen()) this.closeContextOverlay(); else this.openContextOverlay();
  }

  openContextOverlay() {
    if (!this.context || this.context.hidden || (this.window.innerWidth || 1440) >= 1180) return;
    this.closeNavDrawer({ restoreFocus: false });
    this.contextReturnFocus = this.document.activeElement;
    this.context.classList.add("is-overlay-open");
    this.context.setAttribute("role", "dialog");
    if ((this.window.innerWidth || 1440) < 760) this.context.setAttribute("aria-modal", "true");
    else this.context.removeAttribute("aria-modal");
    this.contextBackdrop.hidden = (this.window.innerWidth || 1440) >= 760;
    this.contextButton.setAttribute("aria-expanded", "true");
    this.onContextToggle?.(true);
    this.window.setTimeout(() => this.contextClose?.focus(), 0);
  }

  closeContextOverlay({ restoreFocus = true } = {}) {
    if (!this.isContextOpen()) return;
    const returnFocus = this.contextReturnFocus;
    this.context.classList.remove("is-overlay-open");
    this.context.removeAttribute("role");
    this.context.removeAttribute("aria-modal");
    this.contextBackdrop.hidden = true;
    this.contextButton.setAttribute("aria-expanded", "false");
    this.contextReturnFocus = null;
    this.onContextToggle?.(false);
    if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
  }

  updateContext({ title, author, postNumber, replyTo, count } = {}) {
    if (!this.contextBody) return;
    const rows = [
      ["TOPIC", title], ["SELECTED", postNumber ? `#${postNumber}` : "none"],
      ["AUTHOR", author], ["REPLY TO", replyTo], ["LOADED", count ? `${count} posts` : ""]
    ].filter(([, value]) => value);
    const signature = JSON.stringify(rows);
    if (signature === this.contextSignature) return;
    this.contextSignature = signature;
    const content = rows.flatMap(([label, value]) => [
      createElement(this.document, "div", { className: "tui-context-label", text: label }),
      createElement(this.document, "div", { className: "tui-context-value", text: value })
    ]);
    content.push(createElement(this.document, "div", { className: "tui-context-shortcuts", text: "j/k select post\nPgUp/PgDn scroll\nr reply topic\nR reply selected\n/ command" }));
    this.contextBody.replaceChildren(...content);
  }

  setMode(mode, detail = "") {
    const label = String(mode || "normal").toUpperCase();
    this.modeChip.textContent = label;
    this.document.documentElement.dataset.tuiMode = String(mode || "normal");
    if (detail) this.showStatus(detail);
  }

  showStatus(message, status = "info") {
    if (!message || !this.statusText) return;
    this.statusText.textContent = message;
    this.statusText.dataset.status = status || "info";
    this.window.clearTimeout(this.statusTimer);
    this.statusTimer = this.window.setTimeout(() => {
      if (!this.statusText) return;
      this.statusText.textContent = "j/k move · Enter open · / command · mouse enabled";
      delete this.statusText.dataset.status;
    }, 4200);
  }

  openPalette() {
    if (this.palette) return;
    this.closeHelp({ restoreFocus: false });
    const active = this.document.activeElement;
    this.paletteReturnFocus = active?.closest?.(".tui-command") ? this.themeButton : active;
    this.themeManager.beginPreview();
    const options = [
      ...PROFILE_OPTIONS.map((item) => ({ group: "PROFILE", kind: "profile", value: item.id, label: item.label, detail: item.detail })),
      { group: "DENSITY", kind: "density", value: "compact", label: "Compact", detail: "44px topic rows" },
      { group: "DENSITY", kind: "density", value: "comfortable", label: "Comfortable", detail: "56px topic rows" },
      { group: "MEDIA", kind: "mediaMode", value: "inline", label: "Media: inline", detail: "show media in posts" },
      { group: "MEDIA", kind: "mediaMode", value: "focus", label: "Media: focus", detail: "show on hover or focus" },
      { group: "MEDIA", kind: "mediaMode", value: "links", label: "Media: links", detail: "show links only" },
      { group: "CONTENT", kind: "contentMode", value: "tui", label: "TUI content", detail: "enhanced lists and transcript" },
      { group: "CONTENT", kind: "contentMode", value: "native", label: "Native linux.do", detail: "restore native content layout" }
    ];
    let group = "";
    const optionNodes = [];
    options.forEach((option, index) => {
      if (option.group !== group) {
        group = option.group;
        optionNodes.push(createElement(this.document, "div", {
          className: "tui-palette-group", text: group, attributes: { role: "presentation" }
        }));
      }
      optionNodes.push(createElement(this.document, "button", {
        className: `tui-palette-item${index === 0 ? " is-active" : ""}`,
        attributes: { type: "button", role: "menuitem", tabindex: index === 0 ? "0" : "-1" },
        dataset: { paletteKind: option.kind, paletteValue: option.value }
      }, [
        createElement(this.document, "span", { text: option.label }),
        createElement(this.document, "span", { text: option.detail })
      ]));
    });
    const list = createElement(this.document, "div", { className: "tui-palette-list", attributes: { role: "menu" } },
      optionNodes);
    this.palette = createElement(this.document, "div", { className: "tui-overlay-backdrop" }, [
      createElement(this.document, "section", {
        className: "tui-palette", attributes: { role: "dialog", "aria-modal": "true", "aria-label": "Appearance" }
      }, [
        createElement(this.document, "div", { className: "tui-overlay-title", text: "Appearance · ↑/↓ preview · Enter apply · Esc cancel" }), list
      ])
    ]);
    this.document.body.appendChild(this.palette);
    const focusItem = (item) => {
      for (const candidate of list.querySelectorAll(".tui-palette-item")) {
        const active = candidate === item;
        candidate.classList.toggle("is-active", active);
        candidate.tabIndex = active ? 0 : -1;
      }
      item.focus();
      if (item.dataset.paletteKind === "profile") this.themeManager.preview(item.dataset.paletteValue);
    };
    const commit = (item) => {
      if (item.dataset.paletteKind === "profile") this.themeManager.commitPreview(item.dataset.paletteValue);
      else {
        this.themeManager.cancelPreview();
        this.onPreference?.(item.dataset.paletteKind, item.dataset.paletteValue);
      }
      this.closePalette({ cancel: false });
    };
    list.addEventListener("focusin", (event) => {
      const item = event.target.closest?.(".tui-palette-item");
      if (item?.dataset.paletteKind === "profile") this.themeManager.preview(item.dataset.paletteValue);
    });
    list.addEventListener("click", (event) => {
      const item = event.target.closest?.(".tui-palette-item");
      if (item) commit(item);
    });
    this.palette.addEventListener("keydown", (event) => {
      const items = [...list.querySelectorAll(".tui-palette-item")];
      const current = this.document.activeElement?.closest?.(".tui-palette-item") || items[0];
      if (event.key === "Escape") { event.preventDefault(); this.closePalette(); return; }
      if (event.key === "Enter") { event.preventDefault(); commit(current); return; }
      if (event.key === "Tab") { this.trapFocus(event, this.palette); return; }
      if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      focusItem(items[(items.indexOf(current) + delta + items.length) % items.length]);
    });
    const currentProfile = list.querySelector(
      `[data-palette-kind='profile'][data-palette-value='${this.themeManager.preference}']`
    );
    focusItem(currentProfile || list.querySelector(".tui-palette-item"));
  }

  closePalette({ cancel = true, restoreFocus = true } = {}) {
    if (!this.palette) return;
    const returnFocus = this.paletteReturnFocus;
    if (cancel) this.themeManager.cancelPreview();
    this.palette.remove();
    this.palette = null;
    this.paletteReturnFocus = null;
    if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
  }

  openHelp() {
    if (this.helpOverlay) return { status: "success", message: "Help opened", keepOpen: false };
    this.closePalette({ restoreFocus: false });
    const active = this.document.activeElement;
    this.helpReturnFocus = active?.closest?.(".tui-command") ? this.modeChip : active;
    const commands = this.registry.definitions().map((item) => [`/${item.name}`, item.description]);
    const table = createElement(this.document, "div", { className: "tui-help-grid" },
      [...HELP_ROWS, ...commands].flatMap(([key, value]) => [
        createElement(this.document, "kbd", { text: key }), createElement(this.document, "span", { text: value })
      ]));
    this.helpOverlay = createElement(this.document, "div", { className: "tui-overlay-backdrop" }, [
      createElement(this.document, "section", {
        className: "tui-help", attributes: { role: "dialog", "aria-modal": "true", "aria-label": "TUI help" }
      }, [
        createElement(this.document, "div", { className: "tui-overlay-title", text: "Linux DO · TUI help" }), table,
        createElement(this.document, "button", {
          className: "tui-close", text: "Close [Esc]", attributes: { type: "button" }, dataset: { tuiHelpClose: "true" }
        })
      ])
    ]);
    this.document.body.appendChild(this.helpOverlay);
    this.helpOverlay.querySelector("button").focus();
    this.helpOverlay.addEventListener("click", (event) => {
      if (event.target.closest?.("[data-tui-help-close]") || event.target === this.helpOverlay) this.closeHelp();
    });
    this.helpOverlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); this.closeHelp(); }
      else if (event.key === "Tab") this.trapFocus(event, this.helpOverlay);
    });
    return { status: "success", message: "Help opened" };
  }

  closeHelp({ restoreFocus = true } = {}) {
    const returnFocus = this.helpReturnFocus;
    this.helpOverlay?.remove();
    this.helpOverlay = null;
    this.helpReturnFocus = null;
    if (restoreFocus && returnFocus?.isConnected) this.window.setTimeout(() => returnFocus.focus?.(), 0);
  }

  trapFocus(event, container) {
    const items = [...container.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex='-1'])")]
      .filter((item) => !item.hidden);
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(this.document.activeElement);
    const delta = event.shiftKey ? -1 : 1;
    items[(current + delta + items.length) % items.length].focus();
  }

  closeOverlays() {
    if (this.palette) this.closePalette();
    if (this.helpOverlay) this.closeHelp();
    if (this.isContextOpen()) this.closeContextOverlay();
    if (this.isNavDrawerOpen()) this.closeNavDrawer();
  }

  destroy() {
    this.abortController?.abort();
    this.window.clearTimeout(this.statusTimer);
    if (this.palette) this.closePalette({ restoreFocus: false });
    if (this.helpOverlay) this.closeHelp({ restoreFocus: false });
    if (this.isContextOpen()) this.closeContextOverlay({ restoreFocus: false });
    if (this.isNavDrawerOpen()) this.closeNavDrawer({ restoreFocus: false });
    this.commandLine.destroy();
    this.root?.remove();
    this.ledger.restoreAll();
    this.nativePanel = null;
    this.nativeCreate = null;
    this.contextSignature = "";
    this.root = null;
  }
}
