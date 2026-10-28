// =============================================================================
// Name:             LiveRegion.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      A visually hidden "polite" live region. Screen readers
//                   read whatever the UI service announces (the current
//                   color's name and hex, "Copied", layout changes) without
//                   moving focus.
// Requirements:     React 19
// Associated Files: ../state/ui.ts, ../app/App.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { useServices } from '../app/services';
import { useStore } from '../app/store';

/** The announcer. Mount once, near the root. */
export function LiveRegion() {
  const { ui } = useServices();
  const announcement = useStore(ui.store, (s) => s.announcement);
  // Screen readers only speak when the text changes, so an invisible
  // zero-width space alternates with each announcement. That way repeating
  // the same message ("Copied", "Copied") is still read out.
  const marker = announcement.id % 2 === 0 ? '' : '\u200B';
  return (
    <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {announcement.text}
      {marker}
    </div>
  );
}
