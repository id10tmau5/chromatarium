// =============================================================================
// Name:             layers.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for settings layer merging, paths, overrides,
//                   sources, diffs and prototype-pollution guards.
// Requirements:     Vitest 5
// Associated Files: layers.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { deepMerge, diffSettings, getPath, mergeLayers, overrides, setPath, sourceOf, unsetPath, type Layers } from './layers';

describe('paths', () => {
  it('gets, sets and unsets nested values without mutating', () => {
    const base = { ui: { layout: 'studio' } };
    const next = setPath(base, 'ui.theme', 'dark');
    expect(getPath(next, 'ui.theme')).toBe('dark');
    expect(getPath(base, 'ui.theme')).toBeUndefined();
    expect(unsetPath(next, 'ui.theme')).toEqual(base);
    // Emptied parents are removed.
    expect(unsetPath(base, 'ui.layout')).toEqual({});
  });

  it('refuses prototype-polluting keys', () => {
    expect(() => setPath({}, '__proto__.x', 1)).toThrow();
    expect(() => setPath({}, 'a.constructor', 1)).toThrow();
    expect(() => setPath({}, 'a..b', 1)).toThrow();
    const merged = deepMerge({}, JSON.parse('{"__proto__":{"polluted":true}}') as Record<string, never>);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.keys(merged)).toEqual([]);
  });
});

describe('merging', () => {
  it('merges objects deeply and replaces arrays', () => {
    expect(mergeLayers({ a: { b: 1, c: [1, 2] } }, { a: { c: [3] } }, { a: { d: true } })).toEqual({ a: { b: 1, c: [3], d: true } });
  });

  it('computes the minimal overrides and a readable diff', () => {
    const base = { ui: { layout: 'observatory', theme: 'system' }, schemaVersion: 1 };
    const target = { ui: { layout: 'glass', theme: 'system' }, schemaVersion: 2 };
    expect(overrides(target, base)).toEqual({ ui: { layout: 'glass' } });
    expect(diffSettings(base, target)).toEqual([{ key: 'ui.layout', before: 'observatory', after: 'glass' }]);
  });
});

describe('sourceOf', () => {
  const layers: Layers = {
    default: { ui: { layout: 'observatory', theme: 'system' } },
    file: { ui: { layout: 'observatory', theme: 'dark' } },
    saved: {},
    session: { ui: { layout: 'glass' } },
  };
  it('names the highest layer that actually changes the value', () => {
    expect(sourceOf('ui.layout', layers)).toBe('session');
    expect(sourceOf('ui.theme', layers)).toBe('file');
    expect(sourceOf('ui.language', layers)).toBe('default');
  });
  it('treats a layer repeating the value beneath as not the source', () => {
    expect(sourceOf('ui.layout', { ...layers, session: {} })).toBe('default');
  });
});
