// =============================================================================
// Name:             color.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The current-color store with undo/redo history. Every
//                   way of picking a color (typing, sliders, the plane,
//                   random, a shared link) goes through here, so history and
//                   the output panel always agree.
// Requirements:     React 19
// Associated Files: ../app/store.ts, ../tools/picker/PickerStage.tsx,
//                   ../components/OutputPanel.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { err, ok, type ColorInfo, type Engine, type Oklch, type Result } from '@chromatarium/core-wasm';
import { createStore, type Store } from '../app/store';

/** What produced a color (used to merge rapid slider moves into one undo step). */
export type ColorSource = 'start' | 'text' | 'slider' | 'plane' | 'random' | 'link' | 'mirror' | 'dive' | 'shuffle' | 'homing' | 'lightLab' | 'demo';

/** One point in history. */
export interface ColorEntry {
  readonly info: ColorInfo;
  /** The OKLCH the controls show. Kept separately from `info` so a slider
   *  doesn't jump when an out-of-gamut color is mapped for display. */
  readonly lch: Oklch;
  readonly source: ColorSource;
  readonly at: number;
}

/** The store's state. */
export interface ColorState {
  readonly current: ColorEntry;
  readonly past: readonly ColorEntry[];
  readonly future: readonly ColorEntry[];
}

/** The store plus its actions. */
export interface ColorService {
  readonly store: Store<ColorState>;
  /** Sets the color from any text (hex, rgb(), oklch(), names...). */
  setText(text: string, source?: ColorSource): Result<ColorInfo>;
  /** Sets the color from OKLCH numbers. */
  setLch(lch: Oklch, source: ColorSource): Result<ColorInfo>;
  /** Re-reads the current color, for example after the hex case setting changes. */
  refresh(lowercase: boolean): void;
  undo(): void;
  redo(): void;
}

/** Undo history length. */
export const MAX_HISTORY = 100;
/** Moves from the same continuous control within this many ms merge into one step. */
export const COALESCE_MS = 700;

/** The color shown on first load. */
export const START_COLOR = '#3A7F8C';

/** Creates the color service. `now` is injectable for tests. */
export function createColorService(
  engine: Engine,
  options: { initial?: string; lowercase?: boolean; now?: () => number } = {},
): ColorService {
  const now = options.now ?? (() => Date.now());
  let lowercase = options.lowercase ?? false;
  const start = engine.analyze(options.initial ?? START_COLOR, lowercase);
  const fallback = start.ok ? start : engine.analyze(START_COLOR, lowercase);
  if (!fallback.ok) {
    throw new Error(`The color engine could not read the start color: ${fallback.error}`);
  }
  const store = createStore<ColorState>({
    current: { info: fallback.value, lch: fallback.value.oklch, source: 'start', at: now() },
    past: [],
    future: [],
  });

  /** Records a new current color, merging continuous moves into one step. */
  const push = (info: ColorInfo, lch: Oklch, source: ColorSource) => {
    const entry: ColorEntry = { info, lch, source, at: now() };
    store.set((state) => {
      const continuous =
        (source === 'slider' || source === 'plane') &&
        state.current.source === source &&
        entry.at - state.current.at < COALESCE_MS;
      const past = continuous ? state.past : [...state.past, state.current].slice(-MAX_HISTORY);
      return { current: entry, past, future: [] };
    });
  };

  return {
    store,
    setText: (text, source = 'text') => {
      const result = engine.analyze(text, lowercase);
      if (result.ok) {
        push(result.value, result.value.oklch, source);
      }
      return result;
    },
    setLch: (lch, source) => {
      const result = engine.analyzeOklch(lch.l, lch.c, lch.h, lowercase);
      if (result.ok) {
        push(result.value, lch, source);
      }
      return result;
    },
    refresh: (nextLowercase) => {
      lowercase = nextLowercase;
      const { current } = store.get();
      const again = engine.analyze(current.info.report.input, lowercase);
      if (again.ok) {
        store.set((state) => ({ ...state, current: { ...state.current, info: again.value } }));
      }
    },
    undo: () =>
      store.set((state) => {
        const previous = state.past.at(-1);
        return previous
          ? { current: { ...previous, at: now() }, past: state.past.slice(0, -1), future: [state.current, ...state.future] }
          : state;
      }),
    redo: () =>
      store.set((state) => {
        const [next, ...rest] = state.future;
        return next ? { current: { ...next, at: now() }, past: [...state.past, state.current], future: rest } : state;
      }),
  };
}

/** A fresh random seed: a whole number up to 2^53 − 1, from the browser's secure generator. */
export function randomSeed(): number {
  const words = new Uint32Array(2);
  crypto.getRandomValues(words);
  return (words[0] ?? 0) % 0x200000 * 0x100000000 + (words[1] ?? 0);
}

/** Picks a random color and makes it current. */
export function pickRandom(engine: Engine, service: ColorService): Result<ColorInfo> {
  const result = engine.randomColors(randomSeed(), 1);
  if (!result.ok) {
    return result;
  }
  const hex = result.value.colors[0];
  return hex ? service.setText(hex, 'random') : err('the engine returned no color');
}

export { ok };
