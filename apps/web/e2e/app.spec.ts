// =============================================================================
// Name:             app.spec.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.1.0
// Description:      End-to-end tests of the built app: startup with no
//                   console errors or CSP violations, navigation, layout
//                   switching, typing a color, the JSON settings review, the
//                   tutorial, and an axe accessibility scan of every screen in
//                   every layout and scheme. Saves a screenshot of each
//                   combination to test-results/screens for visual review.
// Requirements:     @playwright/test 1.64, @axe-core/playwright 4.14
// Associated Files: ../playwright.config.ts, ../src/app/App.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ROUTES = [
  { name: 'lobby', hash: '#/' },
  { name: 'picker', hash: '#/picker' },
  { name: 'dive', hash: '#/dive' },
  { name: 'lightlab', hash: '#/dive?m=light' },
  { name: 'shuffle', hash: '#/shuffle' },
  { name: 'homing', hash: '#/homing' },
  { name: 'demo', hash: '#/demo' },
  { name: 'settings', hash: '#/settings' },
] as const;
const LAYOUTS = ['observatory', 'studio', 'glass'] as const;
const SCHEMES = ['light', 'dark'] as const;

/** Collects console errors and CSP violations so a test can assert there were none. */
function watchErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

/** One axe violation as a readable line; contrast failures include the colors axe measured. */
function describeViolation(violation: { id: string; nodes: { target: unknown[]; any: { data?: unknown }[] }[] }): string {
  const nodes = violation.nodes.slice(0, 5).map((node) => {
    const data = node.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
    const colors = data?.fgColor ? ` (${data.fgColor} on ${String(data.bgColor)} = ${String(data.contrastRatio)})` : '';
    return `${node.target.join(' ')}${colors}`;
  });
  return `${violation.id}: ${nodes.join(', ')}${violation.nodes.length > 5 ? ` … +${String(violation.nodes.length - 5)} more` : ''}`;
}

/** Opens a screen with the tutorial already finished. */
async function open(page: Page, hash: string, settings: { layout?: string; theme?: string } = {}) {
  await page.addInitScript((s) => {
    // Saved settings stand in for a returning visitor who finished the tour.
    window.localStorage.setItem(
      'chromatarium.settings.v1',
      JSON.stringify({ privacy: { rememberSettings: true }, tutorial: { lastSeenVersion: '999.0.0' }, ui: s }),
    );
  }, settings);
  await page.goto(`./${hash}`);
  await expect(page.locator('html')).toHaveAttribute('data-engine', /stub|wasm/);
}

test('starts cleanly with the CSP in place', async ({ page }) => {
  const problems = watchErrors(page);
  await open(page, '#/');
  // CI sets E2E_EXPECT_ENGINE=wasm so a build that fell back to the stub fails.
  const expected = process.env['E2E_EXPECT_ENGINE'];
  if (expected) {
    await expect(page.locator('html')).toHaveAttribute('data-engine', expected);
  }
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Lobby', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(problems).toEqual([]);
});

