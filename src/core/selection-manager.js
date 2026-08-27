import { isVisible } from "./utils.js";

export class SelectionManager {
  constructor({ documentRef = document, windowRef = window, onChange, onBoundary } = {}) {
    this.document = documentRef;
    this.window = windowRef;
    this.onChange = onChange;
    this.onBoundary = onBoundary;
    this.activeKey = null;
    this.byPath = new Map();
  }

  items() {
    return [...this.document.querySelectorAll("[data-tui-selectable='true']")]
      .filter((item) => isVisible(item, this.window));
  }

  keyFor(item) {
    return item?.dataset?.tuiKey || null;
  }

  current() {
    const items = this.items();
    return items.find((item) => this.keyFor(item) === this.activeKey) || null;
  }

  refresh() {
    const items = this.items();
    if (!items.length) {
      this.activeKey = null;
      return null;
    }
    const path = this.window.location?.pathname || "/";
    const remembered = this.byPath.get(path);
    let item = items.find((entry) => this.keyFor(entry) === this.activeKey)
      || items.find((entry) => this.keyFor(entry) === remembered)
      || items[0];
    return this.select(item, { scroll: false, focus: false });
  }

  select(item, { scroll = true, focus = false } = {}) {
    if (!item) return null;
    const key = this.keyFor(item);
    if (!key) return null;
    const items = this.items();
    const previouslySelected = items.find((candidate) => candidate.classList.contains("tui-selected")) || null;
    const changed = this.activeKey !== key || previouslySelected !== item;
    for (const candidate of items) {
      const active = candidate === item;
      if (candidate.classList.contains("tui-selected") !== active) candidate.classList.toggle("tui-selected", active);
      const tabIndex = active ? "0" : "-1";
      if (candidate.getAttribute("tabindex") !== tabIndex) candidate.setAttribute("tabindex", tabIndex);
      if (active && candidate.getAttribute("aria-current") !== "true") candidate.setAttribute("aria-current", "true");
      if (!active && candidate.hasAttribute("aria-current")) candidate.removeAttribute("aria-current");
    }
    this.activeKey = key;
    this.byPath.set(this.window.location?.pathname || "/", key);
    if (scroll && changed) this.scrollIfNeeded(item);
    if (focus) item.focus?.({ preventScroll: true });
    if (changed) this.onChange?.(item);
    return item;
  }

  scrollIfNeeded(item) {
    const rect = item.getBoundingClientRect?.();
    const viewportHeight = this.window.innerHeight || 800;
    const topInset = 52;
    const bottomInset = 48;
    if (!rect || (rect.top >= topInset && rect.bottom <= viewportHeight - bottomInset)) return;
    item.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  }

  move(delta) {
    const items = this.items();
    if (!items.length) return null;
    const currentIndex = Math.max(0, items.indexOf(this.current()));
    const nextIndex = currentIndex + delta;
    if (nextIndex >= items.length) {
      this.onBoundary?.("end");
      return this.select(items.at(-1));
    }
    if (nextIndex < 0) return this.select(items[0]);
    return this.select(items[nextIndex]);
  }

  first() { return this.select(this.items()[0]); }
  last() { return this.select(this.items().at(-1)); }

  page(direction, fraction = 1) {
    const distance = Math.max(120, (this.window.innerHeight || 800) * fraction) * direction;
    this.window.scrollBy?.({ top: distance, behavior: "auto" });
    const items = this.items();
    if (!items.length) return null;
    const targetY = direction > 0 ? (this.window.innerHeight || 800) - 64 : 64;
    const visible = items.filter((item) => {
      const rect = item.getBoundingClientRect?.();
      return rect && rect.bottom >= 0 && rect.top <= (this.window.innerHeight || 800);
    });
    const pool = visible.length ? visible : items;
    const target = pool.reduce((best, item) => {
      const distanceToTarget = Math.abs((item.getBoundingClientRect?.().top || 0) - targetY);
      return !best || distanceToTarget < best.distance ? { item, distance: distanceToTarget } : best;
    }, null)?.item;
    return this.select(target || (direction > 0 ? items.at(-1) : items[0]));
  }

  syncFromPointer(target) {
    const item = target?.closest?.("[data-tui-selectable='true']");
    if (item) this.select(item, { scroll: false, focus: false });
  }

  clear() {
    for (const item of this.items()) {
      item.classList.remove("tui-selected");
      item.removeAttribute("aria-current");
      item.removeAttribute("tabindex");
    }
    this.activeKey = null;
  }
}
