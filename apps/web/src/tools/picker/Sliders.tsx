// =============================================================================
// Name:             Sliders.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      OKLCH sliders (lightness, chroma, hue), each paired with a
//                   number field. Native range inputs, so keyboard, touch and
//                   screen readers work everywhere. Each track shows the
//                   colors it would produce, computed by the engine.
// Requirements:     React 19
// Associated Files: PickerStage.tsx, picker.css, ../../state/color.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine, Oklch } from '@chromatarium/core-wasm';
import { t, type MessageKey } from '@chromatarium/i18n';
import { useId, useMemo } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { PLANE_MAX_CHROMA } from './PlaneCanvas';

/** One slider's definition. */
interface Channel {
  readonly key: keyof Oklch;
  readonly label: MessageKey;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Display scale: lightness shows as a percentage. */
  readonly scale: number;
  readonly unit: string;
}

const CHANNELS: readonly Channel[] = [
  { key: 'l', label: 'picker.lightness', min: 0, max: 1, step: 0.001, scale: 100, unit: '%' },
  { key: 'c', label: 'picker.chroma', min: 0, max: PLANE_MAX_CHROMA, step: 0.001, scale: 1, unit: '' },
  { key: 'h', label: 'picker.hue', min: 0, max: 360, step: 0.1, scale: 1, unit: '°' },
];

/** Number of color stops in each track gradient. */
const STOPS = 7;

/** A CSS gradient of what one channel's range looks like with the others held. */
export function trackGradient(engine: Engine, lch: Oklch, channel: Channel): string {
  const colors = Array.from({ length: STOPS }, (_, i) => {
    const value = channel.min + ((channel.max - channel.min) * i) / (STOPS - 1);
    const sample = { ...lch, [channel.key]: value };
    const result = engine.analyzeOklch(sample.l, sample.c, sample.h);
    return result.ok ? result.value.css : 'transparent';
  });
  return `linear-gradient(to right, ${colors.join(', ')})`;
}

/** One slider plus its number field. */
function ChannelControl({ channel, lch }: { channel: Channel; lch: Oklch }) {
  const { engine, color } = useServices();
  const id = useId();
  const value = lch[channel.key];
  const gradient = useMemo(() => trackGradient(engine, lch, channel), [engine, lch, channel]);

  /** Applies a new value from either control, clamped to the channel's range. */
  const update = (raw: number) => {
    if (!Number.isFinite(raw)) {
      return;
    }
    const next = Math.min(channel.max, Math.max(channel.min, raw));
    color.setLch({ ...lch, [channel.key]: channel.key === 'h' && next >= 360 ? 0 : next }, 'slider');
  };

  const shown = Math.round(value * channel.scale * 1000) / 1000;
  return (
    <div className="channel">
      <label htmlFor={`${id}-range`} className="label">
        {t(channel.label)}
      </label>
      <input
        id={`${id}-range`}
        className="channel__range"
        type="range"
        min={channel.min}
        max={channel.max}
        step={channel.step}
        value={value}
        aria-valuetext={`${String(shown)}${channel.unit}`}
        style={{ ['--track' as string]: gradient }}
        onChange={(event) => update(Number(event.target.value))}
      />
      <input
        id={`${id}-number`}
        className="input mono channel__number"
        type="number"
        min={channel.min * channel.scale}
        max={channel.max * channel.scale}
        step={channel.step * channel.scale}
        value={shown}
        aria-label={t('picker.exactValue', { channel: t(channel.label) })}
        onChange={(event) => update(Number(event.target.value) / channel.scale)}
      />
    </div>
  );
}

/** The three sliders. */
export function Sliders() {
  const { color } = useServices();
  const lch = useStore(color.store, (s) => s.current.lch);
  return (
    <fieldset className="sliders">
      <legend className="label">{t('picker.oklchLegend')}</legend>
      {CHANNELS.map((channel) => (
        <ChannelControl key={channel.key} channel={channel} lch={lch} />
      ))}
    </fieldset>
  );
}
