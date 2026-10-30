// =============================================================================
// Name:             views.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Maps each route to its screen's parts (title, stage,
//                   optional side panel) for the layout shell to arrange.
//                   The 3D tools are loaded on demand (code splitting).
// Requirements:     React 19
// Associated Files: ../shells/types.ts, ../app/App.tsx, lobby/, picker/, settings/,
//                   dive/, shuffle/, homing/, demo/
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { lazy, Suspense, type ReactNode } from 'react';
import type { Route } from '../app/routes';
import { OutputPanel } from '../components/OutputPanel';
import type { ToolView } from '../shells/types';
import { Lobby } from './lobby/Lobby';
import { PickerStage } from './picker/PickerStage';
import { SettingsEditor } from './settings/SettingsEditor';

// The 3D tools load on demand, so three.js isn't part of the startup bundle
// (performance budget: startup JavaScript ≤ 250 KB gzipped).
const DiveView = lazy(() => import('./dive/DiveView').then((m) => ({ default: m.DiveView })));
const ShuffleView = lazy(() => import('./shuffle/ShuffleView').then((m) => ({ default: m.ShuffleView })));
const HomingView = lazy(() => import('./homing/HomingView').then((m) => ({ default: m.HomingView })));
const DemoView = lazy(() => import('./demo/DemoView').then((m) => ({ default: m.DemoView })));

/** Shows a loading line while a 3D tool downloads. */
function Loading3D({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <p className="space-tool__status" role="status">
          {t('stage.loading')}
        </p>
      }
    >
      {children}
    </Suspense>
  );
}

/** A 3D tool's view: the tool, plus the color codes beside it. */
function spaceView(route: Route, title: string, stage: ReactNode): ToolView {
  return { route: route.name, title, stage: <Loading3D>{stage}</Loading3D>, aside: <OutputPanel />, asideLabel: t('output.title') };
}

/** The parts of the screen for a route. */
export function viewFor(route: Route): ToolView {
  switch (route.name) {
    case 'lobby':
      return { route: route.name, title: t('route.lobby'), stage: <Lobby /> };
    case 'picker':
      return {
        route: route.name,
        title: t('route.picker'),
        stage: (
          <>
            <h1 className="visually-hidden">{t('picker.title')}</h1>
            <PickerStage />
          </>
        ),
        aside: <OutputPanel />,
        asideLabel: t('output.title'),
      };
    case 'dive':
      return spaceView(route, route.mode === 'light' ? t('dive.mode.light') : t('route.dive'), <DiveView mode={route.mode ?? 'fly'} />);
    case 'shuffle':
      return spaceView(route, t('route.shuffle'), <ShuffleView />);
    case 'homing':
      return spaceView(route, t('route.homing'), <HomingView />);
    case 'demo':
      return spaceView(route, t('route.demo'), <DemoView />);
    case 'settings':
      return { route: route.name, title: t('route.settings'), stage: <SettingsEditor /> };
  }
}
