// =============================================================================
// Name:             guards.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Parses the JSON envelopes the WebAssembly engine returns
//                   and checks their shape before the app trusts them. A
//                   malformed answer becomes an error Result, never a crash
//                   somewhere deep in the UI.
// Requirements:     TypeScript 6.0+
// Associated Files: engine.ts, wasm-engine.ts,
//                   ../../../crates/chromatarium-wasm/src/envelope.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { err, ok, type Result } from './engine';
import type { ColorInfo, Settings } from './types';

/** A check that a parsed JSON value has the expected shape. */
export type Guard<T> = (value: unknown) => value is T;

/** True for non-null, non-array objects. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for an array whose items all pass `item`. */
export function isArrayOf<T>(value: unknown, item: Guard<T>): value is T[] {
  return Array.isArray(value) && value.every(item);
}

/** True for strings. */
export const isString: Guard<string> = (value): value is string => typeof value === 'string';

/** True for finite numbers. */
export const isNumber: Guard<number> = (value): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Spot-checks a ColorInfo: the fields the UI cannot work without. */
export const isColorInfo: Guard<ColorInfo> = (value): value is ColorInfo => {
  if (!isRecord(value) || !isRecord(value['report']) || !isRecord(value['oklch'])) {
    return false;
  }
  const report = value['report'];
  return (
    isString(report['hex']) &&
    isString(report['rgb']) &&
    isString(report['description']) &&
    isString(value['css']) &&
    isArrayOf(value['srgb8'], isNumber) &&
    isNumber(value['oklch']['l'])
  );
};

/** Spot-checks Settings: every top-level section is present. */
export const isSettings: Guard<Settings> = (value): value is Settings =>
  isRecord(value) &&
  ['ui', 'motion', 'output', 'tutorial', 'privacy', 'demo'].every((key) => isRecord(value[key]));

/**
 * Parses an envelope string, `{"ok":true,"value":...}` or
 * `{"ok":false,"error":"...","issues":[...]}`, checking the value with `guard`.
 */
export function parseEnvelope<T>(text: string, guard: Guard<T>): Result<T> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return err('the color engine sent an unreadable answer; reload the page');
  }
  if (!isRecord(parsed) || typeof parsed['ok'] !== 'boolean') {
    return err('the color engine sent an answer in the wrong format; reload the page');
  }
  if (parsed['ok']) {
    const value = parsed['value'];
    return guard(value) ? ok(value) : err('the color engine sent an incomplete answer; reload the page');
  }
  const message = isString(parsed['error']) ? parsed['error'] : 'the color engine reported an error';
  const issues = isArrayOf(parsed['issues'], isString) ? parsed['issues'] : [];
  return err(message, issues);
}
