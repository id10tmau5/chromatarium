// =============================================================================
// Name:             space.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for color-space coordinates.
// Requirements:     Vitest 5
// Associated Files: space.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { clampToSpace, labToLch, labToWorld, lchToLab, MAX_CHROMA, worldToLab } from './space';

describe('space', () => {
  it('puts black at the bottom, white at the top, gray on the axis', () => {
    expect(labToWorld({ l: 0, a: 0, b: 0 })).toEqual([0, -2, 0]);
    expect(labToWorld({ l: 1, a: 0, b: 0 })).toEqual([0, 2, 0]);
  });

  it('round-trips between OKLab, world and OKLCH', () => {
    const lab = { l: 0.62, a: 0.21, b: -0.08 };
    const back = worldToLab(labToWorld(lab));
    expect(back.l).toBeCloseTo(lab.l, 12);
    expect(back.a).toBeCloseTo(lab.a, 12);
    const lch = labToLch(lab);
    const again = lchToLab(lch);
    expect(again.a).toBeCloseTo(lab.a, 12);
    expect(again.b).toBeCloseTo(lab.b, 12);
    expect(labToLch({ l: 0.5, a: 0, b: 0 }).h).toBe(0);
  });

  it('keeps positions inside the explorable space', () => {
    const lab = worldToLab(clampToSpace([10, 9, -10]));
    expect(lab.l).toBeCloseTo(1, 9);
    expect(labToLch(lab).c).toBeCloseTo(MAX_CHROMA, 9);
  });
});
