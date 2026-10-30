<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to host Chromatarium on Netlify with the shared security headers.
  Requirements:     None
  Associated Files: ../headers/_headers, ../../scripts/deploy-host.mjs, ../../.github/workflows/deploy.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/netlify

Netlify reads `../headers/_headers` (shared with Cloudflare Pages) from the site folder: the same security headers as the portable server, plus HTTPS-only (HSTS) and a year of caching for hashed files. The file never sets one header in two rules, because Netlify and Cloudflare combine overlapping rules differently.

## Automatic

1. Create a site in Netlify with **no** Git connection and no build command (Sites → Add new site → Deploy manually). Its **Site ID** is under Site configuration → General.
2. Create a personal access token (User settings → Applications).
3. Add the secrets `NETLIFY_SITE_ID` and `NETLIFY_AUTH_TOKEN`.

The deploy workflow then uploads every green `main` with `scripts/deploy-host.mjs`, one zip upload to Netlify's API, which goes live at once. No Netlify CLI is installed: it brings about a thousand packages, some with open security advisories, into a job that holds the token.

## By hand

```bash
pnpm build
cp deploy/headers/_headers apps/web/dist/
find apps/web/dist -name '*.map' -delete
NETLIFY_AUTH_TOKEN=… NETLIFY_SITE_ID=… node scripts/deploy-host.mjs netlify apps/web/dist
```

Add `--dry-run` to see what would be uploaded without sending anything. (Dragging the `dist` folder onto the Netlify dashboard works too, once `_headers` is in it.)
