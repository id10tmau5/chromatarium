// =============================================================================
// Name:             apply.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Applies layout, theme, motion and power settings to the
//                   page by setting data attributes on <html>, plus the
//                   Chameleon theme's color tokens as inline variables. Pure
//                   decisions (resolve*) are split from the DOM writes so
//                   they can be unit-tested.
// Requirements:     A browser DOM
// Associated Files: useTheme.ts, tokens.css, base.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { AutoToggle, ChameleonTheme, ChameleonToken, Layout, SystemToggle, Theme } from '@chromatarium/core-wasm';

/** Light or dark: what the CSS actually switches on. */
export type Scheme = 'light' | 'dark';

/** Theme setting + the system preference → light or dark. Chameleon follows the system. */
export function resolveScheme(theme: Theme, systemDark: boolean): Scheme {
  if (theme === 'light' || theme === 'dark') {
    return theme;
  }
  return systemDark ? 'dark' : 'light';
}

/** Reduce-motion setting + the system preference → on or off. */
export function resolveReduceMotion(setting: SystemToggle, systemReduce: boolean): boolean {
  return setting === 'on' || (setting === 'system' && systemReduce);
}

/** Low-power setting + battery state → on or off. */
export function resolveLowPower(setting: AutoToggle, batteryLow: boolean): boolean {
  return setting === 'on' || (setting === 'auto' && batteryLow);
}

/** Chameleon token → the CSS variable it overrides. */
export const CHAMELEON_VARIABLES: Readonly<Record<ChameleonToken, string>> = {
  bg: '--bg',
  surface: '--surface',
  surface2: '--surface-2',
  line: '--line',
  fg: '--fg',
  muted: '--muted',
  accent: '--accent',
  accentFg: '--accent-fg',
};

/** Everything that decides how the page looks. */
export interface Appearance {
  readonly layout: Layout;
  readonly scheme: Scheme;
  readonly chameleon: ChameleonTheme | null;
  readonly reduceMotion: boolean;
  readonly lowPower: boolean;
}

/** Writes the appearance onto <html>. */
export function applyAppearance(root: HTMLElement, appearance: Appearance): void {
  root.dataset['layout'] = appearance.layout;
  root.dataset['theme'] = appearance.scheme;
  root.dataset['reduceMotion'] = String(appearance.reduceMotion);
  root.dataset['lowPower'] = String(appearance.lowPower);
  root.style.colorScheme = appearance.scheme;
  for (const [token, variable] of Object.entries(CHAMELEON_VARIABLES) as [ChameleonToken, string][]) {
    const value = appearance.chameleon?.tokens[token];
    if (value) {
      root.style.setProperty(variable, value);
      if (token === 'bg') {
        // The stage follows the background so Chameleon tints everything.
        root.style.setProperty('--stage', value);
      }
    } else {
      root.style.removeProperty(variable);
      if (token === 'bg') {
        root.style.removeProperty('--stage');
      }
    }
  }
  root.dataset['chameleon'] = String(appearance.chameleon !== null);
}
