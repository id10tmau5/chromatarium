// =============================================================================
// Name:             env.d.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Types for build-time constants and the engine-loader
//                   alias that vite.config.ts defines.
// Requirements:     TypeScript 6.0+
// Associated Files: ../vite.config.ts, engine/load-wasm.ts, engine/load-stub.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** The app version from package.json, for example "0.0.1". */
declare const __APP_VERSION__: string;
/** Which engine this build contains. */
declare const __ENGINE_KIND__: 'wasm' | 'stub';

declare module 'virtual:engine-loader' {
  import type { Engine } from '@chromatarium/core-wasm';
  /** Loads the engine this build was made with. */
  export function loadEngine(): Promise<Engine>;
}
