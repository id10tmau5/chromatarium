// =============================================================================
// Name:             index.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Public entry point of @chromatarium/core-wasm: the Engine
//                   interface, Result helpers, all value types and the real
//                   engine loader. The stub engine is deliberately NOT
//                   exported here; import it from "@chromatarium/core-wasm/stub"
//                   so production code can never pull it in by accident.
// Requirements:     TypeScript 6.0+
// Associated Files: engine.ts, types.ts, guards.ts, wasm-engine.ts, stub-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

export * from './engine';
export * from './types';
export { parseEnvelope } from './guards';
export { createWasmEngine, loadWasmEngine, type WasmExports, type WasmModule } from './wasm-engine';
