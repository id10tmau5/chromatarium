// =============================================================================
// Name:             settings.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the settings service: layering, engine
//                   validation, persistence only when allowed, recovery from
//                   bad saved data, export, adopting a saved file and the
//                   config-file loader.
// Requirements:     Vitest 5
// Associated Files: settings.ts, storage.ts, config-file.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createStubEngine } from '@chromatarium/core-wasm/stub';
import { describe, expect, it } from 'vitest';
import { loadConfigFile } from './config-file';
import { createSettingsService } from './settings';
import { STORAGE_KEY } from './storage';

const engine = createStubEngine();
const absent = { kind: 'absent' } as const;

describe('createSettingsService', () => {
  it('applies valid changes and rejects invalid ones untouched', () => {
    const service = createSettingsService(engine, { file: {}, fileStatus: absent, saved: null });
    expect(service.set('ui.layout', 'glass').ok).toBe(true);
    expect(service.store.get().effective.ui.layout).toBe('glass');
    expect(service.sourceOf('ui.layout')).toBe('session');
    const bad = service.set('ui.layout', 'banana');
    expect(bad.ok).toBe(false);
    expect(service.store.get().effective.ui.layout).toBe('glass');
    expect(service.set('__proto__.x', 1).ok).toBe(false);
  });

  it('layers the config file under session changes, and reset returns to it', () => {
    const service = createSettingsService(engine, { file: { ui: { theme: 'dark' } }, fileStatus: { kind: 'loaded' }, saved: null });
    expect(service.sourceOf('ui.theme')).toBe('file');
    service.set('ui.theme', 'light');
    service.reset('ui.theme');
    expect(service.store.get().effective.ui.theme).toBe('dark');
  });

  it('saves to the browser only when Remember settings is on', () => {
    const service = createSettingsService(engine, { file: {}, fileStatus: absent, saved: null });
    service.set('ui.layout', 'studio');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    service.set('privacy.rememberSettings', true);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ ui: { layout: 'studio' } });
    service.set('privacy.rememberSettings', false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('adopts a freshly saved config file and clears what it now holds', () => {
    const service = createSettingsService(engine, { file: {}, fileStatus: absent, saved: null });
    service.set('ui.theme', 'dark');
    const adopted = service.adoptFile({ layer: { ui: { theme: 'dark' } }, status: { kind: 'loaded' } });
    expect(adopted.ok).toBe(true);
    const state = service.store.get();
    expect(state.effective.ui.theme).toBe('dark');
    expect(state.layers.session).toEqual({});
    expect(state.fileStatus).toEqual({ kind: 'loaded' });
    expect(service.sourceOf('ui.theme')).toBe('file');
  });

  it('drops saved data that no longer validates', () => {
    window.localStorage.setItem(STORAGE_KEY, '{"ui":{"layout":"banana"}}');
    const service = createSettingsService(engine, { file: {}, fileStatus: absent, saved: { ui: { layout: 'banana' } } });
    expect(service.store.get().savedLoaded).toBe(false);
    expect(service.store.get().effective.ui.layout).toBe('observatory');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('replace, preview, resetAll and export behave', () => {
    const service = createSettingsService(engine, { file: {}, fileStatus: absent, saved: null });
    const next = { ...(service.store.get().effective as unknown as Record<string, never>), ui: { ...service.store.get().effective.ui, theme: 'dark' } };
    expect(service.preview(next).ok).toBe(true);
    expect(service.store.get().effective.ui.theme).not.toBe('dark');
    expect(service.replace(next).ok).toBe(true);
    expect(service.exportFile()).toMatchObject({ $schema: './chromatarium.schema.json', ui: { theme: 'dark' } });
    service.resetAll();
    expect(service.exportFile()).not.toHaveProperty('ui');
  });
});

describe('loadConfigFile', () => {
  /** A fetch stand-in returning a fixed response. */
  const respond = (body: string, status = 200, headers: Record<string, string> = {}) => () =>
    Promise.resolve(new Response(status === 404 ? null : body, { status, headers }));

  it('handles a missing file, network failure, bad status, oversize and invalid content', async () => {
    expect((await loadConfigFile(engine, respond('', 404))).status.kind).toBe('absent');
    expect((await loadConfigFile(engine, () => Promise.reject(new Error('offline')))).status.kind).toBe('absent');
    expect((await loadConfigFile(engine, respond('{}', 500))).status.kind).toBe('error');
    expect((await loadConfigFile(engine, respond('{}', 200, { 'content-length': '999999999' }))).status.kind).toBe('error');
    expect((await loadConfigFile(engine, respond('{"ui":{"layout":"banana"}}'))).status.kind).toBe('error');
    expect((await loadConfigFile(engine, respond('not json'))).status.kind).toBe('error');
  });

  it('loads a valid file and strips managed keys', async () => {
    const result = await loadConfigFile(engine, respond('{"$schema":"x","schemaVersion":1,"ui":{"theme":"dark"}}'));
    expect(result.status.kind).toBe('loaded');
    expect(result.layer).toEqual({ ui: { theme: 'dark' } });
  });
});
