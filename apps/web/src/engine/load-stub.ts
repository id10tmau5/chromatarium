// =============================================================================
// Name:             load-stub.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Loads the TEST-ONLY stub engine. Used only by builds made
//                   with --mode stub and by unit tests, never by a normal
//                   build. The app shows a banner whenever it runs (D-029).
// Requirements:     None
// Associated Files: load-wasm.ts, ../../vite.config.ts,
//                   ../../../../packages/core-wasm/src/stub-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine } from '@chromatarium/core-wasm';
import { createStubEngine } from '@chromatarium/core-wasm/stub';

/** Returns the stub (async to match the real loader's signature). */
export function loadEngine(): Promise<Engine> {
  return Promise.resolve(createStubEngine());
}
