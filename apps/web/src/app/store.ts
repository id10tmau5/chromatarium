// =============================================================================
// Name:             store.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      A tiny observable store built on React's
//                   useSyncExternalStore. Replaces a state-management
//                   library: about 40 lines with no dependency (D-030).
// Requirements:     React 19
// Associated Files: ../state/color.ts, ../state/settings.ts, ../state/ui.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { useSyncExternalStore } from 'react';

/** A value that components can read and subscribe to. */
export interface Store<S> {
  // Written as function-valued properties (not methods) because they never
  // use `this`, so they can be passed around freely (for example straight
  // into useSyncExternalStore).
  /** The current state. Never mutate it; replace it with `set`. */
  readonly get: () => S;
  /** Replaces the state and notifies subscribers (skipped if unchanged). */
  readonly set: (next: S | ((previous: S) => S)) => void;
  /** Calls `listener` after every change; returns an unsubscribe function. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** Creates a store holding `initial`. */
export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      const value = typeof next === 'function' ? (next as (previous: S) => S)(state) : next;
      if (Object.is(value, state)) {
        return;
      }
      state = value;
      // Copy first, so a listener that unsubscribes doesn't skip another.
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Reads a store in a component and re-renders when it changes.
 *
 * `select` must return either a primitive or an object that already exists
 * in the state (never a new object or array built inside the selector), or
 * React will loop. Build derived objects with useMemo instead.
 */
export function useStore<S, T = S>(store: Store<S>, select: (state: S) => T = (s) => s as unknown as T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get()),
  );
}
