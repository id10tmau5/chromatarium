// =============================================================================
// Name:             diag-webkit.spec.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      TEMPORARY diagnostic for the WebKit light-theme contrast
//                   reports: prints computed colors after the theme switch.
// Requirements:     @playwright/test 1.63
// Associated Files: app.spec.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('diag: computed colors after switching to light', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('chromatarium.settings.v1', JSON.stringify({ privacy: { rememberSettings: true }, tutorial: { lastSeenVersion: '999.0.0' }, ui: { theme: 'light' } }));
  });
  await page.goto('./#/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const read = () =>
    page.evaluate(() => {
      const css = (el: Element | null, p: string) => (el ? getComputedStyle(el).getPropertyValue(p) : 'none');
      const h1 = document.querySelector('h1');
      return {
        htmlFg: css(document.documentElement, '--fg'),
        htmlColor: css(document.documentElement, 'color'),
        bodyFg: css(document.body, '--fg'),
        bodyColor: css(document.body, 'color'),
        h1Fg: css(h1, '--fg'),
        h1Color: css(h1, 'color'),
        rootStyle: document.documentElement.getAttribute('style'),
      };
    });
  console.log('DIAG1', JSON.stringify(await read()));
  await page.waitForTimeout(1000);
  console.log('DIAG2', JSON.stringify(await read()));
  await page.evaluate(() => document.documentElement.style.removeProperty('color-scheme'));
  console.log('DIAG3', JSON.stringify(await read()));
  await page.screenshot({ path: 'test-results/screens/diag.png' });
});

test('diag: like the a11y test', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.localStorage.setItem('chromatarium.settings.v1', JSON.stringify({ privacy: { rememberSettings: true }, tutorial: { lastSeenVersion: '999.0.0' }, ui: { layout: 'observatory', theme: 'light' } }));
  });
  await page.goto('./#/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const h1 = () => page.evaluate(() => getComputedStyle(document.querySelector('h1') as Element).color);
  console.log('DIAG4 before', await h1());
  const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  console.log('DIAG4 after', await h1(), results.violations.length);
  const node = results.violations[0]?.nodes[0];
  console.log('DIAG4 node', JSON.stringify(node?.any[0]?.data), JSON.stringify(node?.target));
  await page.waitForTimeout(1500);
  const again = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  console.log('DIAG5 later', again.violations.length);
});

