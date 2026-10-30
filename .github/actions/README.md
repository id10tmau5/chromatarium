<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains the shared setup action used by the CI, release and deploy workflows.
  Requirements:     None
  Associated Files: web-build-setup/action.yml, ../workflows/
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# .github/actions

Actions shared by the workflows in `../workflows/`.

| Folder | What it does | Used by |
|---|---|---|
| `web-build-setup/` | Installs the pinned Rust toolchain, wasm-bindgen, Binaryen (checksum-verified), pnpm and Node.js, then `pnpm install --frozen-lockfile`, so every web build is made the same way | `ci.yml`, `release.yml`, `deploy.yml` |
