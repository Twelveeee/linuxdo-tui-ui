import { STORAGE_KEYS, normalizePreference } from "../core/storage.js";

function kebab(value) {
  return value.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
}

export class ThemeManager {
  constructor({ registry, store, adapter, documentRef = document, windowRef = window, onChange } = {}) {
    this.registry = registry;
    this.store = store;
    this.adapter = adapter;
    this.document = documentRef;
    this.window = windowRef;
    this.onChange = onChange;
    this.preference = store.get(STORAGE_KEYS.profile);
    this.resolved = null;
    this.previewSnapshot = null;
    this.originalProperties = new Map();
    this.abortController = new AbortController();
    this.mediaQuery = null;
    this.transitionTimer = 0;
  }

  start() {
    this.apply(this.preference, { persist: false, notify: false });
    const signal = this.abortController.signal;
    this.window.addEventListener?.("storage", (event) => {
      if (event.key !== STORAGE_KEYS.profile) return;
      this.apply(event.newValue, { persist: false });
    }, { signal });
    try {
      this.mediaQuery = this.window.matchMedia?.("(prefers-color-scheme: dark)");
      this.mediaQuery?.addEventListener?.("change", () => this.refreshFollowSite(), { signal });
    } catch { this.mediaQuery = null; }
  }

  resolve(preference = this.preference) {
    const id = preference === "follow-site"
      ? (this.adapter.isSiteDark() ? "codex-mono" : "paper-tty")
      : preference;
    return this.registry.get(id) || this.registry.get("codex-mono");
  }

  apply(value, { persist = true, notify = true } = {}) {
    const preference = normalizePreference(STORAGE_KEYS.profile, value);
    this.preference = preference;
    if (persist) this.store.set(STORAGE_KEYS.profile, preference);
    this.applyDefinition(this.resolve(preference), preference);
    if (notify) this.onChange?.(this.resolved, preference);
    return this.resolved;
  }

  applyDefinition(definition, preference = this.preference) {
    if (!definition) return;
    const root = this.document.documentElement;
    this.beginTransition(root);
    for (const [key, value] of Object.entries(definition.tokens)) {
      const property = `--tui-${kebab(key)}`;
      if (!this.originalProperties.has(property)) {
        this.originalProperties.set(property, {
          value: root.style.getPropertyValue(property), priority: root.style.getPropertyPriority(property)
        });
      }
      root.style.setProperty(property, value);
    }
    root.dataset.tuiProfile = definition.id;
    root.dataset.tuiProfilePreference = preference;
    root.dataset.tuiProfileType = definition.type;
    this.resolved = definition;
  }

  beginTransition(root) {
    if (!this.resolved || !root.classList.contains("linuxdo-tui-shell") || root.dataset.tuiContentMode !== "tui") return;
    let reducedMotion = false;
    try { reducedMotion = Boolean(this.window.matchMedia?.("(prefers-reduced-motion: reduce)").matches); }
    catch { reducedMotion = false; }
    if (reducedMotion) return;
    root.classList.add("tui-theme-transitioning");
    try { this.window.getComputedStyle?.(root).getPropertyValue("--tui-canvas"); } catch { /* style flush is optional */ }
    this.window.clearTimeout(this.transitionTimer);
    this.transitionTimer = this.window.setTimeout(() => {
      root.classList.remove("tui-theme-transitioning");
      this.transitionTimer = 0;
    }, 140);
  }

  beginPreview() {
    this.previewSnapshot = this.preference;
  }

  preview(value) {
    const preference = normalizePreference(STORAGE_KEYS.profile, value);
    this.applyDefinition(this.resolve(preference), preference);
    this.onChange?.(this.resolved, preference);
  }

  commitPreview(value) {
    this.previewSnapshot = null;
    return this.apply(value);
  }

  cancelPreview() {
    if (!this.previewSnapshot) return;
    const preference = this.previewSnapshot;
    this.previewSnapshot = null;
    this.apply(preference, { persist: false });
  }

  refreshFollowSite() {
    if (this.preference !== "follow-site") return this.resolved;
    const definition = this.resolve("follow-site");
    if (definition?.id !== this.resolved?.id) this.applyDefinition(definition, "follow-site");
    return this.resolved;
  }

  destroy() {
    this.abortController.abort();
    const root = this.document.documentElement;
    this.window.clearTimeout(this.transitionTimer);
    this.transitionTimer = 0;
    root.classList.remove("tui-theme-transitioning");
    for (const [property, original] of this.originalProperties) {
      if (original.value) root.style.setProperty(property, original.value, original.priority);
      else root.style.removeProperty(property);
    }
    delete root.dataset.tuiProfile;
    delete root.dataset.tuiProfilePreference;
    delete root.dataset.tuiProfileType;
    this.originalProperties.clear();
  }
}
