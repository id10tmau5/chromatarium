// =============================================================================
// Name:             HomingView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Homing: type any color code or name and the autopilot
//                   flies the camera to where that color sits. Colors
//                   outside what screens can show are still flown to (they
//                   sit outside the cloud of dots). The color becomes
//                   current on arrival.
// Requirements:     React 19
// Associated Files: ../space/useSpaceStage.ts, ../../autopilot/flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useId, useState, type FormEvent } from 'react';
import { useServices } from '../../app/services';
import { StageView } from '../../three/StageView';
import { BackendNote } from '../space/BackendNote';
import { positionOf, useSpaceStage } from '../space/useSpaceStage';

/** What the panel says. */
type Phase = { readonly kind: 'idle' } | { readonly kind: 'flying'; readonly hex: string } | { readonly kind: 'arrived'; readonly text: string } | { readonly kind: 'error'; readonly text: string };

/** Homing. */
export function HomingView() {
  const { engine, color, ui } = useServices();
  const space = useSpaceStage();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const inputId = useId();
  const hintId = useId();

  /** Validates the text and starts the flight. */
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = text.trim();
    if (!input) {
      setPhase({ kind: 'error', text: t('homing.empty') });
      return;
    }
    const info = engine.analyze(input);
    if (!info.ok) {
      setPhase({ kind: 'error', text: info.error });
      return;
    }
    if (!space.stage) {
      return;
    }
    setPhase({ kind: 'flying', hex: info.value.report.hex });
    space.stage.flyTo(positionOf(info.value), () => {
      const result = color.setText(input, 'homing');
      const message = result.ok ? t('homing.arrived', { description: result.value.report.description, hex: result.value.report.hex }) : result.error;
      setPhase({ kind: result.ok ? 'arrived' : 'error', text: message });
      ui.announce(message);
    });
  };

  return (
    <div className="space-tool">
      <header className="space-tool__header">
        <h1 className="space-tool__title">{t('homing.title')}</h1>
      </header>
      <form className="space-tool__controls homing" onSubmit={submit} data-tour="homing-input" noValidate>
        <label className="label" htmlFor={inputId}>
          {t('homing.input')}
        </label>
        <div className="color-input__row">
          <input
            id={inputId}
            className="input mono"
            value={text}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hintId}
            aria-invalid={phase.kind === 'error' ? 'true' : 'false'}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="button button--primary" disabled={!space.stage || phase.kind === 'flying'}>
            {t('homing.go')}
          </button>
        </div>
        <p id={hintId} className="label">
          {t('homing.hint')}
        </p>
        <p className={phase.kind === 'error' ? 'error-text' : 'space-tool__status'} role="status">
          {phase.kind === 'flying' ? t('homing.flying', { hex: phase.hex }) : phase.kind === 'idle' ? '' : phase.text}
        </p>
      </form>
      <div className="space-tool__stage">
        <StageView label={t('homing.label')} makeContent={space.makeContent} onReady={space.onReady} />
      </div>
      <BackendNote stage={space.stage} />
    </div>
  );
}
