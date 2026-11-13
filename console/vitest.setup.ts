import '@testing-library/jest-dom/vitest'

// jsdom does not implement <dialog>.showModal/close, which Astryx Dialog
// calls when opening. Provide a minimal polyfill so Dialog-based
// components render in tests.
if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '')
    }
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute('open')
    }
  }
}
