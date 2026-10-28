// =============================================================================
// Name:             logic.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Decides which tutorial steps to show: newer than the last
//                   version seen (unless replaying), on the chosen track, on
//                   this screen, and not already seen this visit. Pure and
//                   unit-tested.
// Requirements:     TypeScript 6.0+
// Associated Files: steps.ts, Tour.tsx, logic.test.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { TutorialTrack } from '@chromatarium/core-wasm';
import type { RouteName } from '../app/routes';
import type { TourStep } from './steps';

/** Parses MAJOR.MINOR.PATCH; anything malformed counts as 0.0.0. */
export function parseVersion(text: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(text);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
}

/** Negative if a < b, zero if equal, positive if a > b. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  for (let i = 0; i < 3; i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/** What the decision depends on. */
export interface TourContext {
  readonly track: TutorialTrack;
  readonly lastSeen: string;
  readonly route: RouteName;
  readonly seen: ReadonlySet<string>;
  readonly replay: boolean;
}

/** True when a step belongs to the chosen track (advanced includes basic). */
function onTrack(step: TourStep, track: TutorialTrack): boolean {
  return track === 'advanced' || step.track === 'basic';
}

/** Steps newer than `lastSeen` (or all, when replaying) on the chosen track. */
export function relevantSteps(steps: readonly TourStep[], context: Omit<TourContext, 'route' | 'seen'>): TourStep[] {
  return steps.filter((step) => onTrack(step, context.track) && (context.replay || compareVersions(step.since, context.lastSeen) > 0));
}

/** The steps to show right now, in order. */
export function pendingSteps(steps: readonly TourStep[], context: TourContext): TourStep[] {
  return relevantSteps(steps, context).filter(
    (step) => (step.route === 'any' || step.route === context.route) && !context.seen.has(step.id),
  );
}

/** True when every relevant step has been seen (time to record the version). */
export function allSeen(steps: readonly TourStep[], context: Omit<TourContext, 'route'>): boolean {
  return relevantSteps(steps, context).every((step) => context.seen.has(step.id));
}
