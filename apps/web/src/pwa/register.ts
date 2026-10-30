// =============================================================================
// Name:             register.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Turns on offline support in built apps: registers the
//                   service worker after the page has loaded, so it never
//                   competes with startup. Skipped in development, where a
//                   cached app would hide code changes, and wherever service
//                   workers aren't allowed (plain http on another computer,
//                   pages opened from disk).
// Requirements:     A browser; service workers optional
// Associated Files: ../../pwa/service-worker.js, ../../vite.config.ts, ../main.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** The worker's file, next to index.html. */
export const SERVICE_WORKER_URL = './sw.js';

/** What registration needs from the browser (a parameter so tests can fake it). */
export interface RegisterEnvironment {
  readonly production: boolean;
  readonly secure: boolean;
  readonly container: Pick<ServiceWorkerContainer, 'register'> | undefined;
}

/** The real browser's environment. */
export function browserEnvironment(): RegisterEnvironment {
  return {
    production: import.meta.env.PROD,
    secure: window.isSecureContext,
    container: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  };
}

/** Registers the worker if allowed; returns whether it tried. Never throws. */
export function registerServiceWorker(environment: RegisterEnvironment = browserEnvironment()): boolean {
  const { production, secure, container } = environment;
  if (!production || !secure || !container) {
    return false;
  }
  // Offline support is a bonus: a failure leaves the app working online.
  container.register(SERVICE_WORKER_URL, { scope: './' }).catch(() => undefined);
  return true;
}

/** Registers once the page has finished loading. */
export function registerWhenLoaded(): void {
  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', () => registerServiceWorker(), { once: true });
  }
}
