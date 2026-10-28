// =============================================================================
// Name:             Studio.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Studio layout: a pro-tool bar, a tool rail, the
//                   stage, a side panel and a status bar showing the current
//                   color, closer to a lighting board or vision mixer. On
//                   narrow screens the rail and panel stack.
// Requirements:     React 19
// Associated Files: controls.tsx, types.ts, shells.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { Notices } from '../components/Notices';
import { Brand, FooterInfo, HelpMenu, LayoutSwitcher, NavLinks, ThemeButton } from './controls';
import type { ShellProps } from './types';

/** The live status bar: current color, gamut, engine. */
function StatusBar() {
  const { color } = useServices();
  const info = useStore(color.store, (s) => s.current.info);
  return (
    <div className="studio-status__color">
      <span className="studio-status__chip" style={{ background: info.css }} aria-hidden="true" />
      <span className="mono">{info.report.hex}</span>
      <span>{info.report.description}</span>
      <span>{info.report.in_srgb_gamut ? t('status.inGamut') : t('status.outOfGamut')}</span>
    </div>
  );
}

/** The Studio shell. */
export function Studio({ view }: ShellProps) {
  return (
    <div className="shell shell--studio">
      <a className="skip-link" href="#main">
        {t('app.skipToContent')}
      </a>
      <header className="studio-bar">
        <Brand title={view.title} />
        <div className="studio-bar__tools">
          <ThemeButton />
          <HelpMenu />
          <LayoutSwitcher />
        </div>
      </header>
      <Notices />
      <div className={`studio-grid ${view.aside ? 'studio-grid--split' : ''}`}>
        <div className="studio-rail">
          <NavLinks current={view.route} vertical />
        </div>
        <main id="main" className="studio-main" tabIndex={-1}>
          {view.stage}
        </main>
        {view.aside && (
          <aside className="studio-aside" aria-label={view.asideLabel}>
            {view.aside}
          </aside>
        )}
      </div>
      <footer className="studio-status">
        <StatusBar />
        <FooterInfo />
      </footer>
    </div>
  );
}
