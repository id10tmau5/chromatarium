// =============================================================================
// Name:             guards.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests the envelope parser and shape guards with hostile
//                   and malformed input.
// Requirements:     Vitest 5
// Associated Files: ../src/guards.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { isArrayOf, isNumber, isRecord, isString, parseEnvelope } from '../src/guards';

describe('parseEnvelope', () => {
  it('accepts well-formed envelopes', () => {
    expect(parseEnvelope('{"ok":true,"value":"x"}', isString)).toEqual({ ok: true, value: 'x' });
    expect(parseEnvelope('{"ok":false,"error":"bad","issues":["a"]}', isString)).toEqual({
      ok: false,
      error: 'bad',
      issues: ['a'],
    });
  });

  it('rejects anything malformed with a readable message', () => {
    for (const text of ['', 'nope', 'null', '[]', '{"ok":"yes"}', '{"ok":true,"value":5}']) {
      const result = parseEnvelope(text, isString);
      expect(result.ok, text).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(/reload/);
      }
    }
  });

  it('tolerates errors with odd fields', () => {
    expect(parseEnvelope('{"ok":false,"error":7,"issues":"x"}', isString)).toEqual({
      ok: false,
      error: 'the color engine reported an error',
      issues: [],
    });
  });
});

describe('guards', () => {
  it('distinguish JSON shapes', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isNumber(Number.NaN)).toBe(false);
    expect(isNumber(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isArrayOf(['a', 'b'], isString)).toBe(true);
    expect(isArrayOf(['a', 1], isString)).toBe(false);
  });
});
