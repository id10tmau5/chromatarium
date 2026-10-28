// =============================================================================
// Name:             FormView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The settings form, generated from the schema. Each field
//                   shows where its value comes from and can be reset on its
//                   own. Changes apply immediately, but only after the engine
//                   validates them; a rejected change shows the reason.
// Requirements:     React 19
// Associated Files: schema-form.ts, SettingsEditor.tsx, settings.css,
//                   ../../state/settings.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t, type MessageKey } from '@chromatarium/i18n';
import { useId, useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { getPath, type Json, type JsonObject, type LayerName } from '../../state/layers';
import type { Field, Group } from './schema-form';

/** Badge text for each layer. */
const SOURCE_LABEL: Readonly<Record<LayerName, MessageKey>> = {
  default: 'settings.source.default',
  file: 'settings.source.file',
  saved: 'settings.source.saved',
  session: 'settings.source.session',
};

/** Shared frame: label, source badge, reset, help text, error. */
function FieldFrame({ field, error, control, labelFor }: { field: Field; error: string | null; control: ReactNode; labelFor?: string }) {
  const { settings } = useServices();
  // Re-render when layers change so the badge stays current.
  useStore(settings.store, (s) => s.layers);
  const source = settings.sourceOf(field.key);
  return (
    <div className="field" data-field={field.key}>
      <div className="field__head">
        {labelFor ? (
          <label className="field__label" htmlFor={labelFor}>
            {field.label}
          </label>
        ) : (
          <span className="field__label">{field.label}</span>
        )}
        <span className={`source source--${source}`}>{t(SOURCE_LABEL[source])}</span>
        <button
          type="button"
          className="button button--quiet field__reset"
          disabled={source === 'default' || source === 'file'}
          aria-label={t('settings.resetLabel', { setting: field.label })}
          onClick={() => settings.reset(field.key)}
        >
          {t('settings.reset')}
        </button>
      </div>
      {control}
      <p className="field__help">{field.description}</p>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Applies a value; returns the error message if the engine rejected it. */
function useApply(key: string): [string | null, (value: Json) => void] {
  const { settings } = useServices();
  const [error, setError] = useState<string | null>(null);
  return [
    error,
    (value) => {
      const result = settings.set(key, value);
      setError(result.ok ? null : result.error);
    },
  ];
}

/** Enum: radio buttons for up to four choices, a dropdown beyond that. */
function EnumField({ field, value }: { field: Field; value: Json | undefined }) {
  const [error, apply] = useApply(field.key);
  const id = useId();
  if (field.options.length <= 4) {
    return (
      <FieldFrame
        field={field}
        error={error}
        control={
          <fieldset className="segmented">
            <legend className="visually-hidden">{field.label}</legend>
            {field.options.map((option) => (
              <label key={option.value} className="segmented__option" title={option.description}>
                <input type="radio" name={id} value={option.value} checked={value === option.value} onChange={() => apply(option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
        }
      />
    );
  }
  return (
    <FieldFrame
      field={field}
      error={error}
      labelFor={id}
      control={
        <select id={id} className="input" value={typeof value === 'string' ? value : ''} onChange={(e) => apply(e.target.value)}>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      }
    />
  );
}

/** Boolean: a switch. */
function BooleanField({ field, value }: { field: Field; value: Json | undefined }) {
  const [error, apply] = useApply(field.key);
  const id = useId();
  return (
    <FieldFrame
      field={field}
      error={error}
      labelFor={id}
      control={<input id={id} className="switch" type="checkbox" role="switch" checked={value === true} onChange={(e) => apply(e.target.checked)} />}
    />
  );
}

/** Integer or string: a text field that applies on Enter or when focus leaves. */
function TextField({ field, value }: { field: Field; value: Json | undefined }) {
  const [error, apply] = useApply(field.key);
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
  const commit = () => {
    if (draft === null) {
      return;
    }
    if (field.kind === 'integer') {
      const number = Number(draft);
      if (!Number.isSafeInteger(number)) {
        apply(draft);
        return;
      }
      apply(number);
    } else {
      apply(draft);
    }
    setDraft(null);
  };
  return (
    <FieldFrame
      field={field}
      error={error}
      labelFor={id}
      control={
        <input
          id={id}
          className="input mono"
          type={field.kind === 'integer' ? 'number' : 'text'}
          inputMode={field.kind === 'integer' ? 'numeric' : 'text'}
          {...(field.min === undefined ? {} : { min: field.min })}
          {...(field.max === undefined ? {} : { max: field.max })}
          value={shown}
          aria-invalid={error ? 'true' : 'false'}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
            }
          }}
        />
      }
    />
  );
}

/** Multi-choice with order: checkboxes plus move up / move down. */
function OrderedListField({ field, value }: { field: Field; value: Json | undefined }) {
  const [error, apply] = useApply(field.key);
  const selected = Array.isArray(value) ? (value as readonly Json[]).filter((v): v is string => typeof v === 'string') : [];
  const unselected = field.options.filter((o) => !selected.includes(o.value));
  const labelOf = (v: string) => field.options.find((o) => o.value === v)?.label ?? v;
  const move = (index: number, by: number) => {
    const next = [...selected];
    const [item] = next.splice(index, 1);
    if (item !== undefined) {
      next.splice(index + by, 0, item);
      apply(next);
    }
  };
  return (
    <FieldFrame
      field={field}
      error={error}
      control={
        <ul className="ordered-list">
          {selected.map((v, i) => (
            <li key={v} className="ordered-list__item">
              <label>
                <input type="checkbox" checked onChange={() => apply(selected.filter((s) => s !== v))} />
                <span>{labelOf(v)}</span>
              </label>
              <button type="button" className="button button--quiet" disabled={i === 0} aria-label={t('settings.order.up', { item: labelOf(v) })} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button
                type="button"
                className="button button--quiet"
                disabled={i === selected.length - 1}
                aria-label={t('settings.order.down', { item: labelOf(v) })}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
            </li>
          ))}
          {unselected.map((o) => (
            <li key={o.value} className="ordered-list__item ordered-list__item--off">
              <label>
                <input type="checkbox" checked={false} onChange={() => apply([...selected, o.value])} />
                <span>{o.label}</span>
              </label>
            </li>
          ))}
        </ul>
      }
    />
  );
}

/** Picks the right control for a field. */
function FieldControl({ field, effective }: { field: Field; effective: JsonObject }) {
  const value = getPath(effective, field.key);
  switch (field.kind) {
    case 'enum':
      return <EnumField field={field} value={value} />;
    case 'boolean':
      return <BooleanField field={field} value={value} />;
    case 'multiEnum':
      return <OrderedListField field={field} value={value} />;
    case 'integer':
    case 'string':
      return <TextField field={field} value={value} />;
  }
}

/** The form. */
export function FormView({ groups }: { groups: readonly Group[] }) {
  const { settings } = useServices();
  const effective = useStore(settings.store, (s) => s.effective) as unknown as JsonObject;
  return (
    <div className="settings-form" data-tour="settings-form">
      {groups.map((group) => (
        <section key={group.id} className="settings-group" aria-labelledby={`group-${group.id}`}>
          <h2 id={`group-${group.id}`} className="settings-group__title">
            {group.title}
          </h2>
          {group.fields.map((field) => (
            <FieldControl key={field.key} field={field} effective={effective} />
          ))}
        </section>
      ))}
    </div>
  );
}
