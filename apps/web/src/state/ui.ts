// =============================================================================
// Name:             ui.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Interface state that isn't a setting: screen-reader
//                   announcements, open dialogs, notices, and the tutorial's
//                   progress for this visit.
// Requirements:     React 19
// Associated Files: ../app/store.ts, ../components/LiveRegion.tsx,
//                   ../tutorial/Tour.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Layout } from '@chromatarium/core-wasm';
import { createStore, type Store } from '../app/store';

/** A dismissible message shown above the content. */
export interface Notice {
  readonly id: string;
  readonly tone: 'info' | 'warning';
  readonly text: string;
}

/** The store's state. */
export interface UiState {
  /** Latest screen-reader announcement; `id` changes even when text repeats. */
  readonly announcement: { readonly text: string; readonly id: number };
  readonly shortcutsOpen: boolean;
  readonly notices: readonly Notice[];
  /** Tutorial steps seen during this visit. */
  readonly tourSeen: readonly string[];
  /** True while replaying the tutorial from the Help menu. */
  readonly tourReplay: boolean;
  /** True after "Skip tutorial" for this visit. */
  readonly tourDismissed: boolean;
  /** A layout shown temporarily without changing the setting (demo mode). */
  readonly layoutOverride: Layout | null;
  /** True once someone picks a layout by hand while an override could apply. */
  readonly overrideDeclined: boolean;
}

/** The store plus its actions. */
export interface UiService {
  readonly store: Store<UiState>;
  announce(text: string): void;
  setShortcutsOpen(open: boolean): void;
  addNotice(notice: Notice): void;
  dismissNotice(id: string): void;
  markTourSeen(ids: readonly string[]): void;
  replayTour(): void;
  dismissTour(): void;
  /** Shows a layout for now without changing the setting; null ends it. */
  setLayoutOverride(layout: Layout | null): void;
  /** Ends any override because a layout was picked by hand (it stays declined until reset). */
  declineLayoutOverride(): void;
  /** Ends the override and forgets any decline (leaving demo mode). */
  resetLayoutOverride(): void;
  /**
   * Asks the element identified by `target` to take focus when it next
   * mounts. Used when an action replaces the element the user was on (each
   * layout is its own shell, so switching layouts remounts the switcher).
   */
  requestFocus(target: string): void;
  /** True, once, if focus was requested for `target`. */
  takeFocusRequest(target: string): boolean;
}

/** Creates the UI service. */
export function createUiService(initialNotices: readonly Notice[] = []): UiService {
  const store = createStore<UiState>({
    announcement: { text: '', id: 0 },
    shortcutsOpen: false,
    notices: initialNotices,
    tourSeen: [],
    tourReplay: false,
    tourDismissed: false,
    layoutOverride: null,
    overrideDeclined: false,
  });
  // Not part of the store: nothing renders from it.
  let focusRequest: string | null = null;
  return {
    store,
    requestFocus: (target) => {
      focusRequest = target;
    },
    takeFocusRequest: (target) => {
      if (focusRequest !== target) {
        return false;
      }
      focusRequest = null;
      return true;
    },
    announce: (text) => store.set((s) => ({ ...s, announcement: { text, id: s.announcement.id + 1 } })),
    setShortcutsOpen: (open) => store.set((s) => ({ ...s, shortcutsOpen: open })),
    addNotice: (notice) =>
      store.set((s) => ({ ...s, notices: [...s.notices.filter((n) => n.id !== notice.id), notice] })),
    dismissNotice: (id) => store.set((s) => ({ ...s, notices: s.notices.filter((n) => n.id !== id) })),
    markTourSeen: (ids) => store.set((s) => ({ ...s, tourSeen: [...new Set([...s.tourSeen, ...ids])] })),
    replayTour: () => store.set((s) => ({ ...s, tourSeen: [], tourReplay: true, tourDismissed: false })),
    dismissTour: () => store.set((s) => ({ ...s, tourReplay: false, tourDismissed: true })),
    setLayoutOverride: (layout) => store.set((s) => (s.layoutOverride === layout ? s : { ...s, layoutOverride: layout })),
    declineLayoutOverride: () => store.set((s) => (s.layoutOverride === null && s.overrideDeclined ? s : { ...s, layoutOverride: null, overrideDeclined: true })),
    resetLayoutOverride: () => store.set((s) => (s.layoutOverride === null && !s.overrideDeclined ? s : { ...s, layoutOverride: null, overrideDeclined: false })),
  };
}
