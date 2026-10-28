// =============================================================================
// Name:             ShuffleView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Shuffle: the autopilot flies to a random color, which is
//                   revealed (named, announced and made current) only when
//                   the camera lands. Reduced motion or "skip animations"
//                   jumps straight there.
// Requirements:     React 19
// Associated Files: ../space/useSpaceStage.ts, ../../autopilot/flight.ts,
//                   ../../state/color.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { randomSeed } from '../../state/color';
import { StageView } from '../../three/StageView';
import { BackendNote } from '../space/BackendNote';
import { positionOf, useSpaceStage } from '../space/useSpaceStage';

/** What the panel says. */
type Phase = { readonly kind: 'idle' } | { readonly kind: 'flying' } | { readonly kind: 'landed'; readonly text: string } | { readonly kind: 'error'; readonly text: string };

/** Shuffle. */
export function ShuffleView() {
  const { engine, color, ui } = useServices();
  const space = useSpaceStage();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  /** Picks a random color and flies to it. */
  const shuffle = () => {
    const stage = space.stage;
    if (!stage) {
      return;
    }
    const random = engine.randomColors(randomSeed(), 1);
    const hex = random.ok ? random.value.colors[0] : undefined;
    const info = hex ? engine.analyze(hex) : null;
    if (!hex || !info?.ok) {
      setPhase({ kind: 'error', text: random.ok ? (info && !info.ok ? info.error : '') : random.error });
      return;
    }
    setPhase({ kind: 'flying' });
    stage.flyTo(positionOf(info.value), () => {
      const result = color.setText(hex, 'shuffle');
      const text = result.ok ? t('shuffle.revealed', { description: result.value.report.description, hex: result.value.report.hex }) : result.error;
      setPhase({ kind: result.ok ? 'landed' : 'error', text });
      ui.announce(text);
    });
  };

  return (
    <div className="space-tool">
      <header className="space-tool__header">
        <h1 className="space-tool__title">{t('shuffle.title')}</h1>
      </header>
      <p className="space-tool__intro">{t('shuffle.intro')}</p>
      <div className="space-tool__controls" data-tour="shuffle-button">
        <button type="button" className="button button--primary button--large" disabled={!space.stage || phase.kind === 'flying'} onClick={shuffle}>
          {t('shuffle.button')}
        </button>
        <p className={phase.kind === 'error' ? 'error-text' : 'space-tool__status'} role="status">
          {phase.kind === 'flying' ? t('shuffle.flying') : phase.kind === 'idle' ? '' : phase.text}
        </p>
      </div>
      <div className="space-tool__stage">
        <StageView label={t('shuffle.label')} makeContent={space.makeContent} onReady={space.onReady} />
      </div>
      <BackendNote stage={space.stage} />
    </div>
  );
}
