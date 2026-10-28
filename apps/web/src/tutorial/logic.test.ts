// =============================================================================
// Name:             logic.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for tutorial step selection by version, track,
//                   screen and progress.
// Requirements:     Vitest 5
// Associated Files: logic.ts, steps.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import { allSeen, compareVersions, parseVersion, pendingSteps } from './logic';
import { STEPS, type TourStep } from './steps';

const base = { track: 'basic', lastSeen: '0.0.0', route: 'picker', seen: new Set<string>(), replay: false } as const;

describe('versions', () => {
  it('parses and compares, treating junk as 0.0.0', () => {
    expect(parseVersion('1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('1.2')).toEqual([0, 0, 0]);
    expect(compareVersions('0.0.10', '0.0.9')).toBeGreaterThan(0);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
  });
});

describe('pendingSteps', () => {
  it('shows basic steps for this screen and "any" screens', () => {
    expect(pendingSteps(STEPS, base).map((s) => s.id)).toEqual(['layouts', 'input', 'plane', 'output']);
  });

  it('adds advanced steps on the advanced track', () => {
    expect(pendingSteps(STEPS, { ...base, track: 'advanced' }).map((s) => s.id)).toContain('shortcuts');
  });

  it('hides steps already seen this visit or in this version', () => {
    expect(pendingSteps(STEPS, { ...base, seen: new Set(['layouts']) }).map((s) => s.id)).not.toContain('layouts');
    expect(pendingSteps(STEPS, { ...base, lastSeen: '0.0.1' })).toEqual([]);
  });

  it('shows only steps newer than the last version seen', () => {
    const steps: TourStep[] = [{ ...(STEPS[1] as TourStep), id: 'new', since: '0.0.2' }, ...STEPS];
    expect(pendingSteps(steps, { ...base, lastSeen: '0.0.1' }).map((s) => s.id)).toEqual(['new']);
  });

  it('replay ignores the version', () => {
    expect(pendingSteps(STEPS, { ...base, lastSeen: '9.9.9', replay: true }).length).toBeGreaterThan(0);
  });
});

describe('allSeen', () => {
  it('is true only once every relevant step was seen', () => {
    const ids = STEPS.filter((s) => s.track === 'basic').map((s) => s.id);
    expect(allSeen(STEPS, { ...base, seen: new Set(ids.slice(1)) })).toBe(false);
    expect(allSeen(STEPS, { ...base, seen: new Set(ids) })).toBe(true);
  });
});
