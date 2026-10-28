// =============================================================================
// Name:             engine.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Engine interface the web app codes against, and the
//                   Result type every fallible call returns. Two
//                   implementations exist: the real WebAssembly engine and a
//                   test-only stub (D-029).
// Requirements:     TypeScript 6.0+
// Associated Files: types.ts, wasm-engine.ts, stub-engine.ts, index.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type {
  ChameleonTheme,
  ColorInfo,
  ContrastInfo,
  ExportFormat,
  LightInput,
  LightMixInfo,
  RandomColors,
  Settings,
} from './types';

/** A successful result. */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

/** A failed result: one message, plus individual issues when there are several. */
export interface Err {
  readonly ok: false;
  readonly error: string;
  readonly issues: readonly string[];
}

/** The outcome of any engine call that can fail. */
export type Result<T> = Ok<T> | Err;

/** Builds a successful result. */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/** Builds a failed result. */
export function err(error: string, issues: readonly string[] = []): Err {
  return { ok: false, error, issues };
}

/** Which implementation is running. */
export type EngineKind = 'wasm' | 'stub';

/**
 * Everything the app can ask of the color engine. All calls are synchronous
 * once the engine has loaded, so the UI can call them during rendering.
 */
export interface Engine {
  /** `wasm` for the real engine, `stub` for the test double. */
  readonly kind: EngineKind;
  /** Engine version, for example `0.0.1`. */
  version(): string;
  /** Parses any color text and describes it. */
  analyze(input: string, lowercase?: boolean): Result<ColorInfo>;
  /** Describes a color from OKLCH numbers (L 0–1, C 0–0.5, H degrees). */
  analyzeOklch(l: number, c: number, h: number, lowercase?: boolean): Result<ColorInfo>;
  /** The text of an export file for one color. */
  exportColor(input: string, format: ExportFormat, lowercase?: boolean): Result<string>;
  /** Seeded random colors (seed: whole number 0 to 2^53 − 1; count 1–100). */
  randomColors(seed: number, count: number): Result<RandomColors>;
  /** WCAG contrast between two colors given as text. */
  contrast(a: string, b: string): Result<ContrastInfo>;
  /** The Chameleon theme for a color. */
  chameleon(input: string, dark: boolean): Result<ChameleonTheme>;
  /** RGBA pixels of the hue × chroma plane at one lightness. */
  plane(lightness: number, width: number, height: number, maxChroma: number): Result<Uint8ClampedArray>;
  /**
   * The sRGB color space as `steps`³ points in one batch: a flat array of
   * `[L, a, b, r, g, b]` per point (OKLab, then sRGB 0–1). Steps 2–40.
   */
  gamutCloud(steps: number): Result<Float32Array>;
  /** Mixes colored lights additively, as light adds (Light Lab). */
  mixLights(lights: readonly LightInput[], lowercase?: boolean): Result<LightMixInfo>;
  /** Validates settings text; returns the complete effective settings. */
  validateSettings(text: string): Result<Settings>;
  /** The built-in default settings. */
  defaultSettings(): Settings;
  /** Every settable dotted key, for example `ui.layout`. */
  settingsKeys(): readonly string[];
  /** Settings-file text after setting one key. */
  settingsSet(text: string, key: string, value: string): Result<string>;
  /** Settings-file text after removing one key. */
  settingsUnset(text: string, key: string): Result<string>;
  /** Largest settings text accepted, in bytes. */
  maxSettingsBytes(): number;
}

/** Plane size limit, shared by both implementations (matches Rust `MAX_SIDE`). */
export const MAX_PLANE_SIDE = 1024;
/** Largest chroma the plane accepts (matches Rust `MAX_CHROMA`). */
export const MAX_PLANE_CHROMA = 0.5;

/**
 * Reusable: checks plane parameters before they cross into the engine, so
 * both implementations reject the same inputs with the same messages.
 */
export function checkPlaneParams(
  lightness: number,
  width: number,
  height: number,
  maxChroma: number,
): Err | null {
  if (!(lightness >= 0 && lightness <= 1)) {
    return err(`lightness must be between 0 and 1, but is ${String(lightness)}`);
  }
  const sideOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_PLANE_SIDE;
  if (!sideOk(width) || !sideOk(height)) {
    return err(`the plane must be 1 to ${String(MAX_PLANE_SIDE)} pixels on each side`);
  }
  if (!(maxChroma > 0 && maxChroma <= MAX_PLANE_CHROMA)) {
    return err(`max chroma must be above 0 and at most ${String(MAX_PLANE_CHROMA)}`);
  }
  return null;
}

/** Color-space sampling limits (match Rust `cloud::MIN_STEPS` / `MAX_STEPS`). */
export const MIN_CLOUD_STEPS = 2;
export const MAX_CLOUD_STEPS = 40;
/** Floats per color-space point: L, a, b, r, g, b. */
export const FLOATS_PER_POINT = 6;
/** Light Lab limits (match Rust `MAX_LIGHTS` / `MAX_INTENSITY`). */
export const MAX_LIGHTS = 16;
export const MAX_INTENSITY = 4;

/** Reusable: checks color-space steps for both implementations. */
export function checkCloudSteps(steps: number): Err | null {
  return Number.isInteger(steps) && steps >= MIN_CLOUD_STEPS && steps <= MAX_CLOUD_STEPS
    ? null
    : err(`the color space can be sampled with ${String(MIN_CLOUD_STEPS)} to ${String(MAX_CLOUD_STEPS)} steps per channel`);
}

/** Reusable: checks a light list for both implementations. */
export function checkLights(lights: readonly LightInput[]): Err | null {
  if (lights.length > MAX_LIGHTS) {
    return err(`at most ${String(MAX_LIGHTS)} lights can be mixed`);
  }
  for (const [index, light] of lights.entries()) {
    if (typeof light.color !== 'string' || !(light.intensity >= 0 && light.intensity <= MAX_INTENSITY)) {
      return err(`light ${String(index + 1)} needs a color and an intensity from 0 to ${String(MAX_INTENSITY)}`);
    }
  }
  return null;
}
