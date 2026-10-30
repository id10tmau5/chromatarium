// =============================================================================
// Name:             rig.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the camera rig and its keyboard map.
// Requirements:     Vitest 5
// Associated Files: rig.ts, ../shortcuts/shortcuts.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { STAGE_SHORTCUTS } from '../shortcuts/shortcuts';
import { clampRig, DEFAULT_RIG, fly, MAX_DISTANCE, MIN_DISTANCE, PITCH_LIMIT, poseOf, rigForKey, STAGE_KEYS, turn, zoom } from './rig';
import { vec } from './space';

describe('rig', () => {
  it('places the camera at its distance from the pivot', () => {
    const { position, target } = poseOf(DEFAULT_RIG);
    expect(vec.length(vec.sub(position, target))).toBeCloseTo(DEFAULT_RIG.distance, 9);
  });

  it('clamps pitch and distance', () => {
    expect(turn(DEFAULT_RIG, 0, 10).pitch).toBe(PITCH_LIMIT);
    expect(zoom(DEFAULT_RIG, 0.001).distance).toBe(MIN_DISTANCE);
    expect(zoom(DEFAULT_RIG, 1000).distance).toBe(MAX_DISTANCE);
    expect(clampRig({ ...DEFAULT_RIG, pivot: [0, 99, 0] }).pivot[1]).toBeCloseTo(2, 9);
  });

  it('flies relative to where the camera faces', () => {
    const facingAway = { ...DEFAULT_RIG, yaw: 0 }; // camera on +z looking toward −z
    expect(fly(facingAway, 0.1, 0, 0).pivot[2]).toBeCloseTo(-0.1, 9);
    expect(fly(facingAway, 0, 0.1, 0).pivot[0]).toBeCloseTo(0.1, 9);
    expect(fly(facingAway, 0, 0, 0.1).pivot[1]).toBeCloseTo(0.1, 9);
  });

  it('maps keys, with Shift for bigger steps, and ignores others', () => {
    const small = rigForKey(DEFAULT_RIG, 'e', false);
    const big = rigForKey(DEFAULT_RIG, 'E', true);
    expect(small && big && big.pivot[1] > small.pivot[1]).toBe(true);
    expect(rigForKey(DEFAULT_RIG, 'x', false)).toBeNull();
    expect(rigForKey(DEFAULT_RIG, '+', false)?.distance).toBeLessThan(DEFAULT_RIG.distance);
  });

  it('documents the same keys it uses', () => {
    const shown = STAGE_SHORTCUTS.flatMap((row) => row.keys.map((k) => k.toLowerCase()));
    for (const key of ['w', 'a', 's', 'd', 'e', 'q', '+']) {
      expect(shown).toContain(key);
      expect(Object.values(STAGE_KEYS).some((keys) => (keys as readonly string[]).includes(key))).toBe(true);
    }
  });
});
