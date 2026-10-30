<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to host Chromatarium on Vercel with the security headers in vercel.json.
  Requirements:     None
  Associated Files: vercel.json, ../../scripts/deploy-host.mjs, ../../.github/workflows/deploy.yml, ../../apps/server/src/headers.rs
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/vercel

`vercel.json` gives Vercel the same security headers as the portable server, plus HTTPS-only (HSTS) and a year of caching for hashed files. (JSON has no comments, so this file is its documentation.)

## Automatic

Create a Vercel project with framework preset **Other** and no build command (the workflow uploads a finished site). Add the secrets `VERCEL_TOKEN` (Account settings → Tokens), `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (both in `.vercel/project.json` after `npx vercel link`, or the project's settings page). The deploy workflow then publishes every green `main` to production with `scripts/deploy-host.mjs`, which uploads each file and creates the deployment through Vercel's API. No Vercel CLI is installed: its dependencies carry open security advisories.

## By hand

```bash
pnpm build
cp deploy/vercel/vercel.json apps/web/dist/
find apps/web/dist -name '*.map' -delete
VERCEL_TOKEN=… VERCEL_ORG_ID=… VERCEL_PROJECT_ID=… node scripts/deploy-host.mjs vercel apps/web/dist
```

Add `--dry-run` to see what would be uploaded without sending anything.
