<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to host Chromatarium on Cloudflare Pages with the shared security headers.
  Requirements:     None
  Associated Files: ../headers/_headers, ../tools/package.json, ../../.github/workflows/deploy.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/cloudflare

Cloudflare Pages reads `../headers/_headers` (shared with Netlify) from the site folder: the same security headers as the portable server, plus HTTPS-only (HSTS) and a year of caching for hashed files.

## Automatic

Add the secrets `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages → Edit) and `CLOUDFLARE_ACCOUNT_ID`. The deploy workflow then publishes every green `main` to the Pages project named by the repository variable `CLOUDFLARE_PAGES_PROJECT` (default `chromatarium`; create it once in the dashboard as a "Direct Upload" project). It uses wrangler exactly as pinned in `../tools/package-lock.json`.

## By hand

```bash
pnpm build
cp deploy/headers/_headers apps/web/dist/
find apps/web/dist -name '*.map' -delete
npm ci --ignore-scripts --prefix deploy/tools
deploy/tools/node_modules/.bin/wrangler pages deploy apps/web/dist --project-name chromatarium
```
