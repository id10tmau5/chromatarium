// =============================================================================
// Name:             apply.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for appearance resolution and how it is written onto
//                   the root element, including Chameleon token cleanup.
// Requirements:     Vitest 5
// Associated Files: apply.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ChameleonTheme } from '@chromatarium/core-wasm';
import { describe, expect, it } from 'vitest';
import { applyAppearance, resolveLowPower, resolveReduceMotion, resolveScheme } from './apply';

describe('resolvers', () => {
  it('resolve scheme, motion and power', () => {
    expect(resolveScheme('light', true)).toBe('light');
    expect(resolveScheme('system', true)).toBe('dark');
    expect(resolveScheme('chameleon', false)).toBe('light');
    expect(resolveReduceMotion('system', true)).toBe(true);
    expect(resolveReduceMotion('off', true)).toBe(false);
    expect(resolveLowPower('auto', true)).toBe(true);
    expect(resolveLowPower('off', true)).toBe(false);
  });
});

describe('applyAppearance', () => {
  const root = document.documentElement;
  const tokens = { bg: '#101010', surface: '#202020', surface2: '#303030', line: '#404040', fg: '#f0f0f0', muted: '#a0a0a0', accent: '#3a7f8c', accentFg: '#ffffff' };

  it('writes data attributes and Chameleon variables, then removes them', () => {
    applyAppearance(root, { layout: 'glass', scheme: 'dark', chameleon: { tokens } as unknown as ChameleonTheme, reduceMotion: true, lowPower: false });
    expect(root.dataset['layout']).toBe('glass');
    expect(root.dataset['theme']).toBe('dark');
    expect(root.dataset['reduceMotion']).toBe('true');
    expect(root.style.getPropertyValue('--accent')).toBe('#3a7f8c');
    expect(root.style.getPropertyValue('--stage')).toBe('#101010');
    applyAppearance(root, { layout: 'studio', scheme: 'light', chameleon: null, reduceMotion: false, lowPower: false });
    expect(root.style.getPropertyValue('--accent')).toBe('');
    expect(root.style.getPropertyValue('--stage')).toBe('');
  });
});
