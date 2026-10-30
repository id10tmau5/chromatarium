<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in deploy/ (runtime and hosting configs).
  Requirements:     None
  Associated Files: ../docs/ARCHITECTURE.md, ../README.md, docker/, cloudflare/,
                    headers/, netlify/, vercel/, github-pages/, tools/, ../.github/workflows/deploy.yml,
                    ../.github/workflows/release.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/

Configuration for each way of running Chromatarium. Every runtime serves the same static build of `apps/web`.

| Folder | What it is |
|---|---|
| `docker/` | `Dockerfile` for a ~7 MB image (empty base, static binary, non-root, settings in a `/config` volume). See `docker/README.md` |
| `headers/` | `_headers`, shared by Cloudflare Pages and Netlify: security headers, cross-origin isolation (COOP/COEP), HTTPS-only and caching. See `headers/README.md` |
| `cloudflare/` | Cloudflare Pages setup. See `cloudflare/README.md` |
| `netlify/` | Netlify setup. See `netlify/README.md` |
| `vercel/` | `vercel.json` with the same headers, and Vercel setup. See `vercel/README.md` |
| `tools/` | The deploy tool (wrangler) pinned by lockfile. See `tools/README.md` |
| `github-pages/` | Notes for GitHub Pages, which can't send headers (the `<meta>` policy covers what it can). See `github-pages/README.md` |

## Keeping the headers in step

The portable server's headers (`apps/server/src/headers.rs`) are the reference. A Rust test fails if `headers/_headers` or `vercel/vercel.json` leaves one out or sends a different value, or if the page's `<meta>` policy in `apps/web/vite.config.ts` differs (apart from `frame-ancestors`, which a `<meta>` tag can't set).

## Automatic deploys

`.github/workflows/deploy.yml` runs after CI passes on `main` (or by hand from the Actions tab). Each host switches itself on when it's set up, and is skipped otherwise:

| Host | Turn it on with |
|---|---|
| Cloudflare Pages | Secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; optional variable `CLOUDFLARE_PAGES_PROJECT` (default `chromatarium`) |
| Netlify | Secrets `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` |
| Vercel | Secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` |
| GitHub Pages | Make the repository public, then Settings → Pages → Source: GitHub Actions (private repositories need a paid plan for Pages) |

Netlify and Vercel are deployed through their HTTP APIs by `scripts/deploy-host.mjs` (no CLI, no dependencies); Cloudflare uses wrangler pinned in `tools/`. A deploy only publishes the exact commit CI tested: if `main` moved on in the meantime, that newer commit's own run deploys it.

## Releases

Pushing a tag such as `v0.0.1` (matching the version in `Cargo.toml`) runs `.github/workflows/release.yml`: portable binaries for Linux (x86_64, ARM64), macOS (Intel, Apple silicon) and Windows, a `SHA256SUMS` file, a GitHub release, and the Docker image `ghcr.io/id10tmau5/chromatarium` for amd64 and arm64.
