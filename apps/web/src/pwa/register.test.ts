// =============================================================================
// Name:             register.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for service worker registration: only in built
//                   apps, only in secure contexts, and a failed
//                   registration never breaks the app.
// Requirements:     Vitest 5
// Associated Files: register.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker, SERVICE_WORKER_URL } from './register';

/** A fake service worker container. */
function container(result: Promise<unknown> = Promise.resolve({})) {
  return { register: vi.fn(() => result) } as unknown as Pick<ServiceWorkerContainer, 'register'> & { register: ReturnType<typeof vi.fn> };
}

describe('registerServiceWorker', () => {
  it('registers in a secure built app', () => {
    const c = container();
    expect(registerServiceWorker({ production: true, secure: true, container: c })).toBe(true);
    expect(c.register).toHaveBeenCalledWith(SERVICE_WORKER_URL, { scope: './' });
  });

  it('skips development, insecure pages and browsers without support', () => {
    const c = container();
    expect(registerServiceWorker({ production: false, secure: true, container: c })).toBe(false);
    expect(registerServiceWorker({ production: true, secure: false, container: c })).toBe(false);
    expect(registerServiceWorker({ production: true, secure: true, container: undefined })).toBe(false);
    expect(c.register).not.toHaveBeenCalled();
  });

  it('swallows a failed registration', async () => {
    const c = container(Promise.reject(new Error('blocked')));
    expect(registerServiceWorker({ production: true, secure: true, container: c })).toBe(true);
    await Promise.resolve(); // the rejection is handled, so nothing is thrown
  });
});
