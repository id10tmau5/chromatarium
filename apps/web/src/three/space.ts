// =============================================================================
// Name:             space.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Where colors sit in the 3D views. OKLab is laid out with
//                   lightness as height (black at the bottom, white at the
//                   top) and the a/b axes as the floor, so hue goes around
//                   and colorfulness goes outward. Pure math, no three.js,
//                   so it is shared by the scene, the autopilot and tests.
// Requirements:     TypeScript 6.0+
// Associated Files: color-space.ts, rig.ts, ../autopilot/flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** A point or direction in the 3D world: [x, y, z]. */
export type Vec3 = readonly [number, number, number];

/** OKLab coordinates. */
export interface Lab {
  readonly l: number;
  readonly a: number;
  readonly b: number;
}

/** OKLCH coordinates (hue in degrees). */
export interface Lch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** World units per OKLab a/b unit (sRGB reaches about ±0.32 → ±1.6). */
export const AB_SCALE = 5;
/** World units per OKLab lightness unit (black at −2, white at +2). */
export const L_SCALE = 4;
/** How far outside the sRGB solid the reticle may roam (chroma). */
export const MAX_CHROMA = 0.4;

/** OKLab → world position. */
export function labToWorld({ l, a, b }: Lab): Vec3 {
  return [a * AB_SCALE, (l - 0.5) * L_SCALE, b * AB_SCALE];
}

/** World position → OKLab. */
export function worldToLab([x, y, z]: Vec3): Lab {
  return { l: y / L_SCALE + 0.5, a: x / AB_SCALE, b: z / AB_SCALE };
}

/** OKLab → OKLCH (hue 0–360, 0 for grays). */
export function labToLch({ l, a, b }: Lab): Lch {
  const c = Math.hypot(a, b);
  const h = c < 1e-9 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { l, c, h };
}

/** OKLCH → OKLab. */
export function lchToLab({ l, c, h }: Lch): Lab {
  const rad = (h * Math.PI) / 180;
  return { l, a: c * Math.cos(rad), b: c * Math.sin(rad) };
}

/**
 * Keeps a world position inside the explorable space: lightness 0–1 and
 * chroma at most MAX_CHROMA. Reusable wherever the reticle moves.
 */
export function clampToSpace(position: Vec3): Vec3 {
  const lab = worldToLab(position);
  const lch = labToLch(lab);
  const l = Math.min(1, Math.max(0, lch.l));
  const c = Math.min(MAX_CHROMA, lch.c);
  return labToWorld(lchToLab({ l, c, h: lch.h }));
}

/** Vector helpers (small, so the pure modules don't need three.js). */
export const vec = {
  add: (p: Vec3, q: Vec3): Vec3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]],
  sub: (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]],
  scale: (p: Vec3, k: number): Vec3 => [p[0] * k, p[1] * k, p[2] * k],
  length: (p: Vec3): number => Math.hypot(p[0], p[1], p[2]),
  lerp: (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t],
};
