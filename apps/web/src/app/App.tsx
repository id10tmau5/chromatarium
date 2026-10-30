// =============================================================================
// Name:             App.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The app root: applies appearance, picks the layout shell,
//                   routes between screens, wires keyboard shortcuts,
//                   announces color changes to screen readers, and plays the
//                   screen-change wipe.
// Requirements:     React 19
// Associated Files: services.tsx, routes.ts, ../shells/, ../tools/views.tsx,
//                   ../theme/useTheme.ts, ../shortcuts/shortcuts.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useEffect, useRef } from 'react';
import { LiveRegion } from '../components/LiveRegion';
import { ShortcutsDialog } from '../components/ShortcutsDialog';
import { Wipe } from '../components/Wipe';
import { Glass } from '../shells/Glass';
import { LAYOUTS, THEMES, nextIn, useSetLayout } from '../shells/controls';
import { Observatory } from '../shells/Observatory';
import { Studio } from '../shells/Studio';
import { useShortcuts } from '../shortcuts/shortcuts';
import { resolveReduceMotion } from '../theme/apply';
import { useEffectiveLayout, useTheme } from '../theme/useTheme';
import { viewFor } from '../tools/views';
import { Tour } from '../tutorial/Tour';
import { ErrorBoundary } from './ErrorBoundary';
import { parseHash, useRoute } from './routes';
import { ServicesProvider, useServices, type Services } from './services';
import { useStore } from './store';

/** How long the color must settle before it is announced (ms). */
const ANNOUNCE_DELAY = 500;

/** Announces the current color after it stops changing. */
function useColorAnnouncements() {
  const { color, ui } = useServices();
  const report = useStore(color.store, (s) => s.current.info.report);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = window.setTimeout(() => ui.announce(t('output.announce', { description: report.description, hex: report.hex })), ANNOUNCE_DELAY);
    return () => window.clearTimeout(timer);
  }, [report, ui]);
}

/** Opens a color passed in a shared link (#/picker?c=3A7F8C), once per link. */
function useLinkedColor(linked: string | undefined) {
  const { color } = useServices();
  // The link present at startup was already used as the start color.
  const applied = useRef<string | undefined>(parseHash(window.location.hash).color);
  useEffect(() => {
    if (linked && linked !== applied.current) {
      applied.current = linked;
      color.setText(linked, 'link');
    }
  }, [linked, color]);
}

/** Keeps the color's hex case in step with the setting. */
function useHexCase() {
  const { color, settings } = useServices();
  const hexCase = useStore(settings.store, (s) => s.effective.output.hexCase);
  useEffect(() => color.refresh(hexCase === 'lower'), [hexCase, color]);
}

/** Everything inside the services provider. */
function AppInner() {
  const { engine, color, settings, ui } = useServices();
  const [route, navigate] = useRoute();
  const scheme = useTheme();
  const layout = useEffectiveLayout();
  const theme = useStore(settings.store, (s) => s.effective.ui.theme);
  const motion = useStore(settings.store, (s) => s.effective.motion);
  const css = useStore(color.store, (s) => s.current.info.css);
  const setLayout = useSetLayout();
  useColorAnnouncements();
  useLinkedColor(route.color);
  useHexCase();

  useEffect(() => {
    document.documentElement.dataset['engine'] = engine.kind;
  }, [engine]);

  // Demo mode's layout lasts only while its screen is open.
  useEffect(() => {
    if (route.name !== 'demo') {
      ui.resetLayoutOverride();
    }
  }, [route.name, ui]);

  useShortcuts({
    help: () => ui.setShortcutsOpen(true),
    cycleLayout: () => setLayout(nextIn(LAYOUTS, layout)),
    cycleTheme: () => {
      const next = nextIn(THEMES, theme);
      settings.set('ui.theme', next);
      ui.announce(t('theme.changed', { name: t(`theme.${next}`) }));
    },
    undo: () => color.undo(),
    redo: () => color.redo(),
    goLobby: () => navigate({ name: 'lobby' }),
    goPicker: () => navigate({ name: 'picker' }),
    goSettings: () => navigate({ name: 'settings' }),
  });

  // Move focus to the new screen's content after navigation (not on first load).
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    document.getElementById('main')?.focus({ preventScroll: false });
  }, [route.name, route.mode]);

  const view = viewFor(route);
  // The tab title names the screen (Dive and Light Lab are one route, two modes).
  useEffect(() => {
    document.title = `${view.title} · ${t('app.name')}`;
  }, [view.title]);
  const wipeEnabled = !motion.skipAnimations && !resolveReduceMotion(motion.reduceMotion, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return (
    <>
      <ErrorBoundary key={route.name}>
        {layout === 'studio' ? <Studio view={view} /> : layout === 'glass' ? <Glass view={view} scheme={scheme} /> : <Observatory view={view} />}
      </ErrorBoundary>
      <Tour route={route.name} />
      <ShortcutsDialog />
      <LiveRegion />
      <Wipe trigger={route.name} color={css} enabled={wipeEnabled} />
    </>
  );
}

/** The app. */
export function App({ services }: { services: Services }) {
  return (
    <ServicesProvider services={services}>
      <AppInner />
    </ServicesProvider>
  );
}
