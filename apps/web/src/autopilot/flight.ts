// =============================================================================
// Name:             flight.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The autopilot (D-012): one engine that flies the camera
//                   to a target. Shuffle, Homing and demo mode differ only
//                   in where the target comes from. A flight eases the pivot
//                   to the target while the camera pulls back and swings
//                   around mid-way, so the trip reads as a journey through
//                   the space. Time is passed in, so flights are pure and
//                   testable, and reduced motion makes them instant.
// Requirements:     TypeScript 6.0+
// Associated Files: ../three/rig.ts, ../three/space.ts, ../three/stage.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { clampRig, type Rig } from '../three/rig';
import { vec, type Vec3 } from '../three/space';

/** A planned flight from one rig to another. */
export interface Flight {
  readonly from: Rig;
  readonly to: Rig;
  /** Milliseconds; 0 means jump straight there. */
  readonly duration: number;
  /** How far the camera pulls back at mid-flight. */
  readonly lift: number;
}

/** Flight timing (milliseconds). */
export const MIN_FLIGHT_MS = 900;
export const MAX_FLIGHT_MS = 3200;
/** Extra milliseconds per world unit travelled. */
const MS_PER_UNIT = 650;
/** How much the camera swings around (radians) on a long flight. */
const SWING = Math.PI / 3;

/** Options for planning. */
export interface FlightOptions {
  /** True when motion is reduced or animations are skipped. */
  readonly instant: boolean;
  /** Distance to end at (defaults to a close-up). */
  readonly arriveDistance?: number;
}

/** Smooth start and stop. */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Shortest signed angle from `a` to `b`, in radians. */
function angleDelta(a: number, b: number): number {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

/**
 * Plans a flight to `target`. The camera ends looking at the target from a
 * slight angle, swung around in proportion to how far it travelled.
 */
export function planFlight(from: Rig, target: Vec3, options: FlightOptions): Flight {
  const travel = vec.length(vec.sub(target, from.pivot));
  const swing = Math.min(1, travel / 3) * SWING;
  const to = clampRig({
    pivot: target,
    yaw: from.yaw + swing,
    pitch: 0.35,
    distance: options.arriveDistance ?? 3.2,
  });
  const duration = options.instant ? 0 : Math.round(Math.min(MAX_FLIGHT_MS, MIN_FLIGHT_MS + travel * MS_PER_UNIT));
  return { from, to, duration, lift: Math.min(4, travel * 0.8) };
}

/** The rig at `elapsed` milliseconds into a flight. */
export function sampleFlight(flight: Flight, elapsed: number): Rig {
  if (flight.duration <= 0 || elapsed >= flight.duration) {
    return flight.to;
  }
  const t = Math.max(0, elapsed / flight.duration);
  const e = easeInOutCubic(t);
  const { from, to } = flight;
  return clampRig({
    pivot: vec.lerp(from.pivot, to.pivot, e),
    yaw: from.yaw + angleDelta(from.yaw, to.yaw) * e,
    pitch: from.pitch + (to.pitch - from.pitch) * e,
    // Pull back mid-flight (a sine bump), so the destination comes into view.
    distance: from.distance + (to.distance - from.distance) * e + flight.lift * Math.sin(Math.PI * t),
  });
}

/**
 * Runs one flight at a time. `update(now)` returns the rig to show, or null
 * when idle; `onArrive` fires once when a flight finishes. Starting a new
 * flight replaces the current one (its onArrive never fires).
 */
export class Autopilot {
  #flight: Flight | null = null;
  #startedAt = 0;
  #onArrive: (() => void) | null = null;

  /** True while a flight is in progress. */
  get busy(): boolean {
    return this.#flight !== null;
  }

  /** Starts a flight at time `now` (milliseconds). */
  start(flight: Flight, now: number, onArrive?: () => void): void {
    this.#flight = flight;
    this.#startedAt = now;
    this.#onArrive = onArrive ?? null;
  }

  /** Stops without arriving (for example when the user takes the controls). */
  cancel(): void {
    this.#flight = null;
    this.#onArrive = null;
  }

  /** The rig for this frame, or null when not flying. */
  update(now: number): Rig | null {
    const flight = this.#flight;
    if (!flight) {
      return null;
    }
    const rig = sampleFlight(flight, now - this.#startedAt);
    if (now - this.#startedAt >= flight.duration) {
      const done = this.#onArrive;
      this.#flight = null;
      this.#onArrive = null;
      done?.();
    }
    return rig;
  }
}
