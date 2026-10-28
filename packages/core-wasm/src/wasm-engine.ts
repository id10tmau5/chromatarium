// =============================================================================
// Name:             wasm-engine.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The real engine: wraps the wasm-bindgen exports of
//                   chromatarium-wasm in the typed Engine interface. Every
//                   envelope is parsed and shape-checked; numbers are checked
//                   before they cross the boundary.
// Requirements:     TypeScript 6.0+; the generated ../pkg (see scripts/build.mjs)
// Associated Files: engine.ts, guards.ts, pkg-module.d.ts,
//                   ../../../crates/chromatarium-wasm/src/lib.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { checkCloudSteps, checkLights, checkPlaneParams, err, FLOATS_PER_POINT, ok, type Engine, type Result } from './engine';
import { isArrayOf, isColorInfo, isNumber, isRecord, isSettings, isString, parseEnvelope, type Guard } from './guards';
import type { ChameleonTheme, ContrastInfo, ExportFormat, LightMixInfo, RandomColors, Settings } from './types';

/**
 * The functions wasm-bindgen generates (see crates/chromatarium-wasm/src/lib.rs).
 * Kept here so the wrapper can be tested with a fake module.
 */
export interface WasmExports {
  engineVersion(): string;
  analyzeColor(input: string, lowercase: boolean): string;
  analyzeOklch(l: number, c: number, h: number, lowercase: boolean): string;
  exportColor(input: string, format: string, lowercase: boolean): string;
  randomColors(seed: number, count: number): string;
  contrastBetween(a: string, b: string): string;
  chameleonTheme(input: string, dark: boolean): string;
  planeRgba(lightness: number, width: number, height: number, maxChroma: number): Uint8Array;
  gamutCloud(steps: number): Float32Array;
  mixLights(text: string, lowercase: boolean): string;
  validateSettings(text: string): string;
  defaultSettings(): string;
  settingsKeys(): string;
  settingsSet(text: string, key: string, value: string): string;
  settingsUnset(text: string, key: string): string;
  maxSettingsBytes(): number;
}

/** Largest seed JavaScript can pass exactly (2^53 − 1). */
const MAX_SAFE_SEED = Number.MAX_SAFE_INTEGER;
/** Most random colors per call (matches Rust `MAX_RANDOM_COUNT`). */
const MAX_RANDOM_COUNT = 100;

const isContrast: Guard<ContrastInfo> = (v): v is ContrastInfo => isRecord(v) && isNumber(v['ratio']) && isString(v['level']);
const isRandom: Guard<RandomColors> = (v): v is RandomColors =>
  isRecord(v) && isNumber(v['seed']) && isArrayOf(v['colors'], isString);
const isTheme: Guard<ChameleonTheme> = (v): v is ChameleonTheme =>
  isRecord(v) && isRecord(v['tokens']) && isRecord(v['contrast']);
const isLightMix: Guard<LightMixInfo> = (v): v is LightMixInfo =>
  isRecord(v) && isColorInfo(v['info']) && typeof v['clipped'] === 'boolean';
const isStringList: Guard<string[]> = (v): v is string[] => isArrayOf(v, isString);

/**
 * Wraps loaded wasm-bindgen exports as an Engine. Reusable: the app passes
 * the real module; tests pass a fake one.
 */
export function createWasmEngine(wasm: WasmExports): Engine {
  // Defaults never change, so parse them once and fail loudly at startup
  // if the engine is broken rather than on first use.
  const defaults = parseEnvelope(wasm.defaultSettings(), isSettings);
  if (!defaults.ok) {
    throw new Error(`The color engine's default settings are unreadable: ${defaults.error}`);
  }
  const keys = parseEnvelope(wasm.settingsKeys(), isStringList);
  const settingsKeys: readonly string[] = keys.ok ? keys.value : [];

  return {
    kind: 'wasm',
    version: () => wasm.engineVersion(),
    analyze: (input, lowercase = false) => parseEnvelope(wasm.analyzeColor(input, lowercase), isColorInfo),
    analyzeOklch: (l, c, h, lowercase = false) => {
      if (![l, c, h].every(Number.isFinite)) {
        return err('lightness, chroma and hue must be ordinary numbers');
      }
      return parseEnvelope(wasm.analyzeOklch(l, c, h, lowercase), isColorInfo);
    },
    exportColor: (input: string, format: ExportFormat, lowercase = false) =>
      parseEnvelope(wasm.exportColor(input, format, lowercase), isString),
    randomColors: (seed, count): Result<RandomColors> => {
      if (!Number.isSafeInteger(seed) || seed < 0 || seed > MAX_SAFE_SEED) {
        return err(`the seed must be a whole number from 0 to ${String(MAX_SAFE_SEED)}`);
      }
      if (!Number.isInteger(count) || count < 1 || count > MAX_RANDOM_COUNT) {
        return err(`count must be 1 to ${String(MAX_RANDOM_COUNT)}`);
      }
      return parseEnvelope(wasm.randomColors(seed, count), isRandom);
    },
    contrast: (a, b) => parseEnvelope(wasm.contrastBetween(a, b), isContrast),
    chameleon: (input, dark) => parseEnvelope(wasm.chameleonTheme(input, dark), isTheme),
    plane: (lightness, width, height, maxChroma) => {
      const invalid = checkPlaneParams(lightness, width, height, maxChroma);
      if (invalid) {
        return invalid;
      }
      const bytes = wasm.planeRgba(lightness, width, height, maxChroma);
      if (bytes.length !== width * height * 4) {
        return err('the color engine could not draw the color plane');
      }
      return ok(new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.length));
    },
    gamutCloud: (steps) => {
      const invalid = checkCloudSteps(steps);
      if (invalid) {
        return invalid;
      }
      const points = wasm.gamutCloud(steps);
      return points.length === steps ** 3 * FLOATS_PER_POINT ? ok(points) : err('the color engine could not sample the color space');
    },
    mixLights: (lights, lowercase = false) => {
      const invalid = checkLights(lights);
      if (invalid) {
        return invalid;
      }
      return parseEnvelope(wasm.mixLights(JSON.stringify(lights.map(({ color, intensity }) => ({ color, intensity }))), lowercase), isLightMix);
    },
    validateSettings: (text): Result<Settings> => parseEnvelope(wasm.validateSettings(text), isSettings),
    defaultSettings: () => defaults.value,
    settingsKeys: () => settingsKeys,
    settingsSet: (text, key, value) => parseEnvelope(wasm.settingsSet(text, key, value), isString),
    settingsUnset: (text, key) => parseEnvelope(wasm.settingsUnset(text, key), isString),
    maxSettingsBytes: () => wasm.maxSettingsBytes(),
  };
}

/**
 * The shape of the generated module: an init function plus the exports.
 * `default` is typed with no parameters so wasm-bindgen's real init (which
 * takes optional arguments) is assignable without a cast.
 */
export type WasmModule = WasmExports & {
  default: () => Promise<unknown>;
};

/**
 * Loads and initializes the generated module, then wraps it. The module is
 * passed in by the app (`() => import('@chromatarium/core-wasm/pkg')`) so
 * this package never hard-codes a build output path.
 */
export async function loadWasmEngine(load: () => Promise<WasmModule>): Promise<Engine> {
  const module = await load();
  await module.default();
  return createWasmEngine(module);
}
