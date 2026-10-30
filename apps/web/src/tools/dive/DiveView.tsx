// =============================================================================
// Name:             DiveView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Dive: fly freely through the 3D color space and keep any
//                   shade you find. Light Lab is Dive's second mode, chosen
//                   with the mode links (#/dive?m=light).
// Requirements:     React 19
// Associated Files: LightLab.tsx, ../space/useSpaceStage.ts,
//                   ../../three/StageView.tsx, ../space/space.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { toHash, type DiveMode } from '../../app/routes';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { StageView } from '../../three/StageView';
import { useReticle } from '../../three/useReticle';
import { BackendNote } from '../space/BackendNote';
import { ReticleReadout } from '../space/ReticleReadout';
import { positionOf, useSpaceStage } from '../space/useSpaceStage';
import { LightLab } from './LightLab';

/** Links between Dive's modes; the current one is marked. */
function ModeLinks({ mode }: { mode: DiveMode }) {
  return (
    <nav aria-label={t('dive.modes')}>
      <ul className="segmented-links">
        {(['fly', 'light'] as const).map((m) => (
          <li key={m}>
            <a className="segmented-links__link" href={toHash({ name: 'dive', mode: m })} aria-current={mode === m ? 'page' : undefined}>
              {t(`dive.mode.${m}`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Free flight through the color space. */
function Fly() {
  const { engine, color, settings, ui } = useServices();
  const lowercase = useStore(settings.store, (s) => s.effective.output.hexCase === 'lower');
  const space = useSpaceStage();
  const reticle = useReticle(engine, space.stage, space.scene, lowercase);

  /** Sends the reticle's color to the rest of the app. */
  const use = () => {
    if (!reticle) {
      return;
    }
    // The exact OKLCH at the reticle (not a rounded hex), so nothing shifts.
    const result = color.setLch(reticle.oklch, 'dive');
    ui.announce(result.ok ? t('stage.used', { description: result.value.report.description, hex: result.value.report.hex }) : result.error);
  };

  return (
    <>
      <p className="space-tool__intro">{t('dive.intro')}</p>
      <div className="space-tool__controls" data-tour="dive-use">
        <ReticleReadout title={t('stage.reticle')} info={reticle} onUse={use} />
        <button type="button" className="button" disabled={!space.stage} onClick={() => space.stage?.flyTo(positionOf(color.store.get().current.info))}>
          {t('stage.flyCurrent')}
        </button>
      </div>
      <div className="space-tool__stage" data-tour="dive-stage">
        <StageView label={t('dive.label')} makeContent={space.makeContent} onReady={space.onReady} />
      </div>
      <BackendNote stage={space.stage} />
    </>
  );
}

/** Dive, in either mode. */
export function DiveView({ mode }: { mode: DiveMode }) {
  return (
    <div className="space-tool">
      <header className="space-tool__header">
        <h1 className="space-tool__title">{mode === 'light' ? t('dive.mode.light') : t('dive.title')}</h1>
        <ModeLinks mode={mode} />
      </header>
      {mode === 'light' ? <LightLab key="light" /> : <Fly key="fly" />}
    </div>
  );
}
