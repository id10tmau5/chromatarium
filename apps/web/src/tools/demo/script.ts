// =============================================================================
// Name:             script.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Demo mode's script and runner. The script is the seeded
//                   list of colors from the demo settings (same seed, same
//                   colors, so recordings repeat exactly). The runner flies
//                   to each in turn, lingers, and moves on; flying and
//                   timing are passed in, so it is testable without a GPU.
// Requirements:     TypeScript 6.0+
// Associated Files: DemoView.tsx, ../../autopilot/flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine, Result } from '@chromatarium/core-wasm';

/** How long each color stays on screen after landing (ms). */
export const DWELL_MS = 2500;

/** The colors a demo visits, from its seed and count (D-032: seeds are JS-safe). */
export function buildDemoScript(engine: Engine, seed: number, count: number): Result<readonly string[]> {
  const result = engine.randomColors(seed, count);
  return result.ok ? { ok: true, value: result.value.colors } : result;
}

/** What the runner needs from its surroundings. */
export interface DemoHooks {
  /** Flies to a color and calls `arrived` on landing. */
  readonly fly: (hex: string, arrived: () => void) => void;
  /** Runs `fn` after `ms`; returns a cancel function. */
  readonly schedule: (fn: () => void, ms: number) => () => void;
  /** A new color is starting (0-based). */
  readonly onStep: (index: number, hex: string) => void;
  /** Every color has been shown. */
  readonly onDone: () => void;
  /** Pause after each landing (defaults to DWELL_MS). */
  readonly dwellMs?: number;
}

/** Plays a script once. Stopping is safe at any point and final. */
export class DemoRunner {
  #steps: readonly string[];
  #hooks: DemoHooks;
  #cancel: (() => void) | null = null;
  #running = false;

  constructor(steps: readonly string[], hooks: DemoHooks) {
    this.#steps = steps;
    this.#hooks = hooks;
  }

  /** True between start and the end (or stop). */
  get running(): boolean {
    return this.#running;
  }

  /** Starts from the first color. */
  start(): void {
    this.#running = true;
    this.#visit(0);
  }

  /** Stops; no further callbacks fire. */
  stop(): void {
    this.#running = false;
    this.#cancel?.();
    this.#cancel = null;
  }

  /** Flies to step `index`, then waits and continues. */
  #visit(index: number): void {
    if (!this.#running) {
      return;
    }
    const hex = this.#steps[index];
    if (hex === undefined) {
      this.#running = false;
      this.#hooks.onDone();
      return;
    }
    this.#hooks.onStep(index, hex);
    this.#hooks.fly(hex, () => {
      if (this.#running) {
        this.#cancel = this.#hooks.schedule(() => this.#visit(index + 1), this.#hooks.dwellMs ?? DWELL_MS);
      }
    });
  }
}
