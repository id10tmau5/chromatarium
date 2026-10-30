// =============================================================================
// Name:             pkg-module.d.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Fallback type declaration for the generated WebAssembly
//                   module, so type-checking works before `pnpm build:wasm`
//                   has produced ../pkg. Once the real package exists,
//                   TypeScript resolves its generated .d.ts instead, and CI
//                   type-checks the app against that.
// Requirements:     TypeScript 6.0+
// Associated Files: wasm-engine.ts, ../scripts/build.mjs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

declare module '@chromatarium/core-wasm/pkg' {
  /** Fetches and instantiates the .wasm file. */
  export default function init(options?: { module_or_path?: unknown }): Promise<unknown>;
  export function engineVersion(): string;
  export function analyzeColor(input: string, lowercase: boolean): string;
  export function analyzeOklch(l: number, c: number, h: number, lowercase: boolean): string;
  export function exportColor(input: string, format: string, lowercase: boolean): string;
  export function randomColors(seed: number, count: number): string;
  export function contrastBetween(a: string, b: string): string;
  export function chameleonTheme(input: string, dark: boolean): string;
  export function planeRgba(lightness: number, width: number, height: number, maxChroma: number): Uint8Array;
  export function gamutCloud(steps: number): Float32Array;
  export function mixLights(text: string, lowercase: boolean): string;
  export function validateSettings(text: string): string;
  export function defaultSettings(): string;
  export function settingsKeys(): string;
  export function settingsSet(text: string, key: string, value: string): string;
  export function settingsUnset(text: string, key: string): string;
  export function maxSettingsBytes(): number;
}
