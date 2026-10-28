<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in apps/ (deployable applications).
  Requirements:     None
  Associated Files: ../docs/ARCHITECTURE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# apps/

Deployable applications. Each app is its own pnpm or Cargo workspace member.

| Folder | What it is | Arrives |
|---|---|---|
| `web/` | The Chromatarium web app (React + TypeScript; react-three-fiber arrives with Dive). See `web/README.md` | ✅ Checkpoint 3 |
| `server/` | Portable Rust binary that embeds and serves the web app on `127.0.0.1`, writes the config file, and relays to LAN devices | Checkpoint 5 |

Apps may depend on anything in `packages/` and `crates/`. Nothing in `packages/` or `crates/` may depend on an app.
