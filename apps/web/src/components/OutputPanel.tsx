// =============================================================================
// Name:             OutputPanel.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The output panel: swatch, names, every code (in the order
//                   the settings choose) with a copy button each, "Copy all",
//                   .txt/.md/.json export, and the opposite and inverse
//                   colors. All text comes from the engine's report, so it
//                   matches the CLI's output exactly.
// Requirements:     React 19
// Associated Files: CopyButton.tsx, download.ts, components.css,
//                   ../../../../crates/chromatarium-core/src/report.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ColorReport, ExportFormat, OutputFormat } from '@chromatarium/core-wasm';
import { t, type MessageKey } from '@chromatarium/i18n';
import { useRef } from 'react';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { CopyButton } from './CopyButton';
import { downloadText } from './download';

/** One displayed code. */
interface Row {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  /** Extra detail shown beside the value (not copied). */
  readonly detail?: string;
}

/** Formats a ΔE value to one decimal. */
export const formatDelta = (delta: number) => (Math.round(delta * 10) / 10).toFixed(1);

/** "teal (exact)" or "teal (ΔE 3.5)". */
export function nameLabel(report: ColorReport): string {
  const { name, delta_e } = report.nearest_name;
  return delta_e < 0.05 ? t('output.exact', { name }) : t('output.near', { name, delta: formatDelta(delta_e) });
}

/** The rows for one output format (escape codes produce two). */
export function rowsFor(format: OutputFormat, report: ColorReport): Row[] {
  const label = (key: MessageKey) => t(key);
  const ansi = (m: ColorReport['ansi256']) => ({
    value: String(m.index),
    detail: t('output.ansiDetail', {
      hex: `#${[m.color.r, m.color.g, m.color.b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`,
      delta: formatDelta(m.delta_e),
    }),
  });
  switch (format) {
    case 'hex':
      return [{ id: 'hex', label: label('output.format.hex'), value: report.hex }];
    case 'rgb':
      return [{ id: 'rgb', label: label('output.format.rgb'), value: report.rgb }];
    case 'hsl':
      return [{ id: 'hsl', label: label('output.format.hsl'), value: report.hsl }];
    case 'hsv':
      return [{ id: 'hsv', label: label('output.format.hsv'), value: report.hsv }];
    case 'oklch':
      return [{ id: 'oklch', label: label('output.format.oklch'), value: report.oklch }];
    case 'oklab':
      return [{ id: 'oklab', label: label('output.format.oklab'), value: report.oklab }];
    case 'cielab':
      return [{ id: 'cielab', label: label('output.format.cielab'), value: report.cielab }];
    case 'displayP3':
      return [{ id: 'displayP3', label: label('output.format.displayP3'), value: report.display_p3 }];
    case 'cmyk':
      return [{ id: 'cmyk', label: label('output.format.cmyk'), value: report.cmyk }];
    case 'ansi256':
      return [{ id: 'ansi256', label: label('output.format.ansi256'), ...ansi(report.ansi256) }];
    case 'ansi16':
      return [{ id: 'ansi16', label: label('output.format.ansi16'), ...ansi(report.ansi16) }];
    case 'escape':
      return [
        { id: 'escapeTruecolor', label: label('output.format.escapeTruecolor'), value: report.escape_truecolor },
        { id: 'escape256', label: label('output.format.escape256'), value: report.escape_256 },
      ];
    case 'name':
      return [{ id: 'name', label: label('output.format.name'), value: report.nearest_name.name, detail: nameLabel(report) }];
  }
}

/** One code row with its copy button. */
function CodeRow({ row }: { row: Row }) {
  const valueRef = useRef<HTMLElement>(null);
  return (
    <div className="code-row">
      <dt className="label">{row.label}</dt>
      <dd>
        <code ref={valueRef} className="code-row__value">
          {row.value}
        </code>
        {row.detail && <span className="code-row__detail">{row.detail}</span>}
        <CopyButton className="button button--quiet code-row__copy" text={row.value} label={t('output.copyLabel', { label: row.label })} fallbackTarget={valueRef} />
      </dd>
    </div>
  );
}

/** A small mirror swatch (opposite or inverse) that can become the current color. */
function MirrorSwatch({ title, hex }: { title: string; hex: string }) {
  const { color } = useServices();
  return (
    <div className="mirror">
      <span className="mirror__chip" style={{ background: hex }} aria-hidden="true" />
      <span className="label">{title}</span>
      <button type="button" className="button button--quiet" onClick={() => color.setText(hex, 'mirror')}>
        {t('output.use', { hex })}
      </button>
    </div>
  );
}

/** The panel. */
export function OutputPanel() {
  const { engine, color, settings, ui } = useServices();
  const info = useStore(color.store, (s) => s.current.info);
  const output = useStore(settings.store, (s) => s.effective.output);
  const report = info.report;
  const lowercase = output.hexCase === 'lower';
  const rows = output.formats.flatMap((format) => rowsFor(format, report));

  /** Copy-all text: the same plain-text export the CLI prints. */
  const allText = () => {
    const result = engine.exportColor(report.input, 'txt', lowercase);
    return result.ok ? result.value : rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  };

  const exportAs = (format: ExportFormat) => {
    const result = engine.exportColor(report.input, format, lowercase);
    if (!result.ok) {
      ui.announce(result.error);
      return;
    }
    const file = `chromatarium-${report.hex.replace('#', '')}.${format}`;
    if (downloadText(file, result.value)) {
      ui.announce(t('output.exported', { file }));
    }
  };

  // The default export format comes first.
  const formats: ExportFormat[] = [output.defaultExport, ...(['md', 'txt', 'json'] as const).filter((f) => f !== output.defaultExport)];

  return (
    <section className="output" aria-labelledby="output-title" data-tour="output-panel">
      <h2 id="output-title" className="visually-hidden">
        {t('output.title')}
      </h2>
      <div className="output__hero">
        <div className="output__swatch" style={{ background: info.css }} aria-hidden="true" />
        <div>
          <p className="output__description">{report.description}</p>
          <p className="output__name">{nameLabel(report)}</p>
        </div>
      </div>
      {!report.in_srgb_gamut && <p className="output__note">{t('picker.outOfGamut')}</p>}
      <dl className="output__codes">
        {rows.map((row) => (
          <CodeRow key={row.id} row={row} />
        ))}
      </dl>
      <div className="output__actions">
        <CopyButton className="button" text={allText()} label={t('output.copyAllLabel')}>
          {t('output.copyAll')}
        </CopyButton>
        {formats.map((format) => (
          <button key={format} type="button" className="button" onClick={() => exportAs(format)}>
            {t('output.exportAs', { format: `.${format}` })}
          </button>
        ))}
      </div>
      <div className="output__mirrors">
        <MirrorSwatch title={t('output.opposite')} hex={report.opposite_hex} />
        <MirrorSwatch title={t('output.inverse')} hex={report.inverse_hex} />
      </div>
    </section>
  );
}
