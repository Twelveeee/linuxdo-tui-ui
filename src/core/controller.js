import { ComposerModule } from "../features/composer.js";
import { TopicListModule } from "../features/topic-list.js";
import { TranscriptModule } from "../features/transcript.js";
import { createDefaultCommands } from "../shell/command-registry.js";
import { Shell } from "../shell/shell.js";
import { createProfileRegistry } from "../theme/profiles.js";
import { ThemeManager } from "../theme/theme-manager.js";
import { DiscourseAdapter, ROUTE_KIND } from "./discourse-adapter.js";
import { DomLedger } from "./dom-ledger.js";
import { InputRouter } from "./input-router.js";
import { Navigator } from "./navigator.js";
import { FrameScheduler } from "./scheduler.js";
import { SelectionManager } from "./selection-manager.js";
import { PreferenceStore, STORAGE_KEYS } from "./storage.js";

const PENDING_KEY = "linuxdo-tui-pending-intent";
const THEME_ALIASES = Object.freeze({
  codex: "codex-mono", "codex-mono": "codex-mono",
  amber: "operator-amber", "operator-amber": "operator-amber",
  paper: "paper-tty", "paper-tty": "paper-tty",
  follow: "follow-site", "follow-site": "follow-site"
});

export class AppController {
  constructor({ documentRef = document, windowRef = window } = {}) {
    this.document = documentRef;
    this.window = windowRef;
    let storage = null;
    try { storage = this.window.localStorage; } catch { storage = null; }
    this.store = new PreferenceStore(storage);
    this.adapter = new DiscourseAdapter(documentRef, windowRef);
    this.ledger = new DomLedger();
    this.navigator = new Navigator({ adapter: this.adapter, windowRef });
    this.themeManager = new ThemeManager({
      registry: createProfileRegistry(), store: this.store, adapter: this.adapter,
      documentRef, windowRef, onChange: () => this.schedule()
    });
    this.selection = new SelectionManager({
      documentRef, windowRef,
      onChange: (item) => this.handleSelectionChange(item),
      onBoundary: (edge) => this.handleBoundary(edge)
    });
    this.state = {
      routeKind: ROUTE_KIND.other,
      interactionMode: "normal",
      pendingIntent: this.readPendingIntent(),
      ...this.preferenceSnapshot()
    };
    this.registry = createDefaultCommands(() => this.commandContext());
    this.shell = new Shell({
      adapter: this.adapter, ledger: this.ledger, store: this.store, themeManager: this.themeManager,
      registry: this.registry, documentRef, windowRef,
      onModeChange: (mode) => this.inputRouter?.setMode(mode),
      onPreference: (key, value) => this.setPreference(key, value),
      onNavToggle: () => this.setPreference("navCollapsed", String(!this.state.navCollapsed)),
      onContextToggle: () => this.schedule()
    });
    this.list = new TopicListModule({ adapter: this.adapter, documentRef, windowRef });
    this.transcript = new TranscriptModule({
      adapter: this.adapter, shell: this.shell, documentRef, windowRef
    });
    this.composer = new ComposerModule({
      adapter: this.adapter, documentRef, windowRef,
      getReturnFocus: () => this.selection.current(),
      onModeChange: (mode, detail) => {
        this.inputRouter?.setMode(mode);
        if (detail) this.shell.showStatus(detail);
      }
    });
    this.inputRouter = new InputRouter({
      documentRef, windowRef,
      getContentMode: () => this.state.contentMode,
      onModeChange: (mode) => this.handleModeChange(mode),
      actions: {
        command: () => this.shell.commandLine.open(),
        help: () => this.shell.openHelp(),
        next: () => this.selection.move(1), previous: () => this.selection.move(-1),
        first: () => this.selection.first(), last: () => this.selection.last(),
        pageDown: () => this.selection.page(1, 1), pageUp: () => this.selection.page(-1, 1),
        halfDown: () => this.selection.page(1, 0.5), halfUp: () => this.selection.page(-1, 0.5),
        open: () => this.state.routeKind === ROUTE_KIND.list ? this.openSelection() : false,
        replyTopic: () => this.state.routeKind === ROUTE_KIND.topic ? this.reply() : false,
        replySelected: () => this.state.routeKind === ROUTE_KIND.topic ? this.replySelected() : false,
        escape: () => this.shell.closeOverlays()
      }
    });
    this.scheduler = new FrameScheduler(windowRef, () => this.flush());
    this.observer = null;
    this.pendingIntentTimer = 0;
    this.abortController = new AbortController();
    this.moduleFailures = new Set();
    this.started = false;
    this.flushing = false;
    this.lastHref = this.window.location?.href || "";
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.themeManager.start();
    this.inputRouter.start();
    this.bindEvents();
    this.observe();
    if (this.state.pendingIntent) this.armPendingIntent();
    this.schedule();
  }

