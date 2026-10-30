<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to host Chromatarium on Cloudflare Pages with the security headers in _headers.
  Requirements:     None
  Associated Files: _headers, ../../.github/workflows/deploy.yml, ../../apps/server/src/headers.rs
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/cloudflare

`_headers` gives Cloudflare Pages the same security headers as the portable server, plus HTTPS-only (HSTS) and caching (hashed files for a year, everything else revalidated).

## Automatic

Add the secrets `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages → Edit) and `CLOUDFLARE_ACCOUNT_ID`. The deploy workflow then publishes every green `main` to the Pages project named by the repository variable `CLOUDFLARE_PAGES_PROJECT` (default `chromatarium`; create it once in the dashboard as a "Direct Upload" project).

## By hand

```bash
pnpm build
cp deploy/cloudflare/_headers apps/web/dist/
find apps/web/dist -name '*.map' -delete
npx wrangler pages deploy apps/web/dist --project-name chromatarium
```
