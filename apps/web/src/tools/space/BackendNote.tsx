// =============================================================================
// Name:             BackendNote.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      A small note saying which graphics API is drawing
//                   (WebGPU or WebGL2), so people (and bug reports) know.
// Requirements:     React 19
// Associated Files: ../../three/stage.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import type { Stage } from '../../three/stage';

/** "Drawing with WebGPU" once a stage is running. */
export function BackendNote({ stage }: { stage: Stage | null }) {
  if (!stage) {
    return null;
  }
  return <p className="space-tool__backend">{t('stage.backend', { backend: t(`stage.backend.${stage.backend}`) })}</p>;
}
