<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to host Chromatarium on Vercel with the security headers in vercel.json.
  Requirements:     None
  Associated Files: vercel.json, ../../.github/workflows/deploy.yml, ../../apps/server/src/headers.rs
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/vercel

`vercel.json` gives Vercel the same security headers as the portable server, plus HTTPS-only (HSTS) and caching. (JSON has no comments, so this file is its documentation.)

## Automatic

Create a Vercel project with framework preset **Other** and no build command (the workflow uploads a finished build). Then add the secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (the last two are in `.vercel/project.json` after `vercel link`). The deploy workflow then publishes every green `main` to production.

## By hand

```bash
pnpm build
cp deploy/vercel/vercel.json apps/web/dist/
find apps/web/dist -name '*.map' -delete
npx vercel deploy apps/web/dist --prod
```
