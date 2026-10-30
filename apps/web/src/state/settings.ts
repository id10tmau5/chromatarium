// =============================================================================
// Name:             settings.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The settings store. Holds the four layers (built-in
//                   defaults < config file < saved < this session), asks the
//                   engine to validate every change before it applies, and
//                   saves to the browser only when "Remember settings" is on.
// Requirements:     React 19
// Associated Files: layers.ts, storage.ts, config-file.ts,
//                   ../tools/settings/SettingsEditor.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { err, ok, type Engine, type Result, type Settings } from '@chromatarium/core-wasm';
import { createStore, type Store } from '../app/store';
import type { ConfigFileResult, FileStatus } from './config-file';
import {
  deepMerge,
  getPath,
  mergeLayers,
  overrides,
  setPath,
  sourceOf,
  unsetPath,
  type Json,
  type JsonObject,
  type LayerName,
  type Layers,
} from './layers';
import * as storage from './storage';

/** Everything the settings screens need. */
export interface SettingsState {
  readonly layers: Layers;
  /** The complete, validated settings in effect. */
  readonly effective: Settings;
  /** How loading chromatarium.config.json went. */
  readonly fileStatus: FileStatus;
  /** Whether saved settings were found and used at startup. */
  readonly savedLoaded: boolean;
}

/** Starting data for the store (from main.tsx). */
export interface SettingsInit {
  readonly file: JsonObject;
  readonly fileStatus: FileStatus;
  readonly saved: JsonObject | null;
}

/** The store plus its actions. */
export interface SettingsService {
  readonly store: Store<SettingsState>;
  /** Changes one setting for this session (validated first). */
  set(key: string, value: Json): Result<Settings>;
  /** Returns one setting to the value beneath this session and saved data. */
  reset(key: string): Result<Settings>;
  /** Clears every session and saved change (the config file still applies). */
  resetAll(): Result<Settings>;
  /** Applies a whole settings object (from the JSON editor or an import). */
  replace(next: JsonObject): Result<Settings>;
  /** Checks a candidate without applying it, returning the effective result. */
  preview(next: JsonObject): Result<Settings>;
  /** Which layer a setting's value comes from. */
  sourceOf(key: string): LayerName;
  /** A minimal settings file holding only non-default values. */
  exportFile(): JsonObject;
  /**
   * Uses a freshly saved config file: it becomes the file layer, and the
   * session and saved changes it now contains are cleared.
   */
  adoptFile(file: ConfigFileResult): Result<Settings>;
}

/** The `$schema` reference written into exported files. */
const SCHEMA_REFERENCE = './chromatarium.schema.json';

/** Creates the settings service. Throws if even the defaults fail to validate. */
export function createSettingsService(engine: Engine, init: SettingsInit): SettingsService {
  const defaults = engine.defaultSettings() as unknown as JsonObject;

  /** Validates merged layers with the engine (the single source of truth). */
  const validate = (layers: Layers): Result<Settings> => {
    const text = JSON.stringify(mergeLayers(layers.file, layers.saved, layers.session));
    if (new TextEncoder().encode(text).length > engine.maxSettingsBytes()) {
      return err('these settings are larger than the settings file limit');
    }
    return engine.validateSettings(text);
  };

  // Saved data is used only if it still validates on top of the file.
  let initialLayers: Layers = { default: defaults, file: init.file, saved: init.saved ?? {}, session: {} };
  let savedLoaded = init.saved !== null;
  let first = validate(initialLayers);
  if (!first.ok && init.saved) {
    initialLayers = { ...initialLayers, saved: {} };
    savedLoaded = false;
    storage.clear();
    first = validate(initialLayers);
  }
  if (!first.ok) {
    throw new Error(`Chromatarium's settings are invalid: ${first.error}`);
  }

  const store = createStore<SettingsState>({
    layers: initialLayers,
    effective: first.value,
    fileStatus: init.fileStatus,
    savedLoaded,
  });

  /** Validates and, if valid, applies new layers, then persists if allowed. */
  const commit = (layers: Layers): Result<Settings> => {
    const result = validate(layers);
    if (!result.ok) {
      return result;
    }
    store.set((state) => ({ ...state, layers, effective: result.value }));
    persist(layers, result.value);
    return result;
  };

  /** Saves session + saved changes, or clears storage when not allowed. */
  const persist = (layers: Layers, effective: Settings) => {
    if (effective.privacy.rememberSettings) {
      storage.save(deepMerge(layers.saved, layers.session));
    } else {
      storage.clear();
    }
  };

  const layers = () => store.get().layers;

  return {
    store,
    set: (key, value) => {
      try {
        return commit({ ...layers(), session: setPath(layers().session, key, value) });
      } catch (e) {
        return err(e instanceof Error ? e.message : String(e));
      }
    },
    reset: (key) => {
      try {
        const current = layers();
        return commit({ ...current, saved: unsetPath(current.saved, key), session: unsetPath(current.session, key) });
      } catch (e) {
        return err(e instanceof Error ? e.message : String(e));
      }
    },
    resetAll: () => commit({ ...layers(), saved: {}, session: {} }),
    replace: (next) => {
      const base = mergeLayers(defaults, layers().file);
      return commit({ ...layers(), saved: {}, session: overrides(next, base) });
    },
    preview: (next) => {
      const base = mergeLayers(defaults, layers().file);
      return validate({ ...layers(), saved: {}, session: overrides(next, base) });
    },
    sourceOf: (key) => sourceOf(key, layers()),
    exportFile: () => {
      const effective = store.get().effective as unknown as JsonObject;
      return { $schema: SCHEMA_REFERENCE, schemaVersion: getPath(effective, 'schemaVersion') ?? 1, ...overrides(effective, defaults) };
    },
    adoptFile: (file) => {
      const result = commit({ ...layers(), file: file.layer, saved: {}, session: {} });
      if (result.ok) {
        store.set((state) => ({ ...state, fileStatus: file.status }));
      }
      return result;
    },
  };
}

/** Reads saved overrides at startup (null when none). */
export function loadSavedOverrides(): JsonObject | null {
  return storage.loadSaved();
}

/** Re-export so callers don't need to know the result helper's home. */
export { ok };
