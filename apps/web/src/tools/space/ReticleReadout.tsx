// =============================================================================
// Name:             ReticleReadout.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The swatch, name and hex of a color shown next to a 3D
//                   view, with an optional "Use this color" button. Reused
//                   by Dive (the color at the reticle) and Light Lab (the
//                   mixed light).
// Requirements:     React 19
// Associated Files: ../dive/DiveView.tsx, ../dive/LightLab.tsx, space.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ColorInfo } from '@chromatarium/core-wasm';
import { t } from '@chromatarium/i18n';
import type { ReactNode } from 'react';

/** Props: the color (or null while loading) and what to do with it. */
export interface ReticleReadoutProps {
  readonly title: string;
  readonly info: ColorInfo | null;
  readonly onUse?: () => void;
  readonly children?: ReactNode;
}

/** A labelled color readout. */
export function ReticleReadout({ title, info, onUse, children }: ReticleReadoutProps) {
  return (
    <section className="readout" aria-label={title}>
      <h2 className="label">{title}</h2>
      <div className="readout__row">
        <span className="readout__swatch" style={info ? { background: info.css } : undefined} aria-hidden="true" />
        <div className="readout__text">
          <p className="readout__name">{info ? info.report.description : '…'}</p>
          <p className="readout__hex mono">{info ? info.report.hex : ''}</p>
        </div>
        {onUse && (
          <button type="button" className="button button--primary" disabled={!info} onClick={onUse}>
            {t('stage.use')}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
