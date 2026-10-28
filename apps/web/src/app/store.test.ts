// =============================================================================
// Name:             store.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the tiny external store.
// Requirements:     Vitest 5
// Associated Files: store.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it, vi } from 'vitest';
import { createStore } from './store';

describe('createStore', () => {
  it('notifies subscribers on change and skips identical values', () => {
    const store = createStore({ n: 1 });
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.set({ n: 2 });
    store.set((s) => s);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ n: 2 });
    stop();
    store.set({ n: 3 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps notifying others when a listener unsubscribes mid-loop', () => {
    const store = createStore(0);
    const second = vi.fn();
    const stopFirst = store.subscribe(() => stopFirst());
    store.subscribe(second);
    store.set(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('exposes functions that work when detached from the object', () => {
    const store = createStore('a');
    const { get, set } = store;
    set('b');
    expect(get()).toBe('b');
  });
});
