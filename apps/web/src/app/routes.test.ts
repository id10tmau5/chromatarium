// =============================================================================
// Name:             routes.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for hash parsing and building, including rejection
//                   of anything but hex colors in shared links.
// Requirements:     Vitest 5
// Associated Files: routes.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { parseHash, toHash } from './routes';

describe('parseHash', () => {
  it('maps empty and unknown hashes to the lobby', () => {
    expect(parseHash('')).toEqual({ name: 'lobby' });
    expect(parseHash('#/')).toEqual({ name: 'lobby' });
    expect(parseHash('#/nope')).toEqual({ name: 'lobby' });
  });

  it('reads known routes and a valid hex color', () => {
    expect(parseHash('#/picker')).toEqual({ name: 'picker' });
    expect(parseHash('#/picker?c=3a7f8c')).toEqual({ name: 'picker', color: '#3A7F8C' });
    expect(parseHash('#/settings?c=abc')).toEqual({ name: 'settings', color: '#ABC' });
  });

  it('ignores colors that are not 3 or 6 hex digits', () => {
    for (const bad of ['zzzzzz', '1234', '<script>', 'red', '3A7F8C00', '']) {
      expect(parseHash(`#/picker?c=${encodeURIComponent(bad)}`)).toEqual({ name: 'picker' });
    }
  });
});

describe('toHash', () => {
  it('round-trips through parseHash', () => {
    for (const route of [{ name: 'lobby' }, { name: 'picker', color: '#3A7F8C' }, { name: 'settings' }] as const) {
      expect(parseHash(toHash(route))).toEqual(route);
    }
  });

  it('drops an invalid color rather than writing it into the URL', () => {
    expect(toHash({ name: 'picker', color: 'javascript:alert(1)' })).toBe('#/picker');
  });
});