test('navigates with links and shortcuts', async ({ page }) => {
  await open(page, '#/');
  await page.getByRole('link', { name: 'Picker' }).first().click();
  await expect(page).toHaveURL(/#\/picker/);
  await page.keyboard.press('Alt+3');
  await expect(page).toHaveURL(/#\/settings/);
  await page.keyboard.press('Alt+1');
  await expect(page).toHaveURL(/#\/$/);
});

test('switches layouts with the switcher and the keyboard', async ({ page }) => {
  await open(page, '#/');
  const html = page.locator('html');
  await page.getByRole('radio', { name: /Studio/ }).click();
  await expect(html).toHaveAttribute('data-layout', 'studio');
  await page.getByRole('radio', { name: /Studio/ }).press('ArrowRight');
  await expect(html).toHaveAttribute('data-layout', 'glass');
  await expect(page.getByRole('radio', { name: /Glass/ })).toBeFocused();
  await page.locator('body').press('Alt+L');
  await expect(html).toHaveAttribute('data-layout', 'observatory');
});

test('applies a typed color, undoes it, and keeps a shareable link', async ({ page }) => {
  await open(page, '#/picker');
  const input = page.getByLabel('Type a color');
  await input.fill('#ff0000');
  await input.press('Enter');
  await expect(page.getByText('#FF0000').first()).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('#3A7F8C').first()).toBeVisible();
  await page.goto('./#/picker?c=00FF00');
  await expect(page.getByText('#00FF00').first()).toBeVisible();
});

test('reviews JSON settings before applying them', async ({ page }) => {
  await open(page, '#/settings');
  await page.getByRole('tab', { name: 'JSON' }).click();
  const editor = page.getByLabel('Settings as JSON');
  const value = JSON.parse(await editor.inputValue()) as { ui: Record<string, unknown> };
  value.ui['layout'] = 'studio';
  await editor.fill(JSON.stringify(value, null, 2));
  await page.getByRole('button', { name: 'Review changes' }).click();
  await expect(page.getByRole('rowheader', { name: 'ui.layout' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-layout', 'studio');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'studio');
});

test('shows the tutorial to a first-time visitor and lets them skip it', async ({ page }) => {
  await page.goto('./#/');
  const card = page.getByRole('dialog', { name: 'Welcome to Chromatarium' });
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

// ---- 3D tools ------------------------------------------------------------------

/**
 * Waits for a 3D view to start and returns which renderer it used. Skips the
 * calling test (with the reason in the report) when this browser can't draw
 * 3D at all; the fallback is still checked by the accessibility scans.
 */
async function waitForStage(page: Page): Promise<string> {
  const view = page.locator('.stage-view').first();
  await expect(view).toHaveAttribute('data-renderer', /^(webgpu|webgl2|failed)$/, { timeout: 20_000 });
  const renderer = (await view.getAttribute('data-renderer')) ?? 'failed';
  test.skip(renderer === 'failed', 'This browser has neither WebGPU nor WebGL2 here; the fallback message is shown instead.');
  return renderer;
}

test('3D views start with WebGPU or fall back to WebGL2, and say which', async ({ page }) => {
  const problems = watchErrors(page);
  await open(page, '#/dive');
  const renderer = await waitForStage(page);
  await expect(page.getByText(renderer === 'webgpu' ? 'Drawing with WebGPU' : 'Drawing with WebGL2')).toBeVisible();
  // The fallback warning from three.js is expected where WebGPU is missing.
  // Checked before the screenshot: Playwright's screenshot adds a <style>
  // tag, which WebKit reports as a CSP violation.
  expect(problems.filter((p) => !/WebGPU|adapter/i.test(p))).toEqual([]);
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-3d-dive-${renderer}.png`, caret: 'initial' });
});

test('Dive: keys move the reticle and its color can be used', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/dive');
  await waitForStage(page);
  const hex = page.locator('.readout__hex').first();
  await expect(hex).toHaveText(/^#[0-9A-F]{6}$/);
  const before = await hex.textContent();
  await page.getByRole('application', { name: '3D color space' }).focus();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Shift+E');
  }
  await expect(hex).not.toHaveText(before ?? '');
  // The readout updates a few times a second; wait until it settles.
  let settled = '';
  await expect
    .poll(async () => {
      const now = (await hex.textContent()) ?? '';
      const same = now === settled;
      settled = now;
      return same;
    }, { intervals: [300] })
    .toBe(true);
  await page.getByRole('button', { name: 'Use this color' }).click();
  await expect(page.getByRole('complementary').getByText(settled).first()).toBeVisible();
});

test('Light Lab: the primaries mix to white', async ({ page }) => {
  await open(page, '#/dive?m=light');
  await waitForStage(page);
  await expect(page.locator('.readout__hex').first()).toHaveText('#FFFFFF');
  const second = page.getByRole('group', { name: 'Light 2' }).getByRole('textbox', { name: 'Color', exact: true });
  await second.fill('#000000');
  await second.press('Enter');
  await expect(page.locator('.readout__hex').first()).toHaveText('#FF00FF');
});

test('Homing flies to a typed color and makes it current', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/homing');
  await waitForStage(page);
  await page.getByLabel('Color to find').fill('teal');
  await page.getByRole('button', { name: 'Fly there' }).click();
  // The visible status line (the same words also go to the screen-reader announcer).
  await expect(page.locator('main .space-tool__status')).toHaveText(/^Arrived at .*#008080$/);
  await expect(page.getByRole('complementary').getByText('#008080').first()).toBeVisible();
});

test('Shuffle reveals a color on landing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/shuffle');
  await waitForStage(page);
  await page.getByRole('button', { name: 'Shuffle' }).click();
  await expect(page.locator('main .space-tool__status')).toHaveText(/^Landed on .*#[0-9A-F]{6}$/);
});

test('Demo mode opens in its layout, tours, and gives the layout back on leaving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/demo');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-layout', 'glass');
  await waitForStage(page);
  await page.getByRole('button', { name: 'Start demo' }).click();
  await expect(page.getByText(/^Color 1 of 5/)).toBeVisible();
  await page.getByRole('button', { name: 'Stop demo' }).click();
  await page.getByRole('link', { name: 'Lobby', exact: true }).click();
  await expect(html).toHaveAttribute('data-layout', 'observatory');
});

// Accessibility and screenshots: every screen × layout × scheme.
for (const route of ROUTES) {
  for (const layout of LAYOUTS) {
    for (const scheme of SCHEMES) {
      test(`a11y: ${route.name} in ${layout} (${scheme})`, async ({ page }, info) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page, route.hash, { layout, theme: scheme });
        await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
        // 3D screens: scan once the view has started (or shown its fallback).
        if (await page.locator('.stage-view').count()) {
          await expect(page.locator('.stage-view').first()).toHaveAttribute('data-renderer', /^(webgpu|webgl2|failed)$/, { timeout: 20_000 });
        }
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        await page.screenshot({ path: `test-results/screens/${info.project.name}-${route.name}-${layout}-${scheme}.png`, fullPage: true });
        expect(results.violations.map(describeViolation)).toEqual([]);
      });
    }
  }
}
