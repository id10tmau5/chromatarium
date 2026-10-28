// =============================================================================
// Name:             useReticle.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Reads out the color at the reticle while the camera
//                   moves: converts the pivot to OKLCH, asks the engine to
//                   describe it (gamut-mapped for display), paints the
//                   reticle, and returns the description. Throttled, so a
//                   60 fps flight costs a handful of engine calls.
// Requirements:     React 19
// Associated Files: StageView.tsx, color-space.ts, space.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ColorInfo, Engine } from '@chromatarium/core-wasm';
import { useEffect, useState } from 'react';
import type { ColorSpaceContent } from './color-space';
import type { Rig } from './rig';
import { labToLch, worldToLab } from './space';
import type { Stage } from './stage';

/** Readouts per second at most. */
const READS_PER_SECOND = 10;

/** OKLCH numbers the engine accepts for a rig's pivot. */
export function pivotLch(rig: Rig): { l: number; c: number; h: number } {
  const lch = labToLch(worldToLab(rig.pivot));
  return { l: Math.min(1, Math.max(0, lch.l)), c: Math.min(0.5, Math.max(0, lch.c)), h: lch.h };
}

/** The color at the reticle, kept current while the stage runs. */
export function useReticle(engine: Engine, stage: Stage | null, scene: ColorSpaceContent | null, lowercase: boolean): ColorInfo | null {
  const [info, setInfo] = useState<ColorInfo | null>(null);
  useEffect(() => {
    if (!stage || !scene) {
      return;
    }
    let timer = 0;
    let pending: Rig | null = stage.rig;
    /** Describes the latest rig and schedules the next read. */
    const read = () => {
      timer = 0;
      if (!pending) {
        return;
      }
      const { l, c, h } = pivotLch(pending);
      pending = null;
      const result = engine.analyzeOklch(l, c, h, lowercase);
      if (result.ok) {
        scene.setReticleColor(result.value.css);
        setInfo(result.value);
      }
    };
    const unsubscribe = stage.subscribe((rig) => {
      pending = rig;
      if (!timer) {
        timer = window.setTimeout(read, 1000 / READS_PER_SECOND);
      }
    });
    read();
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [engine, stage, scene, lowercase]);
  return info;
}
