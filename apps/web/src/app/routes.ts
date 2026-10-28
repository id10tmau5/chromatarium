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
export const ROUTE_NAMES = ['lobby', 'picker', 'settings'] as const;
export type RouteName = (typeof ROUTE_NAMES)[number];

/** A parsed location. */
export interface Route {
  readonly name: RouteName;
  /** A color passed in a shared link, already validated as a hex code. */
  readonly color?: string;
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
  const color = new URLSearchParams(query).get('c');
  return color && HEX_PARAM.test(color) ? { name, color: `#${color.toUpperCase()}` } : { name };
}

/** Builds the hash for a route. */
export function toHash(route: Route): string {
  const base = route.name === 'lobby' ? '#/' : `#/${route.name}`;
  const hex = route.color?.replace(/^#/, '');
  return hex && HEX_PARAM.test(hex) ? `${base}?c=${hex.toUpperCase()}` : base;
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
