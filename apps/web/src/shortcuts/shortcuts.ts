// =============================================================================
// Name:             shortcuts.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The keyboard shortcut registry and the hook that listens
//                   for them. One list feeds both the key handling and the
//                   shortcut cheat sheet, so they can't disagree. Shortcuts
//                   pause while someone is typing in a text field.
// Requirements:     React 19
// Associated Files: ../components/ShortcutsDialog.tsx, ../app/App.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { MessageKey } from '@chromatarium/i18n';
import { useEffect, useRef } from 'react';

/** Every shortcut's identifier. */
export type ShortcutId =
  | 'help'
  | 'cycleLayout'
  | 'cycleTheme'
  | 'undo'
  | 'redo'
  | 'goLobby'
  | 'goPicker'
  | 'goSettings';

/** One shortcut: how it's shown, what it does, and how to detect it. */
export interface Shortcut {
  readonly id: ShortcutId;
  /** Keys as shown in the cheat sheet, for example ["Alt", "L"]. */
  readonly keys: readonly string[];
  readonly description: MessageKey;
  readonly matches: (event: KeyboardEvent) => boolean;
}

/** Ctrl on Windows/Linux, Cmd on macOS. */
const primary = (e: KeyboardEvent) => e.ctrlKey || e.metaKey;

/**
 * The shortcut list. `event.code` (the physical key) is used with Alt
 * because on macOS Option+L types "¬" rather than "l".
 */
export const SHORTCUTS: readonly Shortcut[] = [
  { id: 'help', keys: ['?'], description: 'shortcuts.help', matches: (e) => e.key === '?' && !primary(e) && !e.altKey },
  { id: 'cycleLayout', keys: ['Alt', 'L'], description: 'shortcuts.cycleLayout', matches: (e) => e.altKey && e.code === 'KeyL' && !primary(e) },
  { id: 'cycleTheme', keys: ['Alt', 'T'], description: 'shortcuts.cycleTheme', matches: (e) => e.altKey && e.code === 'KeyT' && !primary(e) },
  { id: 'undo', keys: ['Ctrl', 'Z'], description: 'shortcuts.undo', matches: (e) => primary(e) && !e.shiftKey && e.code === 'KeyZ' },
  {
    id: 'redo',
    keys: ['Ctrl', 'Shift', 'Z'],
    description: 'shortcuts.redo',
    matches: (e) => primary(e) && ((e.shiftKey && e.code === 'KeyZ') || e.code === 'KeyY'),
  },
  { id: 'goLobby', keys: ['Alt', '1'], description: 'shortcuts.goLobby', matches: (e) => e.altKey && e.code === 'Digit1' },
  { id: 'goPicker', keys: ['Alt', '2'], description: 'shortcuts.goPicker', matches: (e) => e.altKey && e.code === 'Digit2' },
  { id: 'goSettings', keys: ['Alt', '3'], description: 'shortcuts.goSettings', matches: (e) => e.altKey && e.code === 'Digit3' },
];

/**
 * Keys inside a focused 3D view, for the cheat sheet. The keys themselves
 * live in three/rig.ts (STAGE_KEYS); a test keeps the two in step.
 */
export const STAGE_SHORTCUTS: readonly { readonly keys: readonly string[]; readonly description: MessageKey }[] = [
  { keys: ['W', 'A', 'S', 'D'], description: 'shortcuts.stage.move' },
  { keys: ['E', 'Q'], description: 'shortcuts.stage.lift' },
  { keys: ['←', '→', '↑', '↓'], description: 'shortcuts.stage.turn' },
  { keys: ['+', '−'], description: 'shortcuts.stage.zoom' },
  { keys: ['Shift'], description: 'shortcuts.stage.shift' },
];

/** True when the key press belongs to a text field (shortcuts must not steal it). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    // Range sliders and buttons don't take text, so shortcuts still apply.
    return !['range', 'checkbox', 'radio', 'button', 'submit', 'color'].includes(target.type);
  }
  return false;
}

/** The first shortcut a key press matches, or null. */
export function matchShortcut(event: KeyboardEvent): Shortcut | null {
  if (event.repeat || isTypingTarget(event.target)) {
    return null;
  }
  return SHORTCUTS.find((s) => s.matches(event)) ?? null;
}

/** Listens for shortcuts while mounted. Handlers may change between renders. */
export function useShortcuts(handlers: Partial<Record<ShortcutId, () => void>>): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = matchShortcut(event);
      const handler = shortcut ? latest.current[shortcut.id] : undefined;
      if (handler) {
        event.preventDefault();
        handler();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
