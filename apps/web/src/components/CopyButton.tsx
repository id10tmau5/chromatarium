// =============================================================================
// Name:             CopyButton.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      A button that copies text to the clipboard. If the
//                   browser refuses (no permission, insecure page, old
//                   browser), it selects the text instead and says to press
//                   Ctrl+C, so copying always works one way or the other.
// Requirements:     React 19
// Associated Files: OutputPanel.tsx, ../tools/picker/PickerStage.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useServices } from '../app/services';

/** Selects the contents of an element so the person can copy by hand. */
export function selectContents(element: HTMLElement | null): void {
  if (!element) {
    return;
  }
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(element);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Writes text to the clipboard; resolves false when the browser refuses. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

interface CopyButtonProps {
  /** What to copy. */
  readonly text: string;
  /** Accessible name, for example "Copy hex". */
  readonly label: string;
  /** Element holding the visible text, selected if copying fails. */
  readonly fallbackTarget?: RefObject<HTMLElement | null>;
  /** Visible button text (defaults to "Copy"). */
  readonly children?: string;
  readonly className?: string;
}

/** The copy button. */
export function CopyButton({ text, label, fallbackTarget, children, className = 'button' }: CopyButtonProps) {
  const { ui } = useServices();
  const [state, setState] = useState<'idle' | 'copied' | 'selected'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    const copied = await writeClipboard(text);
    if (!copied) {
      selectContents(fallbackTarget?.current ?? null);
    }
    const next = copied ? 'copied' : 'selected';
    setState(next);
    ui.announce(t(copied ? 'output.copied' : 'output.selected'));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1600);
  };

  const visible = state === 'copied' ? t('output.copied') : state === 'selected' ? t('output.selectedShort') : (children ?? t('output.copy'));
  return (
    <button type="button" className={className} aria-label={label} onClick={() => void copy()}>
      {visible}
    </button>
  );
}
