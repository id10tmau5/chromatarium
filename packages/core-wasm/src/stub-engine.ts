// =============================================================================
// Name:             stub-engine.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      A TEST-ONLY stand-in for the WebAssembly engine, so the
//                   UI can be developed and tested where Rust can't be
//                   compiled to WebAssembly. It understands a small subset of
//                   color syntax and approximates the rest. It is never part
//                   of a production build, and the app shows a banner
//                   whenever it is running (D-029).
// Requirements:     TypeScript 6.0+
// Associated Files: engine.ts, types.ts, ../../../apps/web/src/engine/load-stub.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

// NOT the color engine. The real math lives in crates/chromatarium-core and
// is tested there. This file only needs to be close enough for screens to
// render and for UI tests to have predictable answers.

import defaultsFile from '../../../config/chromatarium.config.json';
import { checkCloudSteps, checkLights, checkPlaneParams, err, ok, type Engine, type Result } from './engine';
import type { ColorInfo, ColorReport, ExportFormat, Oklch, Settings } from './types';

/** A handful of named colors the stub recognizes. */
const NAMES: Readonly<Record<string, readonly [number, number, number]>> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  teal: [0, 128, 128],
  coral: [255, 127, 80],
  gold: [255, 215, 0],
  rebeccapurple: [102, 51, 153],
  gray: [128, 128, 128],
};

// ---- Color math (approximate copy of the core's OKLab, test use only) --------

