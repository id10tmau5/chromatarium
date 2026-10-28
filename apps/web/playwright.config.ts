// =============================================================================
// Name:             playwright.config.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      End-to-end test settings. Tests run against the BUILT app
//                   (vite preview on port 4173), so they see exactly what
//                   ships, including the CSP. Chromium, Firefox and WebKit run
//                   in CI; set E2E_BROWSERS=chromium to run one locally.
// Requirements:     @playwright/test 1.63, a build in dist/ (pnpm build, or
//                   pnpm build:stub for the stub engine)
// Associated Files: e2e/app.spec.ts, vite.config.ts, ../../.github/workflows/ci.yml
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { defineConfig, devices } from '@playwright/test';

/** Browsers to run, from E2E_BROWSERS (comma-separated) or all three. */
const ALL = {
  chromium: devices['Desktop Chrome'],
  // Headless Firefox on a GPU-less CI runner turns WebGL off; software
  // rendering is fine for tests, so force it on to cover the 3D tools.
  firefox: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } } },
  webkit: devices['Desktop Safari'],
} as const;
const wanted = (process.env['E2E_BROWSERS'] ?? 'chromium,firefox,webkit').split(',').map((s) => s.trim());
const projects = Object.entries(ALL)
  .filter(([name]) => wanted.includes(name))
  .map(([name, use]) => ({ name, use }));

const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects,
  webServer: {
    command: 'pnpm preview',
    url: `http://localhost:${String(PORT)}/`,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
});
