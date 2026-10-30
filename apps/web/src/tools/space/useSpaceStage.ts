// =============================================================================
// Name:             useSpaceStage.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Shared by every color-space view (Dive, Shuffle, Homing,
//                   demo mode): builds the scene from one batched engine
//                   call, keeps hold of the running stage, and keeps the
//                   "current color" ring on the color in use.
// Requirements:     React 19
// Associated Files: ../../three/StageView.tsx, ../../three/color-space.ts,
//                   ../../three/space.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ColorInfo } from '@chromatarium/core-wasm';
import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { createColorSpace, type ColorSpaceContent } from '../../three/color-space';
import { labToWorld, lchToLab, type Vec3 } from '../../three/space';
import type { Stage } from '../../three/stage';

/** Grid steps per channel: 26³ ≈ 17,600 dots, or 16³ = 4,096 in low-power mode. */
export const CLOUD_STEPS = { normal: 26, lowPower: 16 } as const;

/** The world position of a described color (where it really is, even outside sRGB). */
export function positionOf(info: ColorInfo): Vec3 {
  return labToWorld(lchToLab(info.oklch));
}

/** Handles for a color-space view. */
export interface SpaceStage {
  readonly stage: Stage | null;
  readonly scene: ColorSpaceContent | null;
  readonly makeContent: () => ColorSpaceContent;
  readonly onReady: (stage: Stage | null, scene: ColorSpaceContent | null) => void;
}

/** Sets up a color-space view. */
export function useSpaceStage(): SpaceStage {
  const { engine, color } = useServices();
  const [handles, setHandles] = useState<{ stage: Stage | null; scene: ColorSpaceContent | null }>({ stage: null, scene: null });
  const current = useStore(color.store, (s) => s.current.info);

  const makeContent = useCallback(() => {
    const lowPower = document.documentElement.dataset['lowPower'] === 'true';
    const cloud = engine.gamutCloud(lowPower ? CLOUD_STEPS.lowPower : CLOUD_STEPS.normal);
    if (!cloud.ok) {
      throw new Error(cloud.error);
    }
    return createColorSpace(cloud.value);
  }, [engine]);

  const onReady = useCallback((stage: Stage | null, scene: ColorSpaceContent | null) => setHandles({ stage, scene }), []);

  // The ring follows the color in use.
  useEffect(() => {
    handles.scene?.setMarker(positionOf(current));
  }, [handles.scene, current]);

  return { ...handles, makeContent, onReady };
}
