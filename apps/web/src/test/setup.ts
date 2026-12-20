import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

beforeEach(() => {
  window.turnstile = {
    render: (_container, options) => {
      options.callback('test-token');
      return 'test-widget';
    },
    remove: () => undefined,
  };
});

afterEach(() => {
  window.sessionStorage.clear();
  delete window.turnstile;
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function () {};
}
