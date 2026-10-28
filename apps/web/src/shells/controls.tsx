// =============================================================================
// Name:             controls.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Controls every layout shares: the layout switcher (an
//                   ARIA radio group with arrow-key movement), the theme
//                   button, navigation links, the Help menu and the footer
//                   with the source-code link the AGPL asks for. Each shell
//                   places them differently; they behave the same everywhere.
// Requirements:     React 19
// Associated Files: Observatory.tsx, Studio.tsx, Glass.tsx, shells.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Layout, Theme } from '@chromatarium/core-wasm';
import { t, type MessageKey } from '@chromatarium/i18n';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { NAV_ROUTES, toHash, type RouteName } from '../app/routes';
import { useEffectiveLayout } from '../theme/useTheme';
import { useServices } from '../app/services';
import { useStore } from '../app/store';

/** Layout order for the switcher and Alt+L. */
export const LAYOUTS: readonly Layout[] = ['observatory', 'studio', 'glass'];
/** Theme order for the theme button and Alt+T. */
export const THEMES: readonly Theme[] = ['system', 'light', 'dark', 'chameleon'];
/** Where the source code lives (AGPL-3.0 section 13: users can get the source). */
export const SOURCE_URL = 'https://github.com/id10tmau5/chromatarium';

/** The item after `current` in a list, wrapping around. */
export function nextIn<T>(list: readonly T[], current: T): T {
  return list[(list.indexOf(current) + 1) % list.length] as T;
}

/** Small line icons for each layout (decorative; the text label is the name). */
function LayoutIcon({ layout }: { layout: Layout }) {
  const paths: Record<Layout, string> = {
    observatory: 'M3 4h18v16H3zM15 4v16',
    studio: 'M3 4h18v16H3zM3 8h18M7 8v12M17 8v12M3 17h18',
    glass: 'M3 4h18v16H3zM6 7h6v4H6zM14 13h5v4h-5zM8 16h4',
  };
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={paths[layout]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Applies a layout and announces it. */
export function useSetLayout(): (layout: Layout) => void {
  const { settings, ui } = useServices();
  return (layout) => {
    // Choosing a layout by hand ends any temporary one (demo mode) for this visit.
    ui.declineLayoutOverride();
    const result = settings.set('ui.layout', layout);
    ui.announce(result.ok ? t('layout.changed', { name: t(`layout.${layout}`) }) : result.error);
  };
}

/** The three-button layout switcher (hidden if the setting turns it off). */
export function LayoutSwitcher() {
  const { settings, ui: uiService } = useServices();
  const ui = { ...useStore(settings.store, (s) => s.effective.ui), layout: useEffectiveLayout() };
  const setLayout = useSetLayout();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    // Each layout is a separate shell, so choosing one replaces this
    // switcher; the new one takes focus so keyboard users stay in place.
    if (uiService.takeFocusRequest(`layout-switcher:${ui.layout}`)) {
      refs.current[ui.layout]?.focus();
    }
  }, [ui.layout, uiService]);
  /** Switches layout and keeps focus on the switcher. */
  const choose = (layout: Layout) => {
    uiService.requestFocus(`layout-switcher:${layout}`);
    setLayout(layout);
    refs.current[layout]?.focus();
  };
  if (!ui.showLayoutSwitcher) {
    return null;
  }
  /** Arrow keys move and select, as in a native radio group. */
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    choose(LAYOUTS[(LAYOUTS.indexOf(ui.layout) + step + LAYOUTS.length) % LAYOUTS.length] ?? 'observatory');
  };
  return (
    <div className="layout-switcher" role="radiogroup" aria-label={t('layout.label')} data-tour="layout-switcher">
      {LAYOUTS.map((layout) => {
        const checked = ui.layout === layout;
        return (
          <button
            key={layout}
            ref={(node) => {
              refs.current[layout] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className="layout-switcher__option"
            title={t('layout.hint', { name: t(`layout.${layout}`) })}
            onClick={() => choose(layout)}
            onKeyDown={onKeyDown}
          >
            <LayoutIcon layout={layout} />
            <span className="layout-switcher__text">{t(`layout.${layout}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Cycles System → Light → Dark → Chameleon. */
export function ThemeButton() {
  const { settings, ui } = useServices();
  const theme = useStore(settings.store, (s) => s.effective.ui.theme);
  return (
    <button
      type="button"
      className="button"
      onClick={() => {
        const next = nextIn(THEMES, theme);
        settings.set('ui.theme', next);
        ui.announce(t('theme.changed', { name: t(`theme.${next}`) }));
      }}
    >
      {t('theme.button', { name: t(`theme.${theme}`) })}
    </button>
  );
}

/** Route → its name message. */
export const ROUTE_LABEL: Readonly<Record<RouteName, MessageKey>> = {
  lobby: 'route.lobby',
  picker: 'route.picker',
  dive: 'route.dive',
  shuffle: 'route.shuffle',
  homing: 'route.homing',
  demo: 'route.demo',
  settings: 'route.settings',
};

/** Links to each screen; the current one is marked for screen readers. */
export function NavLinks({ current, vertical = false }: { current: RouteName; vertical?: boolean }) {
  return (
    <nav aria-label={t('nav.label')}>
      <ul className={`nav-links ${vertical ? 'nav-links--vertical' : ''}`}>
        {NAV_ROUTES.map((name) => (
          <li key={name}>
            <a className="nav-links__link" href={toHash({ name })} aria-current={current === name ? 'page' : undefined}>
              {t(ROUTE_LABEL[name])}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A disclosure menu with Shortcuts, Replay tutorial and Demo mode. */
export function HelpMenu() {
  const { ui } = useServices();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Close on a click outside the menu, or on Escape.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div className="help-menu" ref={root} data-tour="help-menu">
      <button type="button" className="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
        {t('help.button')}
      </button>
      {open && (
        <ul id={menuId} className="help-menu__list">
          <li>
            <button type="button" className="button button--quiet" onClick={() => choose(() => ui.setShortcutsOpen(true))}>
              {t('help.shortcuts')}
            </button>
          </li>
          <li>
            <button type="button" className="button button--quiet" onClick={() => choose(() => ui.replayTour())}>
              {t('help.replayTutorial')}
            </button>
          </li>
          <li>
            <a className="button button--quiet" href={toHash({ name: 'demo' })} onClick={() => setOpen(false)}>
              {t('help.demo')}
            </a>
          </li>
        </ul>
      )}
    </div>
  );
}

/** Version and the source-code link. */
export function FooterInfo() {
  const { engine } = useServices();
  return (
    <p className="footer-info">
      <span>{t('app.version', { version: __APP_VERSION__ })}</span>
      {engine.kind === 'stub' && <span>{t('app.stubShort')}</span>}
      <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
        {t('app.source')}
      </a>
    </p>
  );
}

/** The app name, linking home. */
export function Brand({ title }: { title: string }) {
  return (
    <a className="brand" href={toHash({ name: 'lobby' })}>
      <span className="brand__name">{t('app.name')}</span>
      <span className="brand__tool">{title}</span>
    </a>
  );
}
