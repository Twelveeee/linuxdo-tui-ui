import { describe, expect, it } from "vitest";
import { PreferenceStore, STORAGE_KEYS, normalizePreference } from "../../src/core/storage.js";

describe("PreferenceStore", () => {
  it("defaults to Codex Mono and validates every enum", () => {
    const store = new PreferenceStore(null);
    expect(store.snapshot()).toMatchObject({
      profile: "codex-mono", density: "compact", contentMode: "tui", mediaMode: "inline",
      navWidth: 224, navCollapsed: false
    });
    expect(store.has(STORAGE_KEYS.density)).toBe(false);
    expect(store.set(STORAGE_KEYS.profile, "operator-amber")).toBe(true);
    expect(store.has(STORAGE_KEYS.profile)).toBe(true);
    expect(store.get(STORAGE_KEYS.profile)).toBe("operator-amber");
    expect(store.set(STORAGE_KEYS.profile, "javascript:alert(1)")).toBe(false);
  });

  it("clamps navigation width and survives storage failures", () => {
    const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
    const store = new PreferenceStore(broken);
    expect(store.set(STORAGE_KEYS.navWidth, 999)).toBe(true);
    expect(store.get(STORAGE_KEYS.navWidth)).toBe(360);
    expect(normalizePreference(STORAGE_KEYS.navWidth, "bad")).toBe(224);
  });
});
