// =============================================================================
// Name:             load-wasm.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Loads the real WebAssembly engine. Used by every normal
//                   build (vite.config.ts aliases "virtual:engine-loader" to
//                   this file unless the build runs with --mode stub).
// Requirements:     The generated @chromatarium/core-wasm/pkg (pnpm build:wasm)
// Associated Files: load-stub.ts, ../../vite.config.ts,
//                   ../../../../packages/core-wasm/src/wasm-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { loadWasmEngine, type Engine } from '@chromatarium/core-wasm';

/** Fetches, compiles and wraps the engine. */
export function loadEngine(): Promise<Engine> {
  return loadWasmEngine(() => import('@chromatarium/core-wasm/pkg'));
}
