// =============================================================================
// Name:             LightLab.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Light Lab (a Dive mode): up to three colored lights on a
//                   white sphere, each with a color and an intensity. The
//                   engine mixes them as real light adds (in linear light)
//                   and the result can be used like any other color. Every
//                   light is set by typing or with the browser's color
//                   picker; nothing needs a mouse.
// Requirements:     React 19
// Associated Files: ../../three/light-lab.ts, ../space/ReticleReadout.tsx,
//                   ../../../../../crates/chromatarium-core/src/mix.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine, LightInput } from '@chromatarium/core-wasm';
import { t } from '@chromatarium/i18n';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { createLightLab, type LightLabContent, type SceneLight } from '../../three/light-lab';
import type { Stage } from '../../three/stage';
import { StageView } from '../../three/StageView';
import { BackendNote } from '../space/BackendNote';
import { ReticleReadout } from '../space/ReticleReadout';

/** The starting lights: the three primaries, which mix to white. */
export const DEFAULT_LIGHTS: readonly LightInput[] = [
  { color: '#FF0000', intensity: 1 },
  { color: '#00FF00', intensity: 1 },
  { color: '#0000FF', intensity: 1 },
];
/** The slider's range (the engine accepts up to 4). */
const MAX_SLIDER = 2;

/** Each light as the scene needs it, plus any error with its color text. */
export function resolveLights(engine: Engine, lights: readonly LightInput[]): { scene: SceneLight[]; errors: (string | null)[]; valid: LightInput[] } {
  const scene: SceneLight[] = [];
  const errors: (string | null)[] = [];
  const valid: LightInput[] = [];
  for (const light of lights) {
    const parsed = engine.analyze(light.color);
    if (parsed.ok) {
      scene.push({ css: parsed.value.css, intensity: light.intensity });
      errors.push(null);
      valid.push(light);
    } else {
      // An unreadable light is switched off until it's fixed.
      scene.push({ css: '#000000', intensity: 0 });
      errors.push(parsed.error);
    }
  }
  return { scene, errors, valid };
}

/** One light's controls. */
function LightControls({ index, light, error, onChange }: { index: number; light: LightInput; error: string | null; onChange: (light: LightInput) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(light.color);
  // Show outside changes (Reset) in the text box.
  const [shown, setShown] = useState(light.color);
  if (shown !== light.color) {
    setShown(light.color);
    setDraft(light.color);
  }
  const hex = /^#[0-9a-f]{6}$/i.test(light.color) ? light.color : '#000000';
  return (
    <fieldset className="light">
      <legend className="light__legend">{t('light.light', { n: index + 1 })}</legend>
      <div className="light__row">
        <label className="visually-hidden" htmlFor={`${id}-pick`}>
          {t('light.pick', { n: index + 1 })}
        </label>
        <input id={`${id}-pick`} type="color" className="light__picker" value={hex.toLowerCase()} onChange={(e) => onChange({ ...light, color: e.target.value.toUpperCase() })} />
        <label className="light__field">
          <span className="label">{t('light.color')}</span>
          <input
            className="input mono"
            value={draft}
            aria-invalid={error ? 'true' : 'false'}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => onChange({ ...light, color: draft.trim() })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onChange({ ...light, color: draft.trim() });
              }
            }}
          />
        </label>
      </div>
      <label className="light__field">
        <span className="label">
          {t('light.intensity')} <span className="mono">{light.intensity.toFixed(2)}</span>
        </span>
        <input type="range" min={0} max={MAX_SLIDER} step={0.05} value={light.intensity} onChange={(e) => onChange({ ...light, intensity: Number(e.target.value) })} />
      </label>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Light Lab. */
export function LightLab() {
  const { engine, color, settings, ui } = useServices();
  const lowercase = useStore(settings.store, (s) => s.effective.output.hexCase === 'lower');
  const [lights, setLights] = useState<readonly LightInput[]>(DEFAULT_LIGHTS);
  const [scene, setScene] = useState<{ stage: Stage | null; content: LightLabContent | null }>({ stage: null, content: null });
  const resolved = useMemo(() => resolveLights(engine, lights), [engine, lights]);
  const mix = useMemo(() => engine.mixLights(resolved.valid, lowercase), [engine, resolved, lowercase]);

  useEffect(() => {
    scene.content?.setLights(resolved.scene);
  }, [scene.content, resolved]);

  const onReady = useCallback((stage: Stage | null, content: LightLabContent | null) => setScene({ stage, content }), []);
  const makeContent = useCallback(() => createLightLab(), []);

  /** Sends the mixed color to the rest of the app. */
  const use = () => {
    if (!mix.ok) {
      return;
    }
    const result = color.setText(mix.value.info.report.hex, 'lightLab');
    ui.announce(result.ok ? t('stage.used', { description: result.value.report.description, hex: result.value.report.hex }) : result.error);
  };

  return (
    <>
      <p className="space-tool__intro">{t('light.intro')}</p>
      <div className="space-tool__controls" data-tour="light-lab">
        <ReticleReadout title={t('light.mix')} info={mix.ok ? mix.value.info : null} onUse={use}>
          {mix.ok && mix.value.clipped && (
            <p className="picker__note" role="note">
              {t('light.clipped')}
            </p>
          )}
          {!mix.ok && (
            <p className="error-text" role="alert">
              {mix.error}
            </p>
          )}
        </ReticleReadout>
        <div className="lights">
          {lights.map((light, i) => (
            <LightControls
              key={i}
              index={i}
              light={light}
              error={resolved.errors[i] ?? null}
              onChange={(next) => setLights((all) => all.map((l, j) => (j === i ? next : l)))}
            />
          ))}
        </div>
        <button type="button" className="button" onClick={() => setLights(DEFAULT_LIGHTS)}>
          {t('light.reset')}
        </button>
      </div>
      <div className="space-tool__stage">
        <StageView label={t('light.label')} makeContent={makeContent} onReady={onReady} fixedPivot rig={{ pivot: [0, 0, 0], yaw: 0, pitch: 0.15, distance: 4.2 }} />
      </div>
      <BackendNote stage={scene.stage} />
    </>
  );
}
