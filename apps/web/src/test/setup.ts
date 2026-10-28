// =============================================================================
// Name:             setup.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Vitest setup for the web app's unit and component tests.
//                   Adds the jest-dom matchers and fills in the few browser
//                   APIs jsdom lacks (matchMedia, canvas 2D, ImageData,
//                   dialog.showModal), then resets the page between tests.
// Requirements:     Vitest 5, jsdom, @testing-library/jest-dom
// Associated Files: ../../vite.config.ts, helpers.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/** matchMedia that never matches (light scheme, motion allowed). */
function installMatchMedia(): void {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

/** A canvas 2D context that accepts drawing calls and does nothing. */
function installCanvas(): void {
  const context = {
    putImageData: () => undefined,
    drawImage: () => undefined,
    clearRect: () => undefined,
    fillRect: () => undefined,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => context) as unknown as HTMLCanvasElement['getContext'];
  if (typeof globalThis.ImageData === 'undefined') {
    class ImageDataPolyfill {
      readonly data: Uint8ClampedArray;
      readonly width: number;
      readonly height: number;
      constructor(data: Uint8ClampedArray, width: number, height?: number) {
        this.data = data;
        this.width = width;
        this.height = height ?? data.length / 4 / width;
      }
    }
    (globalThis as unknown as { ImageData: unknown }).ImageData = ImageDataPolyfill;
  }
}

/** dialog.showModal / close, which jsdom doesn't implement. */
function installDialog(): void {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

/** Clears everything a test may have left behind. */
function resetPage(): void {
  cleanup();
  window.localStorage.clear();
  window.location.hash = '';
  document.documentElement.removeAttribute('style');
  for (const key of Object.keys(document.documentElement.dataset)) {
    delete document.documentElement.dataset[key];
  }
}

installMatchMedia();
installCanvas();
installDialog();
afterEach(resetPage);
