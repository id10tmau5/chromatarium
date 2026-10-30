// =============================================================================
// Name:             flight.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the autopilot: flight planning, sampling, and one-at-a-time running.
// Requirements:     Vitest 5
// Associated Files: flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_RIG } from '../three/rig';
import { Autopilot, easeInOutCubic, MAX_FLIGHT_MS, MIN_FLIGHT_MS, planFlight, sampleFlight } from './flight';

describe('planFlight', () => {
  it('scales duration with distance within limits, or jumps when instant', () => {
    const near = planFlight(DEFAULT_RIG, [0.01, 0, 0], { instant: false });
    const far = planFlight(DEFAULT_RIG, [1.5, 2, -1.5], { instant: false });
    expect(near.duration).toBeGreaterThanOrEqual(MIN_FLIGHT_MS);
    expect(far.duration).toBeGreaterThan(near.duration);
    expect(far.duration).toBeLessThanOrEqual(MAX_FLIGHT_MS);
    expect(planFlight(DEFAULT_RIG, [1, 1, 1], { instant: true }).duration).toBe(0);
  });

  it('starts where it was, ends on the target, and pulls back mid-way', () => {
    const flight = planFlight(DEFAULT_RIG, [1, 1, 0], { instant: false });
    expect(sampleFlight(flight, 0).pivot).toEqual(DEFAULT_RIG.pivot);
    expect(sampleFlight(flight, flight.duration).pivot).toEqual(flight.to.pivot);
    const mid = sampleFlight(flight, flight.duration / 2);
    const straight = (DEFAULT_RIG.distance + flight.to.distance) / 2;
    expect(mid.distance).toBeGreaterThan(straight);
  });

  it('eases smoothly', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 9);
  });
});

describe('Autopilot', () => {
  it('arrives exactly once, then idles', () => {
    const pilot = new Autopilot();
    const arrived = vi.fn();
    const flight = planFlight(DEFAULT_RIG, [1, 0, 0], { instant: false });
    pilot.start(flight, 1000, arrived);
    expect(pilot.busy).toBe(true);
    expect(pilot.update(1000 + flight.duration / 2)).not.toBeNull();
    expect(arrived).not.toHaveBeenCalled();
    expect(pilot.update(1000 + flight.duration)?.pivot).toEqual(flight.to.pivot);
    expect(arrived).toHaveBeenCalledTimes(1);
    expect(pilot.update(99_999)).toBeNull();
    expect(pilot.busy).toBe(false);
  });

  it('drops a replaced or cancelled flight without arriving', () => {
    const pilot = new Autopilot();
    const first = vi.fn();
    pilot.start(planFlight(DEFAULT_RIG, [1, 0, 0], { instant: false }), 0, first);
    pilot.start(planFlight(DEFAULT_RIG, [0, 1, 0], { instant: false }), 0);
    pilot.update(10_000);
    expect(first).not.toHaveBeenCalled();
    const second = vi.fn();
    pilot.start(planFlight(DEFAULT_RIG, [0, 1, 0], { instant: false }), 0, second);
    pilot.cancel();
    pilot.update(10_000);
    expect(second).not.toHaveBeenCalled();
  });
});
