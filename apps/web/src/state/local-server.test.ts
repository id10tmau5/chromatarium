// =============================================================================
// Name:             local-server.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the portable-server client: finding the
//                   session (and ignoring hosts that answer everything with
//                   index.html), and saving with the token, including how
//                   refusals are reported.
// Requirements:     Vitest 5
// Associated Files: local-server.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it, vi } from 'vitest';
import { fetchLocalSession, saveConfigFile, servedByLocalServer, TOKEN_HEADER, type LocalSession } from './local-server';

const TOKEN = 'ab'.repeat(32);
const SESSION: LocalSession = { token: TOKEN, configPath: '/x/chromatarium.config.json', configExists: true, writable: true, readOnlyReason: null, version: '0.0.1' };

/** A fetch that always answers with `body` as `type`. */
function answering(body: string, type: string, status = 200): typeof fetch {
  return vi.fn(() => Promise.resolve(new Response(body, { status, headers: { 'Content-Type': type } })));
}

describe('fetchLocalSession', () => {
  it('reads a real session', async () => {
    const json = JSON.stringify({ ...SESSION, maxBytes: 65536 });
    await expect(fetchLocalSession(answering(json, 'application/json; charset=utf-8'))).resolves.toEqual(SESSION);
  });

  it('fills in fields an older server leaves out', async () => {
    const json = JSON.stringify({ token: TOKEN, configPath: '/x', writable: false });
    await expect(fetchLocalSession(answering(json, 'application/json'))).resolves.toEqual({
      token: TOKEN,
      configPath: '/x',
      configExists: true,
      writable: false,
      readOnlyReason: 'read-only',
      version: '',
    });
  });

  it('is null on every other host', async () => {
    await expect(fetchLocalSession(answering('<!doctype html>', 'text/html'))).resolves.toBeNull();
    await expect(fetchLocalSession(answering('{}', 'application/json', 404))).resolves.toBeNull();
    await expect(fetchLocalSession(answering(JSON.stringify({ ...SESSION, token: 'short' }), 'application/json'))).resolves.toBeNull();
    await expect(fetchLocalSession(answering(JSON.stringify({ ...SESSION, writable: 'yes' }), 'application/json'))).resolves.toBeNull();
    await expect(fetchLocalSession(answering('not json', 'application/json'))).resolves.toBeNull();
    const offline = vi.fn(() => Promise.reject(new TypeError('offline'))) as unknown as typeof fetch;
    await expect(fetchLocalSession(offline)).resolves.toBeNull();
  });
});

describe('servedByLocalServer', () => {
  it('looks for the marker the server adds to index.html', () => {
    const doc = document.implementation.createHTMLDocument('x');
    expect(servedByLocalServer(doc)).toBe(false);
    const meta = doc.createElement('meta');
    meta.name = 'chromatarium-server';
    doc.head.append(meta);
    expect(servedByLocalServer(doc)).toBe(true);
  });
});

describe('saveConfigFile', () => {
  it('sends the text with the token', async () => {
    const fetchFn = answering('{"saved":true}', 'application/json');
    await expect(saveConfigFile(SESSION, '{"schemaVersion":1}', fetchFn)).resolves.toEqual({ ok: true, value: null });
    const [url, init] = (fetchFn as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0] ?? [];
    expect(url).toBe('./api/config');
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe('{"schemaVersion":1}');
    expect((init?.headers as Record<string, string>)[TOKEN_HEADER]).toBe(TOKEN);
  });

  it('reports why a save was refused', async () => {
    const refused = answering(JSON.stringify({ error: "those settings aren't valid", issues: ['ui.theme: unknown'] }), 'application/json', 400);
    const result = await saveConfigFile(SESSION, '{}', refused);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toBe("those settings aren't valid: ui.theme: unknown");
    const odd = await saveConfigFile(SESSION, '{}', answering('nope', 'text/plain', 500));
    expect(!odd.ok && odd.error).toBe('the server answered 500');
    const offline = vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch;
    const lost = await saveConfigFile(SESSION, '{}', offline);
    expect(!lost.ok && lost.error).toBe('Failed to fetch');
  });
});
