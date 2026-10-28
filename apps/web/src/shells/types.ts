// =============================================================================
// Name:             types.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The contract between screens and layout shells. A screen
//                   supplies its parts (title, main stage, optional side
//                   panel); each shell arranges the same parts its own way,
//                   so nothing is built three times (D-008).
// Requirements:     React 19
// Associated Files: Shell.tsx, ../tools/views.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { ReactNode } from 'react';
import type { RouteName } from '../app/routes';

/** A screen's parts. */
export interface ToolView {
  readonly route: RouteName;
  /** Visible screen name, for example "Picker". */
  readonly title: string;
  /** The main content. */
  readonly stage: ReactNode;
  /** Optional side panel (the Picker's color codes). */
  readonly aside?: ReactNode;
  /** Accessible name for the side panel. */
  readonly asideLabel?: string;
}

/** What every shell receives. */
export interface ShellProps {
  readonly view: ToolView;
}
