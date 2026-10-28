<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in packages/ (shared TypeScript libraries).
  Requirements:     None
  Associated Files: ../pnpm-workspace.yaml, ../docs/ARCHITECTURE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# packages/

Shared TypeScript libraries used by the apps. Each package has its own `package.json` and extends `../tsconfig.base.json`.

| Folder | What it is | Arrives |
|---|---|---|
| `core-wasm/` | Typed wrapper around the engine compiled to WebAssembly (`crates/chromatarium-wasm`), plus a test-only stub | ✅ Checkpoint 3 |
| `i18n/` | Every user-facing string, plus the lookup function | ✅ Checkpoint 3 |
| `ui/` | Shared components (output panel, faders, layout switcher, dialogs). They live in `apps/web/src` until a second app needs them | Deferred |

Packages never import from `apps/`.
