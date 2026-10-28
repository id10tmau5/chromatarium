// =============================================================================
// Name:             demo.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for demo mode's script, runner and recorder helpers.
// Requirements:     Vitest 5
// Associated Files: script.ts, recorder.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createStubEngine } from '@chromatarium/core-wasm/stub';
import { describe, expect, it, vi } from 'vitest';
import { chooseMimeType, extensionFor, formatLabel, MIME_PREFERENCES, recordingName } from './recorder';
import { buildDemoScript, DemoRunner } from './script';

describe('demo script', () => {
  it('is the same for the same seed', () => {
    const engine = createStubEngine();
    const a = buildDemoScript(engine, 7, 5);
    const b = buildDemoScript(engine, 7, 5);
    expect(a.ok && a.value).toHaveLength(5);
    expect(a).toEqual(b);
    expect(buildDemoScript(engine, -1, 5).ok).toBe(false);
  });

  it('visits every color in order, lingering after each landing', () => {
    const order: string[] = [];
    const delays: number[] = [];
    const onDone = vi.fn();
    const runner = new DemoRunner(['#111111', '#222222'], {
      fly: (hex, arrived) => {
        order.push(hex);
        arrived();
      },
      schedule: (fn, ms) => {
        delays.push(ms);
        fn();
        return () => undefined;
      },
      onStep: vi.fn(),
      onDone,
      dwellMs: 10,
    });
    runner.start();
    expect(order).toEqual(['#111111', '#222222']);
    expect(delays).toEqual([10, 10]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(runner.running).toBe(false);
  });

  it('stops cleanly mid-flight', () => {
    const landings: (() => void)[] = [];
    const onDone = vi.fn();
    const schedule = vi.fn(() => () => undefined);
    const runner = new DemoRunner(['#111111', '#222222'], { fly: (_hex, arrived) => landings.push(arrived), schedule, onStep: vi.fn(), onDone });
    runner.start();
    runner.stop();
    landings.forEach((land) => land());
    expect(schedule).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('recorder helpers', () => {
  it('picks the best supported format', () => {
    expect(chooseMimeType(() => true)).toBe(MIME_PREFERENCES[0]);
    expect(chooseMimeType((t) => t.startsWith('video/mp4'))).toBe('video/mp4;codecs=avc1');
    expect(chooseMimeType(() => false)).toBeNull();
    expect(
      chooseMimeType(() => {
        throw new Error('nope');
      }),
    ).toBeNull();
  });

  it('names files and formats', () => {
    expect(extensionFor('video/mp4')).toBe('mp4');
    expect(extensionFor('video/webm;codecs=vp9')).toBe('webm');
    expect(formatLabel('video/webm;codecs=vp9')).toBe('WebM (VP9)');
    expect(formatLabel('video/mp4;codecs=avc1')).toBe('MP4 (H.264)');
    expect(recordingName(42, 'video/webm')).toBe('chromatarium-demo-seed-42.webm');
  });
});
