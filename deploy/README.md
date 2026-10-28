<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in deploy/ (runtime and hosting configs).
  Requirements:     None
  Associated Files: ../docs/ARCHITECTURE.md, ../README.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/

Configuration for each way of running Chromatarium. Arrives in checkpoint 5.

| Folder | What it is |
|---|---|
| `docker/` | Multi-stage `Dockerfile` producing a minimal image that runs the portable server as a non-root user |
| `cloudflare/` | `_headers` with security headers and COOP/COEP |
| `vercel/` | `vercel.json` with the same headers |
| `github-pages/` | Notes and the `<meta>` CSP used where custom headers are impossible |

Every runtime serves the same static build of `apps/web`. Deploy jobs in CI run only when the matching token is present in repository secrets.
