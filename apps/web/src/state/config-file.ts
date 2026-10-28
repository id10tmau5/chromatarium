// =============================================================================
// Name:             config-file.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Loads chromatarium.config.json from next to the app: the
//                   file a host edits to change defaults without rebuilding.
//                   Size-limited and validated by the engine; a broken file
//                   is reported and ignored, never fatal.
// Requirements:     fetch
// Associated Files: settings.ts, ../../vite.config.ts,
//                   ../../../../config/chromatarium.config.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine } from '@chromatarium/core-wasm';
import { HIDDEN_KEYS, isJsonObject, type JsonObject } from './layers';

/** What happened when loading the config file. */
export type FileStatus =
  | { readonly kind: 'loaded' }
  | { readonly kind: 'absent' }
  | { readonly kind: 'error'; readonly message: string };

/** The file's settings (partial) and how loading went. */
export interface ConfigFileResult {
  readonly layer: JsonObject;
  readonly status: FileStatus;
}

/** The file name, relative to index.html. */
export const CONFIG_FILE_URL = './chromatarium.config.json';

/** Fetches and validates the config file. Never throws. */
export async function loadConfigFile(
  engine: Engine,
  fetchFn: typeof fetch = fetch,
  url: string = CONFIG_FILE_URL,
): Promise<ConfigFileResult> {
  const max = engine.maxSettingsBytes();
  let text: string;
  try {
    const response = await fetchFn(url, { cache: 'no-cache', credentials: 'same-origin' });
    if (response.status === 404) {
      return { layer: {}, status: { kind: 'absent' } };
    }
    if (!response.ok) {
      return failure(`the server answered ${String(response.status)}`);
    }
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > max) {
      return failure(`it is ${String(declared)} bytes; the limit is ${String(max)}`);
    }
    text = await response.text();
  } catch {
    // Offline, blocked, or opened from disk: run on built-in defaults.
    return { layer: {}, status: { kind: 'absent' } };
  }
  if (new TextEncoder().encode(text).length > max) {
    return failure(`it is larger than ${String(max)} bytes`);
  }
  const checked = engine.validateSettings(text);
  if (!checked.ok) {
    return failure(checked.error);
  }
  return { layer: stripHidden(JSON.parse(text) as unknown), status: { kind: 'loaded' } };
}

/** A failed load: no settings, plus the reason. */
function failure(message: string): ConfigFileResult {
  return { layer: {}, status: { kind: 'error', message } };
}

/** Drops the automatically managed keys from a parsed file. */
function stripHidden(value: unknown): JsonObject {
  if (!isJsonObject(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => !HIDDEN_KEYS.has(key)));
}
