// =============================================================================
// Name:             routes.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Hash-based routing (#/picker, #/settings). Hash routes
//                   work on every host with no server rules, including
//                   GitHub Pages and a plain folder (D-030). Only a strict
//                   hex color may be passed in a link (#/picker?c=3A7F8C).
// Requirements:     React 19
// Associated Files: App.tsx, ../tools/views.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { useCallback, useSyncExternalStore } from 'react';

/** Every screen in 0.0.1. */
export const ROUTE_NAMES = ['lobby', 'picker', 'dive', 'shuffle', 'homing', 'demo', 'settings'] as const;
export type RouteName = (typeof ROUTE_NAMES)[number];

/** Screens listed in the navigation (demo mode is reached from Help and the Lobby). */
export const NAV_ROUTES: readonly RouteName[] = ['lobby', 'picker', 'dive', 'shuffle', 'homing', 'settings'];

/** Dive's modes: free flight, or Light Lab. */
export const DIVE_MODES = ['fly', 'light'] as const;
export type DiveMode = (typeof DIVE_MODES)[number];

/** A parsed location. */
export interface Route {
  readonly name: RouteName;
  /** A color passed in a shared link, already validated as a hex code. */
  readonly color?: string;
  /** Dive's mode (`#/dive?m=light`); only on the Dive route. */
  readonly mode?: DiveMode;
}

/** True for a known Dive mode. */
function isDiveMode(value: string | null): value is DiveMode {
  return value !== null && (DIVE_MODES as readonly string[]).includes(value);
}

/** Only 3- or 6-digit hex is accepted from a link; anything else is ignored. */
const HEX_PARAM = /^[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;

/** True for the known route names. */
function isRouteName(value: string): value is RouteName {
  return (ROUTE_NAMES as readonly string[]).includes(value);
}

/** Parses a location hash such as `#/picker?c=3A7F8C`. Unknown routes go to the lobby. */
export function parseHash(hash: string): Route {
  const body = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = body.split('?', 2);
  const name = isRouteName(path) ? path : 'lobby';
  const params = new URLSearchParams(query);
  const color = params.get('c');
  const mode = params.get('m');
  return {
    name,
    ...(color && HEX_PARAM.test(color) ? { color: `#${color.toUpperCase()}` } : {}),
    ...(name === 'dive' && isDiveMode(mode) && mode !== 'fly' ? { mode } : {}),
  };
}

/** Builds the hash for a route. */
export function toHash(route: Route): string {
  const base = route.name === 'lobby' ? '#/' : `#/${route.name}`;
  const params = new URLSearchParams();
  const hex = route.color?.replace(/^#/, '');
  if (hex && HEX_PARAM.test(hex)) {
    params.set('c', hex.toUpperCase());
  }
  if (route.name === 'dive' && route.mode && route.mode !== 'fly') {
    params.set('m', route.mode);
  }
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** Subscribes to hash changes. */
function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

/** The current route plus a function to move to another. */
export function useRoute(): [Route, (route: Route) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  const navigate = useCallback((route: Route) => {
    window.location.hash = toHash(route);
  }, []);
  return [parseHash(hash), navigate];
}
