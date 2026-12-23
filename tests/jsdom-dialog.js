// jsdom has no showModal()/close(): this gives components that use a native
// <dialog> the open state, the close event and the return of focus. The focus
// trap and the top layer only exist in a browser (Playwright covers those).
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  const openers = new WeakMap();

  HTMLDialogElement.prototype.showModal = function showModal() {
    openers.set(this, document.activeElement);
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    if (!this.open) return;
    this.open = false;
    openers.get(this)?.focus?.();
    this.dispatchEvent(new Event('close'));
  };
}
