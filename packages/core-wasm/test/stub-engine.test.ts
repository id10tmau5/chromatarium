// =============================================================================
// Name:             stub-engine.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests the test-only stub engine: it must be predictable
//                   (UI tests depend on it), honest about what it can't do,
//                   and enforce the same safety checks as the real engine.
// Requirements:     Vitest 5
// Associated Files: ../src/stub-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { createStubEngine } from '../src/stub-engine';
import fixtures from './fixtures/envelopes.json';

describe('createStubEngine', () => {
  const engine = createStubEngine();

  it('identifies itself as the stub', () => {
    expect(engine.kind).toBe('stub');
    expect(engine.version()).toContain('stub');
  });

  it('understands hex, rgb() and a few names', () => {
    for (const [input, hex] of [
      ['#3a7f8c', '#3A7F8C'],
      ['3A7', '#33AA77'],
      ['rgb(0, 128, 128)', '#008080'],
      ['teal', '#008080'],
    ] as const) {
      const result = engine.analyze(input);
      expect(result.ok && result.value.report.hex, input).toBe(hex);
    }
    expect(engine.analyze('oklch(0.5 0.1 200)').ok).toBe(false);
  });

  it('approximates OKLCH closely enough for screens', () => {
    const red = engine.analyzeOklch(0.62796, 0.25768, 29.234);
    expect(red.ok && red.value.report.hex).toBe('#FF0000');
    const wide = engine.analyzeOklch(0.7, 0.35, 50);
    expect(wide.ok && wide.value.report.in_srgb_gamut).toBe(false);
  });

  it('draws planes with gamut holes', () => {
    const plane = engine.plane(0.7, 36, 10, 0.37);
    expect(plane.ok).toBe(true);
    if (plane.ok) {
      expect(plane.value.length).toBe(36 * 10 * 4);
      expect([...plane.value.filter((_, i) => i % 4 === 3)]).toContain(0);
    }
  });

  it('validates settings shape and blocks forbidden keys', () => {
    expect(engine.validateSettings('{"ui":{"layout":"studio"}}').ok).toBe(true);
    expect(engine.validateSettings('{"__proto__":{}}').ok).toBe(false);
    expect(engine.validateSettings('{"nope":1}').ok).toBe(false);
    expect(engine.validateSettings('{"ui":{"layout":"neon"}}').ok).toBe(false);
    expect(engine.validateSettings('not json').ok).toBe(false);
    expect(engine.defaultSettings().ui.layout).toBe('observatory');
  });

  it('is deterministic for random colors', () => {
    expect(engine.randomColors(5, 3)).toEqual(engine.randomColors(5, 3));
    expect(engine.randomColors(-1, 3).ok).toBe(false);
  });

  it('lists the same settings keys as the real engine', () => {
    const real = (JSON.parse(fixtures.keys) as { value: string[] }).value;
    expect([...engine.settingsKeys()]).toEqual([...real].sort());
  });

  it('samples the color space and mixes lights', () => {
    const cloud = engine.gamutCloud(3);
    expect(cloud.ok && cloud.value.length).toBe(27 * 6);
    const mix = engine.mixLights([{ color: '#FF0000', intensity: 1 }, { color: '#00FF00', intensity: 1 }]);
    expect(mix.ok && mix.value.info.report.hex).toBe('#FFFF00');
    expect(engine.mixLights([{ color: 'red', intensity: 2 }]).ok && true).toBe(true);
  });
});
