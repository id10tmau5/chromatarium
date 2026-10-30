// =============================================================================
// Name:             local-server.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Talks to the portable server (apps/server) when the app
//                   is served by it: finds the session (token and settings
//                   file), and saves settings straight to that file. On any
//                   other host there is no session and nothing here runs.
//                   Hosts that answer unknown paths with index.html are
//                   handled: anything that isn't the exact session shape is
//                   treated as "no local server".
// Requirements:     fetch
// Associated Files: config-file.ts, settings.ts, ../app/services.tsx,
//                   ../tools/settings/SettingsEditor.tsx,
//                   ../../../server/src/server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { err, ok, type Result } from '@chromatarium/core-wasm';

/** What the portable server reports about this run. */
export interface LocalSession {
  /** Proves a save comes from this page (sent as a header). */
  readonly token: string;
  /** Where the settings file is, for display. */
  readonly configPath: string;
  /** False when the server was started with --read-only. */
  readonly writable: boolean;
  /** The server's version. */
  readonly version: string;
}

/** Session and save addresses, relative to index.html. */
export const SESSION_URL = './api/session';
export const SAVE_URL = './api/config';
/** The header that carries the token. */
export const TOKEN_HEADER = 'X-Chromatarium-Token';

/** A 64-digit hex token, exactly as the server makes them. */
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

/** Finds the local server's session, or null on any other host. Never throws. */
export async function fetchLocalSession(fetchFn: typeof fetch = fetch, url: string = SESSION_URL): Promise<LocalSession | null> {
  try {
    const response = await fetchFn(url, { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
      return null;
    }
    return asSession(await response.json());
  } catch {
    return null;
  }
}

/** The value as a session, or null if it isn't exactly one. */
function asSession(value: unknown): LocalSession | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const { token, configPath, writable, version } = value as Partial<Record<keyof LocalSession, unknown>>;
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token) || typeof configPath !== 'string' || typeof writable !== 'boolean') {
    return null;
  }
  return { token, configPath, writable, version: typeof version === 'string' ? version : '' };
}

/** Saves settings text to the file; the error says why a save was refused. */
export async function saveConfigFile(session: LocalSession, text: string, fetchFn: typeof fetch = fetch, url: string = SAVE_URL): Promise<Result<null>> {
  try {
    const response = await fetchFn(url, {
      method: 'PUT',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', [TOKEN_HEADER]: session.token },
      body: text,
    });
    if (response.ok) {
      return ok(null);
    }
    return err(await refusal(response));
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }
}

/** The server's reason for refusing, from its `{ error, issues }` reply. */
async function refusal(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown; issues?: unknown };
    const issues = Array.isArray(body.issues) ? body.issues.filter((i): i is string => typeof i === 'string') : [];
    const error = typeof body.error === 'string' ? body.error : `the server answered ${String(response.status)}`;
    return issues.length > 0 ? `${error}: ${issues.join('; ')}` : error;
  } catch {
    return `the server answered ${String(response.status)}`;
  }
}
