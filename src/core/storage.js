import { clamp } from "./utils.js";

export const STORAGE_KEYS = Object.freeze({
  profile: "linuxdo-tui-profile",
  density: "linuxdo-tui-density",
  contentMode: "linuxdo-tui-content-mode",
  mediaMode: "linuxdo-tui-media-mode",
  navWidth: "linuxdo-tui-nav-width",
  navCollapsed: "linuxdo-tui-nav-collapsed"
});

const VALUES = Object.freeze({
  [STORAGE_KEYS.profile]: new Set(["follow-site", "codex-mono", "operator-amber", "paper-tty"]),
  [STORAGE_KEYS.density]: new Set(["compact", "comfortable"]),
  [STORAGE_KEYS.contentMode]: new Set(["tui", "native"]),
  [STORAGE_KEYS.mediaMode]: new Set(["inline", "focus", "links"]),
  [STORAGE_KEYS.navCollapsed]: new Set(["true", "false"])
});

const DEFAULTS = Object.freeze({
  [STORAGE_KEYS.profile]: "codex-mono",
  [STORAGE_KEYS.density]: "compact",
  [STORAGE_KEYS.contentMode]: "tui",
  [STORAGE_KEYS.mediaMode]: "inline",
  [STORAGE_KEYS.navWidth]: 224,
  [STORAGE_KEYS.navCollapsed]: "false"
});

export function normalizePreference(key, value) {
  if (key === STORAGE_KEYS.navWidth) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(clamp(number, 180, 360)) : DEFAULTS[key];
  }
  return VALUES[key]?.has(String(value)) ? String(value) : DEFAULTS[key];
}

export class PreferenceStore {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.memory = new Map();
  }

  get(key) {
    let value = this.memory.get(key);
    try { value = this.storage?.getItem(key) ?? value; } catch { /* memory fallback */ }
    return normalizePreference(key, value);
  }

  set(key, value) {
    const normalized = normalizePreference(key, value);
    const isValid = key === STORAGE_KEYS.navWidth
      ? Number.isFinite(Number(value))
      : VALUES[key]?.has(String(value));
    if (!isValid) return false;
    this.memory.set(key, normalized);
    try { this.storage?.setItem(key, String(normalized)); } catch { /* memory fallback */ }
    return true;
  }

  has(key) {
    if (this.memory.has(key)) return true;
    try {
      const value = this.storage?.getItem(key);
      return value !== null && value !== undefined;
    }
    catch { return false; }
  }

  snapshot() {
    return {
      profile: this.get(STORAGE_KEYS.profile),
      density: this.get(STORAGE_KEYS.density),
      contentMode: this.get(STORAGE_KEYS.contentMode),
      mediaMode: this.get(STORAGE_KEYS.mediaMode),
      navWidth: this.get(STORAGE_KEYS.navWidth),
      navCollapsed: this.get(STORAGE_KEYS.navCollapsed) === "true"
    };
  }
}
