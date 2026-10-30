// =============================================================================
// Name:             color-space.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The color-space scene for Dive, Shuffle, Homing and demo
//                   mode: every sRGB color as a small dot at its OKLab
//                   position (one instanced mesh, one draw call), the
//                   lightness axis from black to white, a reticle at the
//                   pivot showing the color there, and a ring marking the
//                   current color.
// Requirements:     three 0.186 (three/webgpu)
// Associated Files: stage.ts, space.ts,
//                   ../../../../crates/chromatarium-wasm/src/cloud.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import * as THREE from 'three/webgpu';
import type { Rig } from './rig';
import { labToWorld, L_SCALE, type Vec3 } from './space';
import type { StageContent } from './stage';

/** Floats per point in the engine's cloud: L, a, b, r, g, b. */
const STRIDE = 6;
/** Dot size in world units. */
const DOT_RADIUS = 0.035;

/** The color-space scene, plus the handles the views need. */
export interface ColorSpaceContent extends StageContent {
  /** Paints the reticle (the color at the pivot). */
  setReticleColor(css: string): void;
  /** Moves the "current color" ring; null hides it. */
  setMarker(position: Vec3 | null): void;
}

/** Builds the instanced dots from the engine's cloud data. */
function buildDots(cloud: Float32Array): THREE.InstancedMesh {
  const count = Math.floor(cloud.length / STRIDE);
  const geometry = new THREE.IcosahedronGeometry(DOT_RADIUS, 0);
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const o = i * STRIDE;
    const [x, y, z] = labToWorld({ l: cloud[o] ?? 0, a: cloud[o + 1] ?? 0, b: cloud[o + 2] ?? 0 });
    matrix.makeTranslation(x, y, z);
    mesh.setMatrixAt(i, matrix);
    // The cloud's r, g, b are gamma-encoded sRGB; three.js works in linear.
    color.setRGB(cloud[o + 3] ?? 0, cloud[o + 4] ?? 0, cloud[o + 5] ?? 0, THREE.SRGBColorSpace);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  return mesh;
}

/** The lightness axis (black at the bottom, white at the top) and a faint floor cross. */
function buildAxes(): THREE.LineSegments {
  const half = L_SCALE / 2;
  const positions = [0, -half, 0, 0, half, 0, -1.8, 0, 0, 1.8, 0, 0, 0, 0, -1.8, 0, 0, 1.8];
  const colors = [0, 0, 0, 1, 1, 1, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
}

/** Creates the color-space scene from the engine's cloud. */
export function createColorSpace(cloud: Float32Array): ColorSpaceContent {
  const root = new THREE.Group();
  const dots = buildDots(cloud);
  const axes = buildAxes();

  // Reticle: a solid core in the pivot's color inside a wire cage that
  // stays visible on any background.
  const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x808080 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 12), coreMaterial);
  const cage = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }));
  const reticle = new THREE.Group();
  reticle.add(core, cage);

  // Marker: a ring around the current color's position, facing the camera.
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  marker.visible = false;

  root.add(dots, axes, reticle, marker);
  let invalidate = () => undefined as void;
  const disposables: { dispose(): void }[] = [dots.geometry, dots.material as THREE.Material, axes.geometry, axes.material as THREE.Material, core.geometry, coreMaterial, cage.geometry, cage.material, marker.geometry, marker.material];

  return {
    root,
    bind(fn) {
      invalidate = fn;
    },
    frame(rig: Rig) {
      reticle.position.set(...rig.pivot);
      // Face the ring toward the camera so it reads as a circle.
      marker.rotation.set(0, rig.yaw, 0);
      marker.rotateX(-rig.pitch);
    },
    setReticleColor(css: string) {
      coreMaterial.color.set(css);
      invalidate();
    },
    setMarker(position: Vec3 | null) {
      marker.visible = position !== null;
      if (position) {
        marker.position.set(...position);
      }
      invalidate();
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