/** sRGB gamma decode. */
const decode = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
/** sRGB gamma encode. */
const encode = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** 8-bit sRGB → OKLCH. */
function rgbToOklch([r, g, b]: readonly number[]): Oklch {
  const [lr, lg, lb] = [r ?? 0, g ?? 0, b ?? 0].map((v) => decode(v / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

/** OKLCH → linear sRGB (unclamped). */
function oklchToLinear({ l: L, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** True when linear values fit on a standard screen. */
const inGamut = (v: readonly number[]) => v.every((x) => x >= -1e-6 && x <= 1 + 1e-6);

/** Linear → 8-bit sRGB, clipping. */
const toRgb8 = (v: readonly number[]): [number, number, number] =>
  v.map((x) => Math.round(encode(Math.min(1, Math.max(0, x))) * 255)) as [number, number, number];

/** Hex code from 8-bit sRGB. */
const hex = ([r, g, b]: readonly number[], lower: boolean) => {
  const text = `#${[r, g, b].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`;
  return lower ? text : text.toUpperCase();
};

/** WCAG relative luminance of 8-bit sRGB. */
const luminance = (rgb: readonly number[]) => {
  const [r, g, b] = rgb.map((v) => decode(v / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio. */
const ratio = (a: readonly number[], b: readonly number[]) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

// ---- Parsing (a small subset) ----------------------------------------------

/** Parses hex, `rgb(r, g, b)` or a known name; null otherwise. */
function parseSubset(input: string): readonly [number, number, number] | null {
  const text = input.trim().toLowerCase();
  const named = NAMES[text];
  if (named) {
    return named;
  }
  const hexMatch = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hexMatch?.[1]) {
    const digits = hexMatch[1].length === 3 ? [...hexMatch[1]].map((d) => d + d).join('') : hexMatch[1];
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgbMatch = /^rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)$/.exec(text);
  if (rgbMatch) {
    const values = rgbMatch.slice(1, 4).map(Number);
    if (values.every((v) => v <= 255)) {
      return values as [number, number, number];
    }
  }
  return null;
}

/** Builds a plausible ColorInfo for display. */
function info(label: string, rgb: readonly [number, number, number], lch: Oklch, wide: boolean, lower: boolean): ColorInfo {
  const code = hex(rgb, lower);
  const shown = rgbToOklch(rgb);
  const report: ColorReport = {
    input: label,
    input_kind: null,
    hex: code,
    rgb: `rgb(${rgb.join(', ')})`,
    hsl: 'hsl(stub)',
    hsv: 'hsv(stub)',
    oklch: `oklch(${lch.l.toFixed(5)} ${lch.c.toFixed(5)} ${lch.h.toFixed(2)})`,
    oklab: 'oklab(stub)',
    cielab: 'lab(stub)',
    display_p3: 'color(display-p3 stub)',
    cmyk: 'cmyk(stub)',
    ansi256: { index: 16, color: { r: 0, g: 0, b: 0 }, delta_e: 0 },
    ansi16: { index: 0, color: { r: 0, g: 0, b: 0 }, delta_e: 0 },
    escape_truecolor: `\\e[38;2;${rgb.join(';')}m`,
    escape_256: '\\e[38;5;16m',
    nearest_name: { name: 'stub', color: { r: rgb[0], g: rgb[1], b: rgb[2] }, delta_e: 0 },
    description: 'Test color',
    in_srgb_gamut: !wide,
    in_display_p3_gamut: true,
    opposite_hex: hex(toRgb8(oklchToLinear({ ...shown, h: (shown.h + 180) % 360 })), lower),
    inverse_hex: hex(rgb.map((v) => 255 - v), lower),
    generator: 'Chromatarium test engine',
  };
  return {
    report,
    srgb8: rgb,
    oklch: lch,
    displayOklch: shown,
    css: report.rgb,
    luminance: luminance(rgb),
    contrastWhite: ratio(rgb, [255, 255, 255]),
    contrastBlack: ratio(rgb, [0, 0, 0]),
  };
}

// ---- Settings (shape checks only) ------------------------------------------

/** The generated defaults file, without its `$schema` reference. */
function stubDefaults(): Settings {
  const copy = structuredClone(defaultsFile) as Record<string, unknown>;
  delete copy['$schema'];
  return copy as unknown as Settings;
}

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/** Finds a forbidden key anywhere in a parsed value. */
function forbiddenKey(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN.has(key)) {
      return key;
    }
    const nested = forbiddenKey(child);
    if (nested) {
      return nested;
    }
  }
  return null;
}

/** Every dotted leaf key of an object, sorted (arrays count as leaves). */
function leafKeys(object: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(object)
    .flatMap(([key, value]) =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? leafKeys(value as Record<string, unknown>, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    )
    .sort();
}

/** Deep-merges a partial settings object over the defaults. */
function merge(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] =
      value && typeof value === 'object' && !Array.isArray(value) && current && typeof current === 'object'
        ? merge(current as Record<string, unknown>, value as Record<string, unknown>)
        : value;
  }
  return out;
}

/** Minimal settings validation: JSON, object, no forbidden or unknown sections. */
function validate(text: string): Result<Settings> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return err(e instanceof Error ? e.message : 'invalid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return err('the settings file must be a JSON object');
  }
  const bad = forbiddenKey(parsed);
  if (bad) {
    return err(`the key "${bad}" is not allowed anywhere in a settings file; remove it`);
  }
  const defaults = stubDefaults() as unknown as Record<string, unknown>;
  for (const key of Object.keys(parsed)) {
    if (!(key in defaults) && key !== '$schema') {
      return err(`unknown field \`${key}\``);
    }
  }
  const merged = merge(defaults, parsed as Record<string, unknown>) as unknown as Settings;
  const layouts = ['observatory', 'studio', 'glass'];
  if (!layouts.includes(merged.ui.layout) || !layouts.includes(merged.demo.layout)) {
    return err('unknown variant for layout');
  }
  if (merged.output.formats.length === 0) {
    const issue = 'output.formats must list at least one format, for example ["hex"]';
    return err(issue, [issue]);
  }
  return ok(merged);
}

// ---- The stub -----------------------------------------------------------------

/** Creates the test-only engine. */
export function createStubEngine(): Engine {
  return {
    kind: 'stub',
    version: () => '0.0.1-stub',
    analyze: (input, lower = false) => {
      const rgb = parseSubset(input);
      if (!rgb) {
        return err(`'${input.trim()}' is not something the test engine understands; use a hex code like #3A7F8C`);
      }
      return ok(info(input.trim(), rgb, rgbToOklch(rgb), false, lower));
    },
    analyzeOklch: (l, c, h, lower = false) => {
      if (!(l >= 0 && l <= 1) || !(c >= 0 && c <= 0.5) || !Number.isFinite(h)) {
        return err('lightness, chroma or hue is out of range');
      }
      const lch = { l, c, h: ((h % 360) + 360) % 360 };
      const linear = oklchToLinear(lch);
      const label = `oklch(${l.toFixed(5)} ${c.toFixed(5)} ${lch.h.toFixed(2)})`;
      return ok(info(label, toRgb8(linear), lch, !inGamut(linear), lower));
    },
    exportColor: (input: string, format: ExportFormat) =>
      ok(`Chromatarium test engine export (${format}) for ${input}\n`),
    randomColors: (seed, count) => {
      if (!Number.isSafeInteger(seed) || seed < 0 || !Number.isInteger(count) || count < 1 || count > 100) {
        return err('the seed or count is out of range');
      }
      // A tiny deterministic sequence, not the core's SplitMix64.
      const colors = Array.from({ length: count }, (_, i) =>
        hex([((seed + i) * 67) % 256, ((seed + i) * 131) % 256, ((seed + i) * 199) % 256], false),
      );
      return ok({ seed, colors });
    },
    contrast: (a, b) => {
      const x = parseSubset(a);
      const y = parseSubset(b);
      if (!x || !y) {
        return err('the test engine only compares hex codes');
      }
      const r = ratio(x, y);
      return ok({ ratio: r, level: r >= 7 ? 'Aaa' : r >= 4.5 ? 'Aa' : r >= 3 ? 'AaLarge' : 'Fail' });
    },
    chameleon: (input, dark) => {
      const rgb = parseSubset(input) ?? [128, 128, 128];
      const accent = hex(rgb, false);
      const accentFg = ratio(rgb, [0, 0, 0]) >= ratio(rgb, [255, 255, 255]) ? '#000000' : '#FFFFFF';
      return ok({
        tokens: dark
          ? { bg: '#121216', surface: '#1A1A20', surface2: '#22222A', line: '#3A3A44', fg: '#F2F2F5', muted: '#B8B8C2', accent, accentFg }
          : { bg: '#F6F6F8', surface: '#FFFFFF', surface2: '#EEEEF2', line: '#D0D0D8', fg: '#16161A', muted: '#55555F', accent, accentFg },
        contrast: { fg: 15, muted: 7, accent: 4.5, accentFg: 4.5 },
      });
    },
    plane: (lightness, width, height, maxChroma) => {
      const invalid = checkPlaneParams(lightness, width, height, maxChroma);
      if (invalid) {
        return invalid;
      }
      const pixels = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y++) {
        const c = (1 - (y + 0.5) / height) * maxChroma;
        for (let x = 0; x < width; x++) {
          const linear = oklchToLinear({ l: lightness, c, h: ((x + 0.5) / width) * 360 });
          if (inGamut(linear)) {
            const [r, g, b] = toRgb8(linear);
            pixels.set([r, g, b, 255], (y * width + x) * 4);
          }
        }
      }
      return ok(pixels);
    },
    gamutCloud: (steps) => {
      const invalid = checkCloudSteps(steps);
      if (invalid) {
        return invalid;
      }
      const out = new Float32Array(steps ** 3 * 6);
      let i = 0;
      for (let r = 0; r < steps; r++) {
        for (let g = 0; g < steps; g++) {
          for (let b = 0; b < steps; b++) {
            const unit = [r, g, b].map((v) => v / (steps - 1)) as [number, number, number];
            const lch = rgbToOklch(unit.map((v) => v * 255));
            const rad = (lch.h * Math.PI) / 180;
            out.set([lch.l, lch.c * Math.cos(rad), lch.c * Math.sin(rad), ...unit], i);
            i += 6;
          }
        }
      }
      return ok(out);
    },
    mixLights: (lights, lowercase = false) => {
      const invalid = checkLights(lights);
      if (invalid) {
        return invalid;
      }
      const sum = [0, 0, 0];
      for (const [index, light] of lights.entries()) {
        const rgb = parseSubset(light.color);
        if (!rgb) {
          return err(`light ${String(index + 1)}: the test engine only reads hex codes and a few names`);
        }
        rgb.forEach((v, c) => (sum[c] = (sum[c] ?? 0) + decode(v / 255) * light.intensity));
      }
      const rgb = toRgb8(sum);
      return ok({ info: info(hex(rgb, lowercase), rgb, rgbToOklch(rgb), false, lowercase), clipped: sum.some((v) => v > 1 + 1e-9) });
    },
    validateSettings: validate,
    defaultSettings: stubDefaults,
    settingsKeys: () => leafKeys(stubDefaults() as unknown as Record<string, unknown>),
    settingsSet: (text) => ok(text),
    settingsUnset: (text) => ok(text),
    maxSettingsBytes: () => 64 * 1024,
  };
}
