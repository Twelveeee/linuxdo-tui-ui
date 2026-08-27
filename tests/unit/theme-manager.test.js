import { beforeEach, describe, expect, it } from "vitest";
import { PreferenceStore, STORAGE_KEYS } from "../../src/core/storage.js";
import { createProfileRegistry } from "../../src/theme/profiles.js";
import { ThemeManager } from "../../src/theme/theme-manager.js";

describe("ThemeManager", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("style");
    document.documentElement.classList.remove("linuxdo-tui-shell", "tui-theme-transitioning");
    for (const key of ["tuiProfile", "tuiProfilePreference", "tuiProfileType", "tuiContentMode"]) {
      delete document.documentElement.dataset[key];
    }
  });

  it("previews without persistence, cancels, then commits", () => {
    const store = new PreferenceStore(null);
    const manager = new ThemeManager({
      registry: createProfileRegistry(), store, adapter: { isSiteDark: () => true }, documentRef: document, windowRef: window
    });
    manager.start();
    expect(document.documentElement.dataset.tuiProfile).toBe("codex-mono");
    document.documentElement.classList.add("linuxdo-tui-shell");
    document.documentElement.dataset.tuiContentMode = "tui";
    manager.beginPreview();
    manager.preview("operator-amber");
    expect(document.documentElement.dataset.tuiProfile).toBe("operator-amber");
    expect(document.documentElement.classList.contains("tui-theme-transitioning")).toBe(true);
    expect(store.get(STORAGE_KEYS.profile)).toBe("codex-mono");
    manager.cancelPreview();
    expect(document.documentElement.dataset.tuiProfile).toBe("codex-mono");
    manager.beginPreview();
    manager.commitPreview("paper-tty");
    expect(store.get(STORAGE_KEYS.profile)).toBe("paper-tty");
    manager.destroy();
    expect(document.documentElement.classList.contains("tui-theme-transitioning")).toBe(false);
  });

  it("refreshes Follow linux.do when the site scheme changes", () => {
    let dark = true;
    const store = new PreferenceStore(null);
    store.set(STORAGE_KEYS.profile, "follow-site");
    const manager = new ThemeManager({
      registry: createProfileRegistry(), store, adapter: { isSiteDark: () => dark }, documentRef: document, windowRef: window
    });
    manager.start();
    expect(document.documentElement.dataset.tuiProfile).toBe("codex-mono");
    dark = false;
    manager.refreshFollowSite();
    expect(document.documentElement.dataset.tuiProfile).toBe("paper-tty");
    expect(document.documentElement.dataset.tuiProfilePreference).toBe("follow-site");
    manager.destroy();
  });
});
