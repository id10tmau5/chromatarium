// =============================================================================
// Name:             useTheme.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Keeps the page's appearance in sync with settings, the
//                   system's light/dark and reduced-motion preferences, the
//                   battery, and (for Chameleon) the current color.
// Requirements:     React 19, a browser with matchMedia
// Associated Files: apply.ts, fonts.ts, ../app/App.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Layout } from '@chromatarium/core-wasm';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { applyAppearance, resolveLowPower, resolveReduceMotion, resolveScheme, type Scheme } from './apply';
import { loadLayoutFonts } from './fonts';

/** Subscribes to a media query; returns whether it matches now. */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', listener);
      return () => list.removeEventListener('change', listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Minimal Battery Status API shape (Chromium only; absent elsewhere). */
interface BatteryLike extends EventTarget {
  readonly charging: boolean;
  readonly level: number;
}

/** True when the battery reports discharging below 20% (false where unknown). */
function useBatteryLow(): boolean {
  const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery;
  return useSyncExternalStore(
    (listener) => {
      let battery: BatteryLike | null = null;
      getBattery?.call(navigator).then(
        (b) => {
          battery = b;
          batteryState = !b.charging && b.level < 0.2;
          b.addEventListener('chargingchange', update);
          b.addEventListener('levelchange', update);
          listener();
        },
        () => undefined,
      );
      function update() {
        if (battery) {
          batteryState = !battery.charging && battery.level < 0.2;
          listener();
        }
      }
      return () => {
        battery?.removeEventListener('chargingchange', update);
        battery?.removeEventListener('levelchange', update);
      };
    },
    () => batteryState,
    () => false,
  );
}
let batteryState = false;

/**
 * The layout on screen: a temporary override (demo mode) or the setting.
 * Reusable by anything that needs to know which shell is showing.
 */
export function useEffectiveLayout(): Layout {
  const { settings, ui } = useServices();
  const chosen = useStore(settings.store, (s) => s.effective.ui.layout);
  const override = useStore(ui.store, (s) => s.layoutOverride);
  return override ?? chosen;
}

/** Applies appearance settings to <html>; returns the resolved light/dark scheme. */
export function useTheme(): Scheme {
  const { engine, settings, color } = useServices();
  const ui = useStore(settings.store, (s) => s.effective.ui);
  const layout = useEffectiveLayout();
  const motion = useStore(settings.store, (s) => s.effective.motion);
  const hex = useStore(color.store, (s) => s.current.info.report.hex);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const systemReduce = useMediaQuery('(prefers-reduced-motion: reduce)');
  const batteryLow = useBatteryLow();
  const scheme = resolveScheme(ui.theme, systemDark);

  // Chameleon tokens follow the current color (recomputed only when it changes).
  const chameleon = useMemo(() => {
    if (ui.theme !== 'chameleon') {
      return null;
    }
    const result = engine.chameleon(hex, scheme === 'dark');
    return result.ok ? result.value : null;
  }, [engine, hex, scheme, ui.theme]);

  useEffect(() => {
    applyAppearance(document.documentElement, {
      layout,
      scheme,
      chameleon,
      reduceMotion: resolveReduceMotion(motion.reduceMotion, systemReduce),
      lowPower: resolveLowPower(motion.lowPower, batteryLow),
    });
    loadLayoutFonts(layout);
  }, [layout, scheme, chameleon, motion.reduceMotion, motion.lowPower, systemReduce, batteryLow]);

  return scheme;
}
