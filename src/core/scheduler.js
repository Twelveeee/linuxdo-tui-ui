export class FrameScheduler {
  constructor(windowRef, flush) {
    this.window = windowRef;
    this.flush = flush;
    this.frame = 0;
  }

  request() {
    if (this.frame) return;
    const request = this.window.requestAnimationFrame || ((callback) => this.window.setTimeout(callback, 16));
    this.frame = request(() => {
      this.frame = 0;
      this.flush();
    });
  }

  cancel() {
    if (!this.frame) return;
    const cancel = this.window.cancelAnimationFrame || this.window.clearTimeout;
    cancel?.call(this.window, this.frame);
    this.frame = 0;
  }
}
