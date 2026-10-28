// =============================================================================
// Name:             steps.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Every tutorial step, tagged with the version it was added
//                   in and its track. After an update, only steps newer than
//                   the "last seen" version appear (D-018). Each step points
//                   at an element marked with a matching data-tour attribute.
// Requirements:     TypeScript 6.0+
// Associated Files: logic.ts, Tour.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { TutorialTrack } from '@chromatarium/core-wasm';
import type { MessageKey } from '@chromatarium/i18n';
import type { RouteName } from '../app/routes';

/** One tutorial step. */
export interface TourStep {
  readonly id: string;
  /** The release that introduced the feature (MAJOR.MINOR.PATCH). */
  readonly since: string;
  /** Basic steps show on both tracks; advanced steps only on the advanced track. */
  readonly track: TutorialTrack;
  /** The screen it appears on, or "any". */
  readonly route: RouteName | 'any';
  /** The `data-tour` value of the element it points at. */
  readonly target: string;
  readonly title: MessageKey;
  readonly body: MessageKey;
}

/**
 * The steps, in order. To add a step for a new feature: give it the new
 * version in `since`, add `data-tour="<target>"` to the element, and add the
 * two messages to packages/i18n/src/en.ts.
 */
export const STEPS: readonly TourStep[] = [
  { id: 'welcome', since: '0.0.1', track: 'basic', route: 'lobby', target: 'lobby-tools', title: 'tour.welcome.title', body: 'tour.welcome.body' },
  { id: 'layouts', since: '0.0.1', track: 'basic', route: 'any', target: 'layout-switcher', title: 'tour.layout.title', body: 'tour.layout.body' },
  { id: 'input', since: '0.0.1', track: 'basic', route: 'picker', target: 'color-input', title: 'tour.input.title', body: 'tour.input.body' },
  { id: 'plane', since: '0.0.1', track: 'basic', route: 'picker', target: 'plane', title: 'tour.plane.title', body: 'tour.plane.body' },
  { id: 'output', since: '0.0.1', track: 'basic', route: 'picker', target: 'output-panel', title: 'tour.output.title', body: 'tour.output.body' },
  { id: 'dive', since: '0.0.1', track: 'basic', route: 'dive', target: 'dive-stage', title: 'tour.dive.title', body: 'tour.dive.body' },
  { id: 'dive-use', since: '0.0.1', track: 'basic', route: 'dive', target: 'dive-use', title: 'tour.diveUse.title', body: 'tour.diveUse.body' },
  { id: 'light-lab', since: '0.0.1', track: 'basic', route: 'dive', target: 'light-lab', title: 'tour.light.title', body: 'tour.light.body' },
  { id: 'shuffle', since: '0.0.1', track: 'basic', route: 'shuffle', target: 'shuffle-button', title: 'tour.shuffle.title', body: 'tour.shuffle.body' },
  { id: 'homing', since: '0.0.1', track: 'basic', route: 'homing', target: 'homing-input', title: 'tour.homing.title', body: 'tour.homing.body' },
  { id: 'settings', since: '0.0.1', track: 'advanced', route: 'settings', target: 'settings-form', title: 'tour.settings.title', body: 'tour.settings.body' },
  { id: 'demo', since: '0.0.1', track: 'advanced', route: 'demo', target: 'demo-controls', title: 'tour.demo.title', body: 'tour.demo.body' },
  { id: 'shortcuts', since: '0.0.1', track: 'advanced', route: 'any', target: 'help-menu', title: 'tour.shortcuts.title', body: 'tour.shortcuts.body' },
];
