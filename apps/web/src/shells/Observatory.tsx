// =============================================================================
// Name:             Observatory.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Observatory layout (default): a quiet header, the
//                   stage, and one side panel. The color is the brightest
//                   thing on screen.
// Requirements:     React 19
// Associated Files: controls.tsx, types.ts, shells.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { Notices } from '../components/Notices';
import { Brand, FooterInfo, HelpMenu, LayoutSwitcher, NavLinks, ThemeButton } from './controls';
import type { ShellProps } from './types';

/** The Observatory shell. */
export function Observatory({ view }: ShellProps) {
  return (
    <div className="shell shell--observatory">
      <a className="skip-link" href="#main">
        {t('app.skipToContent')}
      </a>
      <header className="obs-header">
        <Brand title={view.title} />
        <NavLinks current={view.route} />
        <div className="obs-header__tools">
          <ThemeButton />
          <HelpMenu />
          <LayoutSwitcher />
        </div>
      </header>
      <Notices />
      <div className={`obs-body ${view.aside ? 'obs-body--split' : ''}`}>
        <main id="main" className="obs-main" tabIndex={-1}>
          {view.stage}
        </main>
        {view.aside && (
          <aside className="obs-aside" aria-label={view.asideLabel}>
            {view.aside}
          </aside>
        )}
      </div>
      <footer className="obs-footer">
        <FooterInfo />
      </footer>
    </div>
  );
}
