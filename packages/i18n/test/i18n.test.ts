// =============================================================================
// Name:             i18n.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests the message lookup and checks every message for
//                   common mistakes (empty text, unbalanced placeholders).
// Requirements:     Vitest 5
// Associated Files: ../src/index.ts, ../src/en.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { en } from '../src/en';
import { hasMessage, interpolate, t, tMaybe } from '../src/index';

describe('t', () => {
  it('fills placeholders', () => {
    expect(t('app.version', { version: '0.0.1' })).toBe('Version 0.0.1');
    expect(t('tour.step', { current: 2, total: 5 })).toBe('Step 2 of 5');
  });

  it('leaves unknown placeholders visible so they get noticed', () => {
    expect(interpolate('Hi {name} {missing}', { name: 'Rocky' })).toBe('Hi Rocky {missing}');
  });

  it('handles runtime keys safely', () => {
    expect(hasMessage('app.name')).toBe(true);
    expect(hasMessage('nope.nope')).toBe(false);
    expect(tMaybe('nope.nope')).toBeUndefined();
    expect(tMaybe('__proto__')).toBeUndefined();
  });
});

describe('messages', () => {
  it('are non-empty with balanced braces', () => {
    for (const [key, text] of Object.entries(en)) {
      expect(text.trim(), key).not.toBe('');
      expect((text.match(/\{/g) ?? []).length, key).toBe((text.match(/\}/g) ?? []).length);
    }
  });
});
