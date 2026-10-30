// =============================================================================
// Name:             rig.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The camera rig shared by every 3D view: the camera
//                   circles a pivot point (the reticle, whose color is read
//                   out) at a yaw, pitch and distance. Pointer drags turn
//                   it, the wheel zooms, and the keyboard flies the pivot
//                   through the space. Pure functions over plain data, so
//                   the autopilot can animate it and tests can check it.
// Requirements:     TypeScript 6.0+
// Associated Files: space.ts, stage.ts, ../autopilot/flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { clampToSpace, type Vec3, vec } from './space';

/** Where the camera is, as an orbit around a pivot. */
export interface Rig {
  /** The point the camera looks at (the reticle). */
  readonly pivot: Vec3;
  /** Turn around the vertical axis, in radians. */
  readonly yaw: number;
  /** Tilt up/down, in radians (positive looks down from above). */
  readonly pitch: number;
  /** Distance from the pivot. */
  readonly distance: number;
}

/** Camera position and look-at point, ready for three.js. */
export interface Pose {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Limits that keep the camera usable. */
export const PITCH_LIMIT = Math.PI / 2 - 0.05;
export const MIN_DISTANCE = 0.6;
export const MAX_DISTANCE = 14;

/** The opening view: three-quarter, slightly above, the whole space in frame. */
export const DEFAULT_RIG: Rig = { pivot: [0, 0, 0], yaw: Math.PI / 4, pitch: 0.45, distance: 7.5 };

/** Keeps a rig inside its limits. */
export function clampRig(rig: Rig): Rig {
  return {
    pivot: clampToSpace(rig.pivot),
    yaw: rig.yaw,
    pitch: Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, rig.pitch)),
    distance: Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, rig.distance)),
  };
}

/** Camera position and target for a rig. */
export function poseOf(rig: Rig): Pose {
  const { pivot, yaw, pitch, distance } = rig;
  const offset: Vec3 = [Math.sin(yaw) * Math.cos(pitch) * distance, Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance];
  return { position: vec.add(pivot, offset), target: pivot };
}

/** Turns the camera (drag or arrow keys). */
export function turn(rig: Rig, dYaw: number, dPitch: number): Rig {
  return clampRig({ ...rig, yaw: rig.yaw + dYaw, pitch: rig.pitch + dPitch });
}

/** Zooms by a factor (below 1 moves closer). */
export function zoom(rig: Rig, factor: number): Rig {
  return clampRig({ ...rig, distance: rig.distance * factor });
}

/**
 * Flies the pivot relative to the view: forward/back along where the camera
 * faces (flattened to the floor), right/left, and up/down in lightness.
 */
export function fly(rig: Rig, forward: number, right: number, up: number): Rig {
  const ahead: Vec3 = [-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw)];
  const side: Vec3 = [Math.cos(rig.yaw), 0, -Math.sin(rig.yaw)];
  const move = vec.add(vec.add(vec.scale(ahead, forward), vec.scale(side, right)), [0, up, 0]);
  return clampRig({ ...rig, pivot: vec.add(rig.pivot, move) });
}

/** Which keys do what in a 3D view (shown in the help text and cheat sheet). */
export const STAGE_KEYS = {
  forward: ['w', 'W'],
  back: ['s', 'S'],
  left: ['a', 'A'],
  right: ['d', 'D'],
  up: ['e', 'E', 'PageUp'],
  down: ['q', 'Q', 'PageDown'],
  turnLeft: ['ArrowLeft'],
  turnRight: ['ArrowRight'],
  tiltUp: ['ArrowUp'],
  tiltDown: ['ArrowDown'],
  zoomIn: ['+', '='],
  zoomOut: ['-', '_'],
} as const;

/** Step sizes for one key press; Shift makes them larger. */
const STEP = { move: 0.12, turn: 0.08, zoom: 0.9 };

/** Applies one key press to a rig; returns null for keys it doesn't use. */
export function rigForKey(rig: Rig, key: string, shift: boolean): Rig | null {
  const k = shift ? 3 : 1;
  const is = (list: readonly string[]) => list.includes(key);
  if (is(STAGE_KEYS.forward)) return fly(rig, STEP.move * k, 0, 0);
  if (is(STAGE_KEYS.back)) return fly(rig, -STEP.move * k, 0, 0);
  if (is(STAGE_KEYS.left)) return fly(rig, 0, -STEP.move * k, 0);
  if (is(STAGE_KEYS.right)) return fly(rig, 0, STEP.move * k, 0);
  if (is(STAGE_KEYS.up)) return fly(rig, 0, 0, STEP.move * k);
  if (is(STAGE_KEYS.down)) return fly(rig, 0, 0, -STEP.move * k);
  if (is(STAGE_KEYS.turnLeft)) return turn(rig, -STEP.turn * k, 0);
  if (is(STAGE_KEYS.turnRight)) return turn(rig, STEP.turn * k, 0);
  if (is(STAGE_KEYS.tiltUp)) return turn(rig, 0, STEP.turn * k);
  if (is(STAGE_KEYS.tiltDown)) return turn(rig, 0, -STEP.turn * k);
  if (is(STAGE_KEYS.zoomIn)) return zoom(rig, STEP.zoom ** k);
  if (is(STAGE_KEYS.zoomOut)) return zoom(rig, 1 / STEP.zoom ** k);
  return null;
}
