// =============================================================================
// Name:             PickerStage.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The accessible 2D picker (D-015): text input, color
//                   plane, OKLCH sliders, and Random / Undo / Redo / Copy
//                   link. Every color the 3D tools will reach is reachable
//                   here by keyboard alone.
// Requirements:     React 19
// Associated Files: ColorInput.tsx, PlaneCanvas.tsx, Sliders.tsx, picker.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../../app/services';
import { toHash } from '../../app/routes';
import { useStore } from '../../app/store';
import { CopyButton } from '../../components/CopyButton';
import { pickRandom } from '../../state/color';
import { ColorInput } from './ColorInput';
import { PlaneCanvas } from './PlaneCanvas';
import { Sliders } from './Sliders';

/** A link that opens the Picker on the current color. */
export function shareLink(hex: string): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}${toHash({ name: 'picker', color: hex })}`;
}

/** The picker. */
export function PickerStage() {
  const { engine, color, ui } = useServices();
  const current = useStore(color.store, (s) => s.current);
  const canUndo = useStore(color.store, (s) => s.past.length > 0);
  const canRedo = useStore(color.store, (s) => s.future.length > 0);
  const report = current.info.report;

  return (
    <div className="picker">
      <div className="picker__preview" style={{ background: current.info.css }} aria-hidden="true" />
      <ColorInput />
      <PlaneCanvas />
      <Sliders />
      {!report.in_srgb_gamut && (
        <p className="picker__note" role="note">
          {t('picker.outOfGamut')}
        </p>
      )}
      <div className="picker__actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            const result = pickRandom(engine, color);
            ui.announce(result.ok ? t('output.announce', { description: result.value.report.description, hex: result.value.report.hex }) : result.error);
          }}
        >
          {t('picker.random')}
        </button>
        <button type="button" className="button" disabled={!canUndo} onClick={() => color.undo()}>
          {t('picker.undo')}
        </button>
        <button type="button" className="button" disabled={!canRedo} onClick={() => color.redo()}>
          {t('picker.redo')}
        </button>
        <CopyButton className="button" text={shareLink(report.hex)} label={t('picker.copyLinkLabel')}>
          {t('picker.copyLink')}
        </CopyButton>
      </div>
    </div>
  );
}
