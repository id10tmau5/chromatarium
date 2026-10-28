// =============================================================================
// Name:             views.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Maps each route to its screen's parts (title, stage,
//                   optional side panel) for the layout shell to arrange.
// Requirements:     React 19
// Associated Files: ../shells/types.ts, ../app/App.tsx, lobby/, picker/, settings/
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import type { RouteName } from '../app/routes';
import { OutputPanel } from '../components/OutputPanel';
import type { ToolView } from '../shells/types';
import { Lobby } from './lobby/Lobby';
import { PickerStage } from './picker/PickerStage';
import { SettingsEditor } from './settings/SettingsEditor';

/** The parts of the screen for a route. */
export function viewFor(route: RouteName): ToolView {
  switch (route) {
    case 'lobby':
      return { route, title: t('route.lobby'), stage: <Lobby /> };
    case 'picker':
      return {
        route,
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
    case 'settings':
      return { route, title: t('route.settings'), stage: <SettingsEditor /> };
  }
}
