<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      What the core-wasm package provides and how its engine is built and tested.
  Requirements:     Node.js 22.12+; Rust and wasm-bindgen-cli to build pkg/
  Associated Files: package.json, src/index.ts, scripts/build.mjs, ../../crates/chromatarium-wasm/
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# @chromatarium/core-wasm

The TypeScript face of the color engine. It wraps the module that `wasm-bindgen` generates from `crates/chromatarium-wasm` in a typed `Engine` interface, and checks the shape of every reply before the app sees it (D-028).

| Import | What you get |
|---|---|
| `@chromatarium/core-wasm` | `Engine`, `Result`, the types, `loadWasmEngine`, `createWasmEngine` |
| `@chromatarium/core-wasm/pkg` | The generated module (exists after `pnpm build:wasm`) |
| `@chromatarium/core-wasm/stub` | **Tests only.** A small TypeScript engine with approximate math (D-029) |

## Building the engine

```bash
pnpm build:wasm
```

`scripts/build.mjs` checks that the `wasm32-unknown-unknown` target is installed and that your `wasm-bindgen` command matches the version in `Cargo.lock` exactly, then builds in release mode and writes `pkg/`. `pkg/` is generated and not committed.

## Tests

`pnpm test` runs without building anything. `test/fixtures/envelopes.json` holds real replies captured from the Rust engine by `cargo run -p chromatarium-wasm --example capture_fixtures`; a Rust test fails if they drift, and the TypeScript tests use them, so both sides stay in agreement.
