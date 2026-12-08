// =============================================================================
// Name:             offline.spec.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.1.0
// Description:      End-to-end test of offline support: after one visit the
//                   service worker has stored the app, so it starts (and the
//                   3D views load) with the network switched off. Also checks
//                   the install manifest. Chromium only: Playwright's offline
//                   switch doesn't reach service workers in the other two.
// Requirements:     @playwright/test 1.64
// Associated Files: ../pwa/service-worker.js, ../src/pwa/register.ts,
//                   ../public/manifest.webmanifest, ../vite.config.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { expect, test } from '@playwright/test';

test.describe('offline support', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Playwright can only take Chromium service workers offline');

  test('the app starts with the network off after one visit', async ({ page, context }) => {
    await page.goto('./');
    await expect(page.getByRole('link', { name: 'Lobby' }).first()).toBeVisible();
    // Wait until the worker is installed, active and in control of the page.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      }
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('link', { name: 'Lobby' }).first()).toBeVisible();
    // A lazily loaded screen comes from the stored copy too.
    await page.goto('./#/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await context.setOffline(false);
  });

  test('ships an installable manifest', async ({ page }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('./manifest.webmanifest');
    const manifest = (await (await page.request.get(href ?? '')).json()) as { name: string; display: string; icons: { sizes: string; purpose: string }[] };
    expect(manifest.name).toBe('Chromatarium');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable')).toBe(true);
  });
});
