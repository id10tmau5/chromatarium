// =============================================================================
// Name:             ColorInput.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      "Type a color": accepts every format the engine parses.
//                   Errors are the engine's own explanations, tied to the
//                   field with aria-describedby so screen readers hear them.
// Requirements:     React 19
// Associated Files: PickerStage.tsx, ../../state/color.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useId, useState, type FormEvent } from 'react';
import { useServices } from '../../app/services';

/** Longest text the field accepts (the engine's own limit is 256). */
const MAX_LENGTH = 256;

/** The color text field. */
export function ColorInput() {
  const { color, ui } = useServices();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setError(t('picker.inputEmpty'));
      return;
    }
    const result = color.setText(text);
    if (result.ok) {
      setError(null);
      ui.announce(t('output.announce', { description: result.value.report.description, hex: result.value.report.hex }));
    } else {
      setError(result.error);
    }
  };

  return (
    <form className="color-input" onSubmit={submit} data-tour="color-input" noValidate>
      <label htmlFor={inputId} className="label">
        {t('picker.inputLabel')}
      </label>
      <div className="color-input__row">
        <input
          id={inputId}
          className="input mono"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={MAX_LENGTH}
          placeholder="#3A7F8C"
          value={text}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button button--primary">
          {t('picker.apply')}
        </button>
      </div>
      <p id={hintId} className="label">
        {t('picker.inputHint')}
      </p>
      {error && (
        <p id={errorId} className="error-text" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
