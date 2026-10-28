// =============================================================================
// Name:             storage.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The ONLY place the app touches browser storage, and only
//                   after someone turns on "Remember settings" (D-009).
//                   Every call survives private windows, blocked storage and
//                   full quotas, and reads are size-capped.
// Requirements:     A browser (localStorage may be missing or throw)
// Associated Files: settings.ts, ../../../../SECURITY.md
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { isJsonObject, type JsonObject } from './layers';

/** The one storage key the app uses. Versioned so a format change can't misread old data. */
export const STORAGE_KEY = 'chromatarium.settings.v1';
/** Saved settings larger than this are ignored (matches the settings file limit). */
const MAX_STORED_CHARS = 64 * 1024;

/** localStorage, or null where it's missing or blocked. */
function backend(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Reads saved overrides; null when there are none or they're unreadable. */
export function loadSaved(): JsonObject | null {
  try {
    const text = backend()?.getItem(STORAGE_KEY);
    if (!text || text.length > MAX_STORED_CHARS) {
      return null;
    }
    const value: unknown = JSON.parse(text);
    return isJsonObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** Saves overrides; returns false if the browser refused. */
export function save(overrides: JsonObject): boolean {
  try {
    backend()?.setItem(STORAGE_KEY, JSON.stringify(overrides));
    return backend() !== null;
  } catch {
    return false;
  }
}

/** Deletes anything saved (used when "Remember settings" is turned off). */
export function clear(): void {
  try {
    backend()?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
