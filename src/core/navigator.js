import { safeTag } from "./utils.js";

const ROUTES = Object.freeze({
  latest: "/latest", hot: "/hot", new: "/new", unread: "/unread",
  top: "/top", categories: "/categories"
});

export class Navigator {
  constructor({ adapter, windowRef = window, assign } = {}) {
    this.adapter = adapter;
    this.window = windowRef;
    this.assign = assign || ((path) => this.window.location.assign(path));
  }

  visit(path) {
    const link = this.adapter.findInternalLink(path);
    if (link) {
      link.click();
      return { status: "success", message: `Opening ${path}`, native: true };
    }
    this.assign(path);
    return { status: "pending", message: `Loading ${path}`, native: false };
  }

  go(name) {
    const path = ROUTES[name];
    return path ? this.visit(path) : { status: "error", message: `Unknown route: ${name}` };
  }

  tag(value) {
    const tag = safeTag(value);
    return tag
      ? this.visit(`/tag/${encodeURIComponent(tag)}`)
      : { status: "error", message: "Usage: /tag <name>" };
  }

  open(item) {
    const link = this.adapter.getPrimaryLink(item);
    if (!link) return { status: "error", message: "No item selected" };
    link.click();
    return { status: "success", message: "Opening selection", native: true };
  }

  post(postNumber) {
    const number = Number(postNumber);
    if (!Number.isInteger(number) || number < 1) return { status: "error", message: "Invalid post number" };
    return this.visit(`${this.adapter.topicBasePath()}/${number}`);
  }

  back() {
    this.window.history.back();
    return { status: "pending", message: "Going back" };
  }

  forward() {
    this.window.history.forward();
    return { status: "pending", message: "Going forward" };
  }
}
