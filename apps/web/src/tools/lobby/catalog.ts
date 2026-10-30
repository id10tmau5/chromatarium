// =============================================================================
// Name:             catalog.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The tool catalog shown in the Lobby: every tool, its
//                   status and the version it is planned for. Matches
//                   docs/ROADMAP.md; update both together.
// Requirements:     TypeScript 6.0+
// Associated Files: Lobby.tsx, ../../../../../docs/ROADMAP.md
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { MessageKey } from '@chromatarium/i18n';
import type { DiveMode, RouteName } from '../../app/routes';

/** Where a tool stands. */
export type ToolStatus = 'ready' | 'next' | 'planned';

/** One catalog entry. */
export interface ToolEntry {
  readonly id: string;
  readonly name: MessageKey;
  readonly description: MessageKey;
  readonly status: ToolStatus;
  /** The release it arrives in (for not-yet-ready tools). */
  readonly version?: string;
  /** Where it opens (ready tools only). */
  readonly route?: RouteName;
  /** Dive mode to open in (Light Lab is a Dive mode). */
  readonly mode?: DiveMode;
}

/** Every tool, in the order the Lobby shows them. */
export const CATALOG: readonly ToolEntry[] = [
  { id: 'picker', name: 'tool.picker.name', description: 'tool.picker.description', status: 'ready', route: 'picker' },
  { id: 'settings', name: 'tool.settings.name', description: 'tool.settings.description', status: 'ready', route: 'settings' },
  { id: 'dive', name: 'tool.dive.name', description: 'tool.dive.description', status: 'ready', route: 'dive' },
  { id: 'shuffle', name: 'tool.shuffle.name', description: 'tool.shuffle.description', status: 'ready', route: 'shuffle' },
  { id: 'homing', name: 'tool.homing.name', description: 'tool.homing.description', status: 'ready', route: 'homing' },
  { id: 'lightLab', name: 'tool.lightLab.name', description: 'tool.lightLab.description', status: 'ready', route: 'dive', mode: 'light' },
  { id: 'mirror', name: 'tool.mirror.name', description: 'tool.mirror.description', status: 'planned', version: '0.1' },
  { id: 'showroom', name: 'tool.showroom.name', description: 'tool.showroom.description', status: 'planned', version: '0.1' },
  { id: 'loom', name: 'tool.loom.name', description: 'tool.loom.description', status: 'planned', version: '0.2' },
  { id: 'facade', name: 'tool.facade.name', description: 'tool.facade.description', status: 'planned', version: '0.2' },
  { id: 'testbench', name: 'tool.testbench.name', description: 'tool.testbench.description', status: 'planned', version: '0.3' },
  { id: 'qraft', name: 'tool.qraft.name', description: 'tool.qraft.description', status: 'planned', version: '0.4' },
  { id: 'glyph', name: 'tool.glyph.name', description: 'tool.glyph.description', status: 'planned', version: '0.4' },
  { id: 'drift', name: 'tool.drift.name', description: 'tool.drift.description', status: 'planned', version: '0.4' },
  { id: 'chorus', name: 'tool.chorus.name', description: 'tool.chorus.description', status: 'planned', version: '0.5' },
];
