export class DomLedger {
  constructor() {
    this.positions = new Map();
  }

  remember(node) {
    if (!node || this.positions.has(node)) return;
    const parent = node.parentNode;
    if (!parent) return;
    const marker = node.ownerDocument.createComment("linuxdo-tui-ledger");
    parent.insertBefore(marker, node);
    this.positions.set(node, { parent, marker });
  }

  move(node, parent, before = null) {
    if (!node || !parent) return false;
    this.remember(node);
    parent.insertBefore(node, before);
    return true;
  }

  restore(node) {
    const position = this.positions.get(node);
    if (!position) return false;
    const { parent, marker } = position;
    const canRestore = parent?.isConnected && marker?.isConnected && marker.parentNode === parent;
    if (canRestore) marker.replaceWith(node);
    else {
      marker?.remove();
      node.remove();
    }
    this.positions.delete(node);
    return canRestore;
  }

  restoreAll() {
    for (const node of [...this.positions.keys()].reverse()) this.restore(node);
  }

  discard(node) {
    const position = this.positions.get(node);
    if (!position) return false;
    position.marker?.remove();
    node.remove();
    this.positions.delete(node);
    return true;
  }
}
