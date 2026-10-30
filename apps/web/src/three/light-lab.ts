// =============================================================================
// Name:             light-lab.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Light Lab scene (a Dive mode): a matte white sphere
//                   lit by up to three colored lights, each shown as a small
//                   glowing bulb. Where the lights overlap their colors add,
//                   as real light does; the panel shows the exact mix from
//                   the color engine.
// Requirements:     three 0.186 (three/webgpu)
// Associated Files: stage.ts, ../tools/dive/LightLabPanel.tsx,
//                   ../../../../crates/chromatarium-core/src/mix.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import * as THREE from 'three/webgpu';
import type { StageContent } from './stage';

/** One light as the scene draws it. */
export interface SceneLight {
  /** A CSS color the browser can paint (from the engine). */
  readonly css: string;
  /** Brightness, 0–4 (1 is full). */
  readonly intensity: number;
}

/** The Light Lab scene, plus its handle. */
export interface LightLabContent extends StageContent {
  /** Updates the lights (missing entries switch off). */
  setLights(lights: readonly SceneLight[]): void;
}

/** Where the three lights sit: in front, spread around the sphere. */
export const LIGHT_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-2.2, 1.6, 2.4],
  [2.2, 1.6, 2.4],
  [0, -2.4, 2.4],
];
/** Light strength at intensity 1 (no distance falloff, so it reads cleanly). */
const LIGHT_POWER = 2.2;

/** Creates the Light Lab scene. */
export function createLightLab(): LightLabContent {
  const root = new THREE.Group();
  const sphereMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), sphereMaterial);
  root.add(sphere);

  const bulbGeometry = new THREE.SphereGeometry(0.09, 16, 8);
  const lights = LIGHT_POSITIONS.map((position) => {
    const light = new THREE.PointLight(0xffffff, 0, 0, 0);
    light.position.set(...position);
    const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulb = new THREE.Mesh(bulbGeometry, bulbMaterial);
    bulb.position.set(...position);
    root.add(light, bulb);
    return { light, bulb, bulbMaterial };
  });

  let invalidate = () => undefined as void;
  return {
    root,
    bind(fn) {
      invalidate = fn;
    },
    setLights(next) {
      lights.forEach(({ light, bulb, bulbMaterial }, i) => {
        const wanted = next[i];
        const on = wanted !== undefined && wanted.intensity > 0;
        light.intensity = on ? wanted.intensity * LIGHT_POWER : 0;
        bulb.visible = on;
        if (wanted) {
          light.color.set(wanted.css);
          bulbMaterial.color.set(wanted.css);
        }
      });
      invalidate();
    },
    dispose() {
      sphere.geometry.dispose();
      sphereMaterial.dispose();
      bulbGeometry.dispose();
      for (const { bulbMaterial } of lights) {
        bulbMaterial.dispose();
      }
    },
  };
}
