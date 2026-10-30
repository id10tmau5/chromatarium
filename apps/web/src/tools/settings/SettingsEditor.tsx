// =============================================================================
// Name:             SettingsEditor.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Settings screen: where defaults come from, whether
//                   changes are kept, import / download / reset all, and the
//                   Form and JSON tabs. Imports are size-checked and go
//                   through the JSON tab's review before anything applies.
//                   Under the portable server, settings can also be saved
//                   straight to its config file.
// Requirements:     React 19
// Associated Files: FormView.tsx, JsonView.tsx, schema-form.ts, settings.css,
//                   ../../state/settings.ts, ../../state/local-server.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import schema from '../../../../../config/chromatarium.schema.json';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { downloadText } from '../../components/download';
import { loadConfigFile, type ConfigFileResult } from '../../state/config-file';
import { deepMerge, isJsonObject, type JsonObject } from '../../state/layers';
import { saveConfigFile } from '../../state/local-server';
import { FormView } from './FormView';
import { settingsToText } from './JsonView';
import { JsonView } from './JsonView';
import { buildForm } from './schema-form';

type Tab = 'form' | 'json';

/** Where defaults came from, in words. */
function FileStatusLine() {
  const { settings, local } = useServices();
  const status = useStore(settings.store, (s) => s.fileStatus);
  const remember = useStore(settings.store, (s) => s.effective.privacy.rememberSettings);
  const fileText =
    status.kind === 'loaded'
      ? t('settings.fileLoaded')
      : status.kind === 'absent'
        ? t('settings.fileAbsent')
        : t('settings.fileError', { reason: status.message });
  return (
    <div className="settings__status">
      <p>{fileText}</p>
      {local && (
        <p>
          {t(
            local.writable ? 'settings.fileLocal' : local.readOnlyReason === 'network' ? 'settings.fileLocalNetwork' : 'settings.fileLocalReadOnly',
            { path: local.configPath },
          )}
        </p>
      )}
      <p>{remember ? t('settings.storageOn') : t('settings.storageOff')}</p>
    </div>
  );
}

/** The screen. */
export function SettingsEditor() {
  const { engine, settings, ui, local } = useServices();
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<{ ok: boolean; text: string } | null>(null);
  const groups = useMemo(() => buildForm(schema), []);
  const [tab, setTab] = useState<Tab>('form');
  const [confirmReset, setConfirmReset] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const tabs: readonly Tab[] = ['form', 'json'];

  /** Arrow keys move between tabs (the ARIA tabs pattern). */
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = tabs[(tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length] ?? 'form';
      setTab(next);
      document.getElementById(`settings-tab-${next}`)?.focus();
    }
  };

  /** Reads an imported file and hands it to the JSON tab for review. */
  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    const max = engine.maxSettingsBytes();
    if (file.size > max) {
      setImportError(t('settings.importTooLarge', { file: file.name, max: Math.round(max / 1024) }));
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isJsonObject(parsed)) {
        setImportError(t('settings.importFailed', { file: file.name, reason: t('settings.json.notObject') }));
        return;
      }
      const effective = settings.store.get().effective as unknown as JsonObject;
      setImportError(null);
      setTab('json');
      setImportText(settingsToText(deepMerge(effective, parsed)));
    } catch (error) {
      setImportError(t('settings.importFailed', { file: file.name, reason: error instanceof Error ? error.message : String(error) }));
    }
  };

  /** Downloads a minimal settings file (only non-default values). */
  const onExport = () => {
    const text = `${JSON.stringify(settings.exportFile(), null, 2)}\n`;
    const checked = engine.validateSettings(text);
    if (!checked.ok) {
      ui.announce(checked.error);
      return;
    }
    if (downloadText('chromatarium.config.json', text)) {
      ui.announce(t('output.exported', { file: 'chromatarium.config.json' }));
    }
  };

  /**
   * The saved file, read back the normal way so what's in effect is exactly
   * what the file holds. If reading it back fails (the server stopped, say),
   * the text just saved is validated the same way instead, so the settings
   * shown never fall back to defaults while the file holds them.
   */
  const readBack = async (text: string): Promise<ConfigFileResult> => {
    const reread = await loadConfigFile(engine);
    if (reread.status.kind === 'loaded') {
      return reread;
    }
    return loadConfigFile(engine, () => Promise.resolve(new Response(text, { headers: { 'Content-Type': 'application/json' } })));
  };

  /** Writes the same minimal file straight to the portable server's config file. */
  const onSaveFile = async () => {
    if (!local) {
      return;
    }
    const text = `${JSON.stringify(settings.exportFile(), null, 2)}\n`;
    const checked = engine.validateSettings(text);
    if (!checked.ok) {
      ui.announce(checked.error);
      return;
    }
    setSaving(true);
    const saved = await saveConfigFile(local, text);
    const adopted = saved.ok ? settings.adoptFile(await readBack(text)) : saved;
    if (adopted.ok) {
      const message = t('settings.savedFile', { path: local.configPath });
      setSaveResult({ ok: true, text: message });
      ui.announce(message);
    } else {
      // Shown as an alert, which screen readers read on its own.
      setSaveResult({ ok: false, text: t('settings.saveFileFailed', { reason: adopted.error }) });
    }
    setSaving(false);
  };

  return (
    <div className="settings">
      <h1 className="settings__title">{t('settings.title')}</h1>
      <FileStatusLine />
      <div className="settings__toolbar">
        <button type="button" className="button" onClick={() => fileInput.current?.click()}>
          {t('settings.import')}
        </button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => void onImport(e)} aria-hidden="true" tabIndex={-1} />
        <button type="button" className="button" onClick={onExport}>
          {t('settings.export')}
        </button>
        {local?.writable && (
          <button type="button" className="button" disabled={saving} onClick={() => void onSaveFile()}>
            {t('settings.saveFile')}
          </button>
        )}
        {confirmReset ? (
          <span className="settings__confirm" role="group" aria-label={t('settings.resetAllConfirm')}>
            <span>{t('settings.resetAllConfirm')}</span>
            <button
              type="button"
              className="button button--primary"
              onClick={() => {
                settings.resetAll();
                setConfirmReset(false);
                ui.announce(t('settings.applied'));
              }}
            >
              {t('settings.confirm')}
            </button>
            <button type="button" className="button" onClick={() => setConfirmReset(false)}>
              {t('settings.cancel')}
            </button>
          </span>
        ) : (
          <button type="button" className="button" onClick={() => setConfirmReset(true)}>
            {t('settings.resetAll')}
          </button>
        )}
      </div>
      {saveResult &&
        (saveResult.ok ? (
          <p className="settings__note">{saveResult.text}</p>
        ) : (
          <p className="error-text" role="alert">
            {saveResult.text}
          </p>
        ))}
      {importError && (
        <p className="error-text" role="alert">
          {importError}
        </p>
      )}
      <div className="tabs" role="tablist" aria-label={t('settings.title')}>
        {tabs.map((name) => (
          <button
            key={name}
            id={`settings-tab-${name}`}
            type="button"
            role="tab"
            className="tabs__tab"
            aria-selected={tab === name}
            aria-controls={`settings-panel-${name}`}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
            onKeyDown={onTabKey}
          >
            {t(name === 'form' ? 'settings.formTab' : 'settings.jsonTab')}
          </button>
        ))}
      </div>
      <div id={`settings-panel-${tab}`} role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className="tabs__panel">
        {tab === 'form' ? <FormView groups={groups} /> : <JsonView initialText={importText} />}
      </div>
    </div>
  );
}
