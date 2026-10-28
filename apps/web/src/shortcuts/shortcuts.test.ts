// =============================================================================
// Name:             shortcuts.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for shortcut matching, including that typing in a
//                   text field never triggers a shortcut.
// Requirements:     Vitest 5
// Associated Files: shortcuts.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { SHORTCUTS, isTypingTarget, matchShortcut } from './shortcuts';

/** A keydown event with an optional target. */
function key(init: KeyboardEventInit, target?: HTMLElement): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, ...init });
  if (target) {
    Object.defineProperty(event, 'target', { value: target });
  }
  return event;
}

describe('matchShortcut', () => {
  it('matches each shortcut by physical key', () => {
    expect(matchShortcut(key({ key: '?' }))?.id).toBe('help');
    expect(matchShortcut(key({ altKey: true, code: 'KeyL', key: '¬' }))?.id).toBe('cycleLayout');
    expect(matchShortcut(key({ ctrlKey: true, code: 'KeyZ' }))?.id).toBe('undo');
    expect(matchShortcut(key({ metaKey: true, shiftKey: true, code: 'KeyZ' }))?.id).toBe('redo');
    expect(matchShortcut(key({ ctrlKey: true, code: 'KeyY' }))?.id).toBe('redo');
    expect(matchShortcut(key({ altKey: true, code: 'Digit3' }))?.id).toBe('goSettings');
  });

  it('ignores repeats and plain typing', () => {
    expect(matchShortcut(key({ key: '?', repeat: true }))).toBeNull();
    expect(matchShortcut(key({ key: 'l' }))).toBeNull();
    const input = document.createElement('input');
    expect(matchShortcut(key({ key: '?' }, input))).toBeNull();
  });

  it('has unique ids', () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
  });
});

describe('isTypingTarget', () => {
  it('distinguishes text inputs from sliders and buttons', () => {
    const make = (type: string) => Object.assign(document.createElement('input'), { type });
    expect(isTypingTarget(make('text'))).toBe(true);
    expect(isTypingTarget(make('range'))).toBe(false);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
