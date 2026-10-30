<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains the pinned deploy tool kept outside the pnpm workspace.
  Requirements:     None
  Associated Files: package.json, package-lock.json, ../../.github/workflows/deploy.yml, ../../.github/dependabot.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/tools

Cloudflare's `wrangler`, pinned with a lockfile so every package it uses is fixed, scanned by OSV-Scanner and updated by Dependabot. It's kept out of the pnpm workspace so it never mixes with the app's dependencies. The deploy workflow runs `npm ci --ignore-scripts --prefix deploy/tools`.

Netlify and Vercel need no tool here: `scripts/deploy-host.mjs` talks to their APIs with Node.js alone, because their CLIs bring hundreds of packages with open advisories.
