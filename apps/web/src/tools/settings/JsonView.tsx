// =============================================================================
// Name:             JsonView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Raw JSON editing for settings. Nothing applies until the
//                   engine has validated the text and you've reviewed a list
//                   of exactly what will change. Imported files arrive here
//                   for the same review.
// Requirements:     React 19
// Associated Files: SettingsEditor.tsx, settings.css, ../../state/layers.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useId, useState } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { diffSettings, isJsonObject, type Change, type Json, type JsonObject } from '../../state/layers';

/** Settings as editable JSON (without the automatic keys). */
export function settingsToText(settings: JsonObject): string {
  const { $schema: _schema, schemaVersion: _version, ...rest } = settings;
  return `${JSON.stringify(rest, null, 2)}\n`;
}

/** A value as short readable text for the change list. */
function show(value: Json | undefined): string {
  return value === undefined ? '—' : JSON.stringify(value);
}

/** What the review step found. */
type Review =
  | { readonly kind: 'none' }
  | { readonly kind: 'error'; readonly message: string; readonly issues: readonly string[] }
  | { readonly kind: 'changes'; readonly changes: readonly Change[]; readonly candidate: JsonObject };

/** The JSON editor. `initialText` replaces the text when it changes (for imports). */
export function JsonView({ initialText }: { initialText: string | null }) {
  const { settings, ui } = useServices();
  const effective = useStore(settings.store, (s) => s.effective) as unknown as JsonObject;
  const [text, setText] = useState(() => initialText ?? settingsToText(effective));
  const [review, setReview] = useState<Review>({ kind: 'none' });
  const [seenInitial, setSeenInitial] = useState(initialText);
  const id = useId();

  // An import replaces the text and goes straight to review.
  if (initialText !== seenInitial) {
    setSeenInitial(initialText);
    if (initialText !== null) {
      setText(initialText);
      setReview(reviewText(initialText));
    }
  }

  /** Validates text and lists its changes. */
  function reviewText(candidateText: string): Review {
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidateText);
    } catch (error) {
      return { kind: 'error', message: t('settings.json.parseError', { reason: error instanceof Error ? error.message : String(error) }), issues: [] };
    }
    if (!isJsonObject(parsed)) {
      return { kind: 'error', message: t('settings.json.notObject'), issues: [] };
    }
    const preview = settings.preview(parsed);
    if (!preview.ok) {
      return { kind: 'error', message: preview.error, issues: preview.issues };
    }
    const changes = diffSettings(effective, preview.value as unknown as JsonObject);
    return { kind: 'changes', changes, candidate: parsed };
  }

  const apply = (candidate: JsonObject) => {
    const result = settings.replace(candidate);
    if (result.ok) {
      setReview({ kind: 'none' });
      setText(settingsToText(result.value as unknown as JsonObject));
      ui.announce(t('settings.applied'));
    } else {
      setReview({ kind: 'error', message: result.error, issues: result.issues });
    }
  };

  return (
    <div className="json-view">
      <label htmlFor={id} className="label">
        {t('settings.json.label')}
      </label>
      <p className="field__help">{t('settings.json.help')}</p>
      <textarea
        id={id}
        className="input mono json-view__text"
        spellCheck={false}
        rows={22}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setReview({ kind: 'none' });
        }}
      />
      <div className="json-view__actions">
        <button type="button" className="button button--primary" onClick={() => setReview(reviewText(text))}>
          {t('settings.json.review')}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            setText(settingsToText(effective));
            setReview({ kind: 'none' });
          }}
        >
          {t('settings.json.discard')}
        </button>
      </div>

      <div aria-live="polite">
        {review.kind === 'error' && (
          <div className="json-view__result" role="alert">
            <p className="error-text">{t('settings.json.invalid')}</p>
            {review.issues.length > 1 ? (
              <ul>
                {review.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : (
              <p>{review.message}</p>
            )}
          </div>
        )}
        {review.kind === 'changes' && review.changes.length === 0 && <p className="json-view__result">{t('settings.json.noChanges')}</p>}
        {review.kind === 'changes' && review.changes.length > 0 && (
          <div className="json-view__result">
            <table className="diff">
              <caption>{t('settings.json.diffTitle', { count: review.changes.length })}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('settings.json.setting')}</th>
                  <th scope="col">{t('settings.json.current')}</th>
                  <th scope="col">{t('settings.json.next')}</th>
                </tr>
              </thead>
              <tbody>
                {review.changes.map((change) => (
                  <tr key={change.key}>
                    <th scope="row" className="mono">
                      {change.key}
                    </th>
                    <td className="mono">{show(change.before)}</td>
                    <td className="mono">{show(change.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="json-view__actions">
              <button type="button" className="button button--primary" onClick={() => apply(review.candidate)}>
                {t('settings.json.apply')}
              </button>
              <button type="button" className="button" onClick={() => setReview({ kind: 'none' })}>
                {t('settings.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
