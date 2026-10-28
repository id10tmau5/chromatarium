// =============================================================================
// Name:             index.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The message lookup. `t('key', { name: 'value' })` returns
//                   the English message with {name} placeholders filled in.
//                   Keys are type-checked, so a typo fails the build. More
//                   languages plug in later by adding a messages file with
//                   the same keys.
// Requirements:     TypeScript 6.0+
// Associated Files: en.ts, ../test/i18n.test.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { en } from './en';

/** Every message key. */
export type MessageKey = keyof typeof en;

/** Placeholder values. */
export type Params = Readonly<Record<string, string | number>>;

/** Fills `{name}` placeholders; unknown placeholders are left visible so they get noticed. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : whole,
  );
}

/** The message for `key`, with placeholders filled in. */
export function t(key: MessageKey, params?: Params): string {
  return interpolate(en[key], params);
}

/** True when `key` names a message (for keys built at runtime). */
export function hasMessage(key: string): key is MessageKey {
  return Object.hasOwn(en, key);
}

/** The message for a runtime-built key, or undefined if there is none. */
export function tMaybe(key: string, params?: Params): string | undefined {
  return hasMessage(key) ? t(key, params) : undefined;
}