  bindEvents() {
    const signal = this.abortController.signal;
    for (const event of ["popstate", "hashchange"]) {
      this.window.addEventListener?.(event, () => this.schedule(), { signal });
    }
    if ("onurlchange" in this.window) {
      this.window.addEventListener?.("urlchange", () => this.schedule(), { signal });
    }
    this.window.addEventListener?.("resize", () => this.schedule(), { signal });
    for (const event of ["DOMContentLoaded", "turbo:load", "page:changed"]) {
      this.document.addEventListener(event, () => this.schedule(), { signal });
    }
    this.window.addEventListener?.("storage", (event) => {
      if (Object.values(STORAGE_KEYS).includes(event.key)) this.schedule();
    }, { signal });
    this.document.addEventListener("click", (event) => {
      if (event.defaultPrevented) return;
      this.selection.syncFromPointer(event.target);
    }, { signal, capture: true });
    this.document.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const row = event.target.closest?.(".tui-session-row[data-tui-selectable='true']");
      if (!row || event.target.closest?.("a, button, input, textarea, select, summary, [role='button'], [role='link'], [data-user-card]")) return;
      const result = this.navigator.open(row);
      this.shell.showStatus(result.message, result.status);
    }, { signal });
  }

  observe() {
    const root = this.document.documentElement;
    if (!root || typeof this.window.MutationObserver !== "function") return;
    this.observer = new this.window.MutationObserver((records) => {
      const relevant = records.filter((record) => {
        const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
        if (this.state.routeKind === ROUTE_KIND.topic && target?.closest?.(
          ".topic-navigation, .timeline-container, .topic-timeline, .topic-progress, .progress-back-container"
        )) return false;
        if (this.state.routeKind === ROUTE_KIND.topic && record.type === "attributes"
          && record.attributeName === "class" && target?.closest?.(".topic-post")) return false;
        if (!target?.closest?.("[data-linuxdo-tui-injected='true']")) return true;
        return [...record.addedNodes || []].some((node) => node.nodeType === 1 && !node.hasAttribute?.("data-linuxdo-tui-injected"));
      });
      if (!relevant.length) return;
      this.schedule();
    });
    this.connectObserver();
  }

  connectObserver() {
    if (!this.observer || !this.document.documentElement) return;
    this.observer.observe(this.document.documentElement, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: [
        "class", "hidden", "href", "media", "data-theme-id", "data-color-scheme", "data-topic-id",
        "data-post-number", "aria-hidden", "aria-busy"
      ]
    });
  }

  schedule() {
    if (this.started) this.scheduler.request();
  }

  flush() {
    if (!this.started || this.flushing || !this.document.body) return;
    this.flushing = true;
    this.observer?.disconnect();
    try {
      const href = this.window.location?.href || "";
      const routeChanged = href !== this.lastHref;
      this.lastHref = href;
      const previousRoute = this.state.routeKind;
      this.state = { ...this.state, ...this.preferenceSnapshot(), routeKind: this.adapter.classifyRoute() };
      this.themeManager.refreshFollowSite();
      if (!this.shell.root) {
        const ready = this.runModule("shell", () => this.shell.mount(), () => this.shell.destroy());
        if (!ready || !this.shell.root) throw new Error("TUI shell is unavailable");
      }
      if (routeChanged || previousRoute !== this.state.routeKind) this.handleRouteExit(previousRoute);
      const failedContentModule = this.state.routeKind === ROUTE_KIND.list ? "list"
        : (this.state.routeKind === ROUTE_KIND.topic ? "transcript" : "");
      if (failedContentModule && this.moduleFailures.has(failedContentModule)) this.state.contentMode = "native";
      this.shell.update(this.state);
      this.applyRootState();

      if (this.state.contentMode === "tui") this.mountRouteModule();
      else {
        this.list.unmount();
        this.transcript.unmount();
        this.selection.clear();
      }
      if (this.state.contentMode === "tui") this.runModule("composer", () => this.composer.update(), () => this.composer.destroy());
      else this.composer.destroy();
      if (this.state.contentMode === "tui") this.selection.refresh();
      this.processPendingIntent();
    } catch (error) {
      console.error("[linuxdo-tui] core refresh failed; TUI unloaded and native linux.do restored", error);
      this.state.contentMode = "native";
      this.state.interactionMode = "normal";
      this.destroy();
    } finally {
      this.flushing = false;
      if (this.started) this.connectObserver();
    }
  }

  mountRouteModule() {
    if (this.state.routeKind === ROUTE_KIND.list) {
      this.transcript.unmount();
      this.runModule("list", () => this.list.mounted ? this.list.update() : this.list.mount(), () => this.list.unmount());
    } else if (this.state.routeKind === ROUTE_KIND.topic) {
      this.list.unmount();
      this.runModule("transcript", () => this.transcript.mounted ? this.transcript.update() : this.transcript.mount(), () => this.transcript.unmount());
    } else {
      this.list.unmount();
      this.transcript.unmount();
    }
  }

  handleRouteExit(previousRoute) {
    this.selection.clear();
    if (previousRoute === ROUTE_KIND.list) this.list.unmount();
    if (previousRoute === ROUTE_KIND.topic) this.transcript.unmount();
    this.moduleFailures.delete("list");
    this.moduleFailures.delete("transcript");
    const intent = this.state.pendingIntent;
    if (intent && !this.window.location.pathname.startsWith(intent.topicPath)) this.clearPendingIntent();
  }

  runModule(name, operation, rollback) {
    if (this.moduleFailures.has(name)) return false;
    try { operation(); return true; }
    catch (error) {
      this.moduleFailures.add(name);
      try { rollback?.(); } catch { /* preserve original failure */ }
      console.error(`[linuxdo-tui] ${name} disabled; native content remains available`, error);
      this.shell?.showStatus?.(`${name} enhancement disabled · native content restored`, "error");
      if (["list", "transcript"].includes(name)) {
        this.state.contentMode = "native";
        this.shell?.update?.(this.state);
        this.applyRootState();
      }
      return false;
    }
  }

  applyRootState() {
    const root = this.document.documentElement;
    root.classList.add("linuxdo-tui-shell");
    root.classList.remove("linuxdo-tui-booting");
    root.dataset.tuiRoute = this.state.routeKind;
    root.dataset.tuiMode = this.state.interactionMode;
    root.dataset.tuiContentMode = this.state.contentMode;
    root.dataset.tuiDensity = this.state.density;
    root.dataset.tuiMediaMode = this.state.mediaMode;
  }

  handleModeChange(mode) {
    this.state.interactionMode = mode;
    this.shell.setMode(mode);
  }

  handleSelectionChange(item) {
    if (this.state.routeKind === ROUTE_KIND.topic) this.transcript.updateContext(item);
  }

  handleBoundary(edge) {
    if (edge !== "end" || this.state.routeKind !== ROUTE_KIND.list) return;
    const control = this.adapter.getLoadMoreControl();
    if (control) {
      control.click();
      this.shell.showStatus("Loading more sessions…", "pending");
    }
  }

  openSelection() {
    if (this.state.routeKind !== ROUTE_KIND.list) {
      return { status: "error", message: "Open selection is available on topic lists" };
    }
    const result = this.navigator.open(this.selection.current());
    this.shell.showStatus(result.message, result.status);
    return result;
  }

  reply(postNumber) {
    if (this.state.routeKind !== ROUTE_KIND.topic) return { status: "error", message: "Reply is available inside a topic" };
    if (!postNumber) {
      const ok = this.adapter.triggerTopicReply();
      const result = ok
        ? { status: "success", message: "Native topic composer opened" }
        : { status: "error", message: "Native topic reply control is unavailable" };
      this.shell.showStatus(result.message, result.status);
      return result;
    }
    const number = Number(postNumber);
    if (!Number.isInteger(number) || number < 1) return { status: "error", message: "Usage: /reply <post number>" };
    const post = this.transcript.findPost(number);
    if (post) return this.triggerPostReply(post);
    this.setPendingIntent(number);
    const result = this.navigator.post(number);
    this.shell.showStatus(`Opening #${number} before reply…`, "pending");
    return result;
  }

  refreshView() {
    const action = this.adapter.getTopicUpdateNotices()
      .map((notice) => this.adapter.getTopicUpdateAction(notice))
      .find(Boolean);
    if (!action) return { status: "info", message: "No new data is available to merge" };
    action.click();
    this.schedule();
    return { status: "pending", message: "Merging new data into the current view…" };
  }

  replySelected() {
    if (this.state.routeKind !== ROUTE_KIND.topic) return;
    const post = this.selection.current();
    const result = post
      ? this.triggerPostReply(post)
      : { status: "error", message: "No post selected" };
    this.shell.showStatus(result.message, result.status);
    return result;
  }

  triggerPostReply(post) {
    this.selection.select(post, { scroll: false });
    post.scrollIntoView?.({ block: "center", behavior: "auto" });
    const number = post.getAttribute("data-post-number") || "?";
    const ok = this.adapter.triggerPostReply(post);
    if (ok) this.window.setTimeout(() => post.scrollIntoView?.({ block: "center", behavior: "auto" }), 0);
    return ok
      ? { status: "success", message: `Native composer opened for #${number}` }
      : { status: "error", message: `Reply control for #${number} is unavailable` };
  }

  setPendingIntent(postNumber) {
    const intent = { type: "reply", postNumber, topicPath: this.adapter.topicBasePath(), expiresAt: Date.now() + 15_000 };
    this.state.pendingIntent = intent;
    try { this.window.sessionStorage?.setItem(PENDING_KEY, JSON.stringify(intent)); } catch { /* memory only */ }
    this.armPendingIntent();
  }

  readPendingIntent() {
    try {
      const intent = JSON.parse(this.window.sessionStorage?.getItem(PENDING_KEY) || "null");
      return intent?.type === "reply" && intent.expiresAt > Date.now() ? intent : null;
    } catch { return null; }
  }

  clearPendingIntent() {
    this.window.clearTimeout(this.pendingIntentTimer);
    this.pendingIntentTimer = 0;
    this.state.pendingIntent = null;
    try { this.window.sessionStorage?.removeItem(PENDING_KEY); } catch { /* ignored */ }
  }

  processPendingIntent() {
    const intent = this.state.pendingIntent;
    if (!intent) return;
    if (intent.expiresAt <= Date.now()) {
      this.clearPendingIntent();
      this.shell.showStatus("Reply target timed out", "error");
      return;
    }
    if (this.state.routeKind !== ROUTE_KIND.topic) return;
    const post = this.transcript.findPost(intent.postNumber);
    if (!post) return;
    const result = this.triggerPostReply(post);
    if (result.status === "success") this.clearPendingIntent();
    this.shell.showStatus(result.message, result.status);
  }

  armPendingIntent() {
    this.window.clearTimeout(this.pendingIntentTimer);
    const intent = this.state.pendingIntent;
    if (!intent) return;
    const delay = Math.max(0, intent.expiresAt - Date.now());
    this.pendingIntentTimer = this.window.setTimeout(() => {
      if (this.state.pendingIntent !== intent) return;
      this.clearPendingIntent();
      this.shell.showStatus("Reply target timed out", "error");
    }, delay);
  }

  setPreference(key, value) {
    const map = {
      profile: STORAGE_KEYS.profile, density: STORAGE_KEYS.density, contentMode: STORAGE_KEYS.contentMode,
      mediaMode: STORAGE_KEYS.mediaMode, navWidth: STORAGE_KEYS.navWidth, navCollapsed: STORAGE_KEYS.navCollapsed
    };
    const storageKey = map[key];
    if (!storageKey || !this.store.set(storageKey, value)) {
      return { status: "error", message: `Invalid ${key}: ${value || "missing"}` };
    }
    if (key === "profile") this.themeManager.apply(value, { persist: false });
    this.state = { ...this.state, ...this.preferenceSnapshot() };
    this.schedule();
    return { status: "success", message: `${key} → ${value}` };
  }

  preferenceSnapshot() {
    const preferences = this.store.snapshot();
    if (!this.store.has(STORAGE_KEYS.density) && (this.window.innerWidth || 1440) < 760) {
      preferences.density = "comfortable";
    }
    return preferences;
  }

  commandContext() {
    return {
      navigator: this.navigator,
      open: () => this.openSelection(),
      search: (query) => this.adapter.triggerSearch(query)
        ? { status: "success", message: query ? `Searching: ${query}` : "Native search opened" }
        : { status: "error", message: "Native search is unavailable" },
      refresh: () => this.refreshView(),
      reply: (postNumber) => this.reply(postNumber),
      theme: (alias) => {
        if (!alias) {
          this.shell.openPalette();
          return { status: "success", message: "Appearance opened" };
        }
        const profile = THEME_ALIASES[String(alias).toLowerCase()];
        return profile
          ? this.setPreference("profile", profile)
          : { status: "error", message: "Usage: /theme codex|amber|paper|follow" };
      },
      preference: (key, value) => this.setPreference(key, value),
      help: () => this.shell.openHelp()
    };
  }

  destroy() {
    this.started = false;
    this.scheduler.cancel();
    this.window.clearTimeout(this.pendingIntentTimer);
    this.pendingIntentTimer = 0;
    this.observer?.disconnect();
    this.abortController.abort();
    const cleanups = [
      () => this.inputRouter.stop(), () => this.list.unmount(), () => this.transcript.unmount(),
      () => this.composer.destroy(), () => this.selection.clear(), () => this.shell.destroy(),
      () => this.themeManager.destroy()
    ];
    for (const cleanup of cleanups) {
      try { cleanup(); } catch { /* best-effort native restoration */ }
    }
    const root = this.document.documentElement;
    root.classList.remove("linuxdo-tui-shell", "linuxdo-tui-booting", "tui-route-list", "tui-route-topic", "tui-composer-open");
    root.style.removeProperty("--tui-nav-width");
    for (const key of [
      "tuiRoute", "tuiMode", "tuiContentMode", "tuiDensity", "tuiMediaMode", "tuiNavCollapsed",
      "tuiProfile", "tuiProfilePreference", "tuiProfileType"
    ]) delete root.dataset[key];
    this.document.body?.classList.remove("tui-route-list", "tui-route-topic", "tui-composer-open");
  }
}
