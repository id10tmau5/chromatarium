// =============================================================================
// Name:             color.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the color service: undo/redo, history cap,
//                   merging of continuous moves, and random seeds.
// Requirements:     Vitest 5
// Associated Files: color.ts, ../test/helpers.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createStubEngine } from '@chromatarium/core-wasm/stub';
import { describe, expect, it } from 'vitest';
import { COALESCE_MS, MAX_HISTORY, START_COLOR, createColorService, pickRandom, randomSeed } from './color';

/** A service with a controllable clock. */
function setup(initial?: string) {
  let clock = 1_000;
  const engine = createStubEngine();
  const service = createColorService(engine, { ...(initial ? { initial } : {}), now: () => clock });
  return { engine, service, tick: (ms: number) => (clock += ms) };
}

describe('createColorService', () => {
  it('starts on the start color, or falls back when the given one is invalid', () => {
    expect(setup().service.store.get().current.info.report.hex).toBe(START_COLOR);
    expect(setup('not a color').service.store.get().current.info.report.hex).toBe(START_COLOR);
    expect(setup('#FF0000').service.store.get().current.info.report.hex).toBe('#FF0000');
  });

  it('undoes and redoes, and a new change clears redo', () => {
    const { service } = setup();
    service.setText('#FF0000');
    service.setText('#00FF00');
    service.undo();
    expect(service.store.get().current.info.report.hex).toBe('#FF0000');
    service.redo();
    expect(service.store.get().current.info.report.hex).toBe('#00FF00');
    service.undo();
    service.setText('#0000FF');
    expect(service.store.get().future).toHaveLength(0);
  });

  it('does nothing on undo with no history, and rejects bad input without a step', () => {
    const { service } = setup();
    const before = service.store.get();
    service.undo();
    expect(service.store.get()).toBe(before);
    expect(service.setText('nope').ok).toBe(false);
    expect(service.store.get().past).toHaveLength(0);
  });

  it('merges quick slider moves into one undo step', () => {
    const { service, tick } = setup();
    const lch = service.store.get().current.lch;
    service.setLch({ ...lch, l: 0.5 }, 'slider');
    tick(COALESCE_MS - 1);
    service.setLch({ ...lch, l: 0.6 }, 'slider');
    expect(service.store.get().past).toHaveLength(1);
    tick(COALESCE_MS);
    service.setLch({ ...lch, l: 0.7 }, 'slider');
    expect(service.store.get().past).toHaveLength(2);
  });

  it('caps history', () => {
    const { service } = setup();
    for (let i = 0; i < MAX_HISTORY + 20; i++) {
      service.setText(`#${(i * 997).toString(16).padStart(6, '0').slice(-6)}`);
    }
    expect(service.store.get().past).toHaveLength(MAX_HISTORY);
  });

  it('refresh switches hex case in place', () => {
    const { service } = setup();
    service.refresh(true);
    expect(service.store.get().current.info.report.hex).toBe(START_COLOR.toLowerCase());
    expect(service.store.get().past).toHaveLength(0);
  });
});

describe('random', () => {
  it('produces JavaScript-safe whole-number seeds', () => {
    for (let i = 0; i < 200; i++) {
      const seed = randomSeed();
      expect(Number.isSafeInteger(seed) && seed >= 0).toBe(true);
    }
  });

  it('pickRandom makes a new current color', () => {
    const { engine, service } = setup();
    const result = pickRandom(engine, service);
    expect(result.ok).toBe(true);
    expect(service.store.get().current.source).toBe('random');
  });
});
