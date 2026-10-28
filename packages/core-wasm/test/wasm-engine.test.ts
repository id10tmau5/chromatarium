// =============================================================================
// Name:             wasm-engine.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests the real-engine wrapper against REAL engine output:
//                   a fake module replays the envelopes captured from the
//                   Rust exports (fixtures/envelopes.json), so the wrapper's
//                   parsing, shape checks and argument checks are tested
//                   without needing a WebAssembly build.
// Requirements:     Vitest 5
// Associated Files: ../src/wasm-engine.ts, fixtures/envelopes.json,
//                   ../../../crates/chromatarium-wasm/src/fixtures.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it, vi } from 'vitest';
import fixtures from './fixtures/envelopes.json';
import { createWasmEngine, loadWasmEngine, type WasmExports, type WasmModule } from '../src/wasm-engine';

/** A fake module that answers with the captured envelopes. */
function fakeExports(overrides: Partial<WasmExports> = {}): WasmExports {
  return {
    engineVersion: () => fixtures.engineVersion,
    analyzeColor: (input) => (input === 'teal' ? fixtures.analyzeTeal : fixtures.analyzeBad),
    analyzeOklch: () => fixtures.analyzeOklch,
    exportColor: () => fixtures.exportMd,
    randomColors: () => fixtures.random,
    contrastBetween: () => fixtures.contrast,
    chameleonTheme: () => fixtures.chameleon,
    planeRgba: (_l, w, h) => new Uint8Array(w * h * 4).fill(7),
    gamutCloud: (steps) => new Float32Array(steps ** 3 * 6),
    mixLights: (text) => (text.includes('nope') ? fixtures.mixLightsBad : fixtures.mixLights),
    validateSettings: (text) => (text.includes('studio') ? fixtures.validateOk : fixtures.validateBad),
    defaultSettings: () => fixtures.defaults,
    settingsKeys: () => fixtures.keys,
    settingsSet: () => fixtures.set,
    settingsUnset: () => fixtures.unset,
    maxSettingsBytes: () => fixtures.maxSettingsBytes,
    ...overrides,
  };
}

describe('createWasmEngine', () => {
  const engine = createWasmEngine(fakeExports());

  it('parses a real color answer', () => {
    const result = engine.analyze('teal');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.report.hex).toBe('#008080');
      expect(result.value.srgb8).toEqual([0, 128, 128]);
      expect(result.value.report.nearest_name.name).toBe('teal');
    }
  });

  it('passes real error messages through', () => {
    const result = engine.analyze('#12');
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.error).toContain('3 or 6 digits');
    }
  });

  it('keeps every settings issue', () => {
    const result = engine.validateSettings('{}');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(2);
    }
  });

  it('reads defaults, keys and edits', () => {
    expect(engine.defaultSettings().ui.layout).toBe('observatory');
    expect(engine.settingsKeys()).toContain('ui.layout');
    const set = engine.settingsSet('{}', 'ui.layout', 'glass');
    expect(set.ok && set.value).toContain('"glass"');
    expect(engine.maxSettingsBytes()).toBe(65536);
  });

  it('checks numbers before they reach the engine', () => {
    const spy = vi.fn(() => fixtures.random);
    const guarded = createWasmEngine(fakeExports({ randomColors: spy }));
    for (const seed of [-1, 1.5, Number.NaN, 2 ** 53]) {
      expect(guarded.randomColors(seed, 1).ok).toBe(false);
    }
    expect(guarded.randomColors(1, 0).ok).toBe(false);
    expect(guarded.analyzeOklch(Number.NaN, 0, 0).ok).toBe(false);
    expect(guarded.plane(2, 10, 10, 0.3).ok).toBe(false);
    expect(guarded.plane(0.5, 0, 10, 0.3).ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(guarded.randomColors(42, 3).ok).toBe(true);
  });

  it('returns plane pixels of the requested size', () => {
    const result = engine.plane(0.5, 4, 2, 0.3);
    expect(result.ok && result.value.length).toBe(32);
    const short = createWasmEngine(fakeExports({ planeRgba: () => new Uint8Array(3) }));
    expect(short.plane(0.5, 4, 2, 0.3).ok).toBe(false);
  });

  it('turns malformed answers into errors instead of crashing', () => {
    const broken = createWasmEngine(
      fakeExports({
        analyzeColor: () => 'not json',
        contrastBetween: () => '{"ok":true,"value":{"ratio":"high"}}',
        chameleonTheme: () => '[]',
      }),
    );
    expect(broken.analyze('x').ok).toBe(false);
    expect(broken.contrast('a', 'b').ok).toBe(false);
    expect(broken.chameleon('a', true).ok).toBe(false);
  });

  it('refuses to start with unreadable defaults', () => {
    expect(() => createWasmEngine(fakeExports({ defaultSettings: () => '{}' }))).toThrow(/default settings/);
  });
});

describe('loadWasmEngine', () => {
  it('initializes the module before wrapping it', async () => {
    const init = vi.fn(() => Promise.resolve(undefined));
    const module: WasmModule = { ...fakeExports(), default: init };
    const engine = await loadWasmEngine(() => Promise.resolve(module));
    expect(init).toHaveBeenCalledOnce();
    expect(engine.kind).toBe('wasm');
    expect(engine.version()).toBe('0.0.1');
  });
});

describe('color space and light mixing', () => {
  const engine = createWasmEngine(fakeExports());

  it('checks cloud steps and the returned size', () => {
    expect(engine.gamutCloud(3).ok).toBe(true);
    expect(engine.gamutCloud(1).ok).toBe(false);
    expect(engine.gamutCloud(41).ok).toBe(false);
    expect(engine.gamutCloud(2.5).ok).toBe(false);
    const short = createWasmEngine(fakeExports({ gamutCloud: () => new Float32Array(5) }));
    expect(short.gamutCloud(3).ok).toBe(false);
  });

  it('mixes lights from the real engine answer and reports errors by light', () => {
    const mix = engine.mixLights([{ color: 'red', intensity: 1 }, { color: 'blue', intensity: 0.5 }]);
    expect(mix.ok && mix.value.info.report.hex).toMatch(/^#FF00/);
    expect(mix.ok && mix.value.clipped).toBe(false);
    const bad = engine.mixLights([{ color: 'nope', intensity: 1 }]);
    expect(!bad.ok && bad.error).toMatch(/light 1/);
    expect(engine.mixLights([{ color: 'red', intensity: 5 }]).ok).toBe(false);
    expect(engine.mixLights(Array.from({ length: 17 }, () => ({ color: 'red', intensity: 0.1 }))).ok).toBe(false);
  });
});
