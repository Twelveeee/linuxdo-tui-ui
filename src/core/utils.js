export const INJECTED_ATTR = "data-linuxdo-tui-injected";

export function createElement(documentRef, tag, options = {}, children = []) {
  const element = documentRef.createElement(tag);
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = String(options.text);
  for (const [name, value] of Object.entries(options.attributes || {})) {
    if (value !== null && value !== undefined) element.setAttribute(name, String(value));
  }
  for (const [name, value] of Object.entries(options.dataset || {})) {
    if (value !== null && value !== undefined) element.dataset[name] = String(value);
  }
  if (options.injected !== false) element.setAttribute(INJECTED_ATTR, "true");
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    element.append(child?.nodeType ? child : documentRef.createTextNode(String(child)));
  }
  return element;
}

export function textContent(node, fallback = "") {
  const value = node?.textContent?.replace(/\s+/g, " ").trim();
  return value || fallback;
}

export function isVisible(element, windowRef = window) {
  if (!element || element.hidden) return false;
  const style = windowRef.getComputedStyle?.(element);
  return !style || (style.display !== "none" && style.visibility !== "hidden");
}

export function isEditable(target) {
  if (!target?.closest) return false;
  return Boolean(target.isContentEditable || target.closest(
    "input, textarea, select, [role='textbox'], [contenteditable]:not([contenteditable='false']), .d-editor-input, #reply-control"
  ));
}

const NATIVE_CONTROL_SELECTOR = [
  "a[href]", "button", "summary", "[role='button']", "[role='link']", "[role='menuitem']",
  "[role='tab']", "[role='checkbox']", "[role='radio']", "[role='switch']", "[role='combobox']"
].join(", ");

const OPEN_LAYER_SELECTOR = [
  "dialog[open]", "[role='dialog']", ".d-modal", ".modal", ".fk-d-menu",
  "#reply-control:not(.closed):not([aria-hidden='true'])"
].join(", ");

function isTreeVisible(element, windowRef) {
  for (let current = element; current?.nodeType === 1; current = current.parentElement) {
    if (current.hidden || current.getAttribute("aria-hidden") === "true") return false;
    const style = windowRef?.getComputedStyle?.(current);
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
  }
  const rect = element.getBoundingClientRect?.();
  const hasRenderedBox = rect && rect.width > 0 && rect.height > 0;
  const jsdom = /jsdom/i.test(windowRef?.navigator?.userAgent || "");
  if (rect && !hasRenderedBox && !jsdom) return false;
  return true;
}

export function isNativeControl(target) {
  return Boolean(target?.closest?.(NATIVE_CONTROL_SELECTOR));
}

export function isModalContext(target, documentRef = target?.ownerDocument || globalThis.document, windowRef = documentRef?.defaultView || globalThis.window) {
  const local = target?.closest?.(OPEN_LAYER_SELECTOR);
  if (local && isTreeVisible(local, windowRef)) return true;
  const layers = documentRef?.querySelectorAll?.(OPEN_LAYER_SELECTOR) || [];
  return [...layers].some((layer) => isTreeVisible(layer, windowRef));
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizedPathname(value) {
  try {
    const url = new URL(value, "https://linux.do");
    return `${url.pathname.replace(/\/$/, "") || "/"}${url.search}`;
  } catch {
    return "/";
  }
}

export function safeTag(value) {
  const tag = String(value || "").trim();
  return /^[\p{L}\p{N}_+.-]{1,64}$/u.test(tag) ? tag : "";
}

export function nextFrame(windowRef, callback) {
  const request = windowRef.requestAnimationFrame || ((fn) => windowRef.setTimeout(fn, 16));
  return request(callback);
}
