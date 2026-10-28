// =============================================================================
// Name:             Glass.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Glass layout: a full-bleed glow of the current color
//                   with translucent floating panels and a dock. A contrast
//                   guard makes panels more solid whenever the color behind
//                   them would make text hard to read; "reduce
//                   transparency" and low-power mode make them fully solid.
// Requirements:     React 19
// Associated Files: controls.tsx, types.ts, shells.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { Notices } from '../components/Notices';
import type { Scheme } from '../theme/apply';
import { Brand, FooterInfo, HelpMenu, LayoutSwitcher, NavLinks, ThemeButton } from './controls';
import type { ShellProps } from './types';

/**
 * How opaque panels must be, given the contrast between panel text and the
 * color glowing behind them. Below AA (4.5:1) panels go almost solid.
 */
export function glassOpacity(textContrastAgainstColor: number): string {
  if (textContrastAgainstColor >= 7) {
    return '62%';
  }
  return textContrastAgainstColor >= 4.5 ? '74%' : '88%';
}

/** The Glass shell. */
export function Glass({ view, scheme }: ShellProps & { scheme: Scheme }) {
  const { color } = useServices();
  const info = useStore(color.store, (s) => s.current.info);
  // Dark glass has white text; light glass has near-black text.
  const contrast = scheme === 'dark' ? info.contrastWhite : info.contrastBlack;
  return (
    <div
      className="shell shell--glass"
      style={{ ['--ambient' as string]: info.css, ['--glass-opacity' as string]: glassOpacity(contrast) }}
    >
      <div className="glass-ambient" aria-hidden="true" />
      <a className="skip-link" href="#main">
        {t('app.skipToContent')}
      </a>
      <header className="glass-card glass-top">
        <Brand title={view.title} />
        <div className="glass-top__tools">
          <ThemeButton />
          <HelpMenu />
        </div>
      </header>
      <Notices />
      <div className={`glass-body ${view.aside ? 'glass-body--split' : ''}`}>
        <main id="main" className="glass-card glass-main" tabIndex={-1}>
          {view.stage}
        </main>
        {view.aside && (
          <aside className="glass-card glass-aside" aria-label={view.asideLabel}>
            {view.aside}
          </aside>
        )}
      </div>
      <footer className="glass-card glass-dock">
        <NavLinks current={view.route} />
        <LayoutSwitcher />
        <FooterInfo />
      </footer>
    </div>
  );
}
