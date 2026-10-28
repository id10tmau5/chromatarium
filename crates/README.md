<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in crates/ (Rust crates).
  Requirements:     None
  Associated Files: ../Cargo.toml, ../docs/ARCHITECTURE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# crates/

Rust crates in the Cargo workspace.

| Crate | License | What it is |
|---|---|---|
| `chromatarium-core/` | MIT OR Apache-2.0 | Pure color engine: no I/O, no `unsafe` |
| `chromatarium-config/` | AGPL-3.0-or-later | Settings model, validation, migration and JSON Schema |
| `chromatarium-cli/` | AGPL-3.0-or-later | The `chromatarium` terminal command |
| `chromatarium-wasm/` | AGPL-3.0-or-later | The core and settings validator compiled to WebAssembly for the web app. The only crate allowed `unsafe`, and only in code wasm-bindgen generates (D-027). Built by `pnpm build:wasm` |

`chromatarium-core/fuzz/` and `chromatarium-config/fuzz/` are cargo-fuzz harnesses. Each is its own workspace (fuzzing needs nightly Rust) and is run by `.github/workflows/fuzz.yml`.

The core may only use permissively licensed dependencies, and code is never copied from the AGPL crates into it. See D-003 in `docs/DECISIONS.md`.
