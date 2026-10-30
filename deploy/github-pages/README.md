<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How Chromatarium runs on GitHub Pages, and what is missing there compared with hosts that send headers.
  Requirements:     None
  Associated Files: ../../.github/workflows/deploy.yml, ../../apps/web/vite.config.ts
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/github-pages

GitHub Pages serves files but can't send custom HTTP headers. What that means here:

- **Content Security Policy:** still on, through the `<meta>` tag every built page carries (`apps/web/vite.config.ts`). A `<meta>` policy can't set `frame-ancestors`, so another site could show the app in a frame.
- **No cross-origin isolation (COOP/COEP):** nothing in v0.0.1 needs it. A future multithreaded engine would fall back to one thread there.
- **No HSTS from the app:** Pages enforces HTTPS itself when "Enforce HTTPS" is on (the default for `github.io`).
- **Offline and install work:** the service worker and manifest need no headers.
- **No portable-server probe:** the app only asks for `/api/session` when the page carries the portable server's marker, so Pages never logs a 404 for it.

## Turning it on

Pages on a private repository needs a paid GitHub plan, so the deploy workflow publishes to Pages only when the repository is public. Then: Settings → Pages → Source: **GitHub Actions**. The app uses relative paths, so it works at `https://id10tmau5.github.io/chromatarium/`.
