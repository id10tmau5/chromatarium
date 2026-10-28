// =============================================================================
// Name:             Wipe.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The screen-change transition: a circle of the current
//                   color sweeps across and clears away, revealing the next
//                   screen. Decorative only (hidden from screen readers) and
//                   skipped entirely when motion is reduced or animations
//                   are turned off.
// Requirements:     React 19
// Associated Files: ../app/App.tsx, components.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { useState } from 'react';

interface WipeProps {
  /** Changes whenever a new wipe should play (for example the route name). */
  readonly trigger: string;
  /** CSS color for the sweep. */
  readonly color: string;
  /** False when motion is reduced or animations are skipped. */
  readonly enabled: boolean;
}

/** Plays a wipe each time `trigger` changes (never on first render). */
export function Wipe({ trigger, color, enabled }: WipeProps) {
  const [lastTrigger, setLastTrigger] = useState(trigger);
  const [playing, setPlaying] = useState<number | null>(null);
  // React's "adjust state while rendering" pattern: no effect, no extra pass.
  if (trigger !== lastTrigger) {
    setLastTrigger(trigger);
    setPlaying(enabled ? (playing ?? 0) + 1 : null);
  }

  if (playing === null) {
    return null;
  }
  return (
    <div
      key={playing}
      className="wipe"
      aria-hidden="true"
      style={{ ['--wipe-color' as string]: color }}
      onAnimationEnd={() => setPlaying(null)}
    />
  );
}
