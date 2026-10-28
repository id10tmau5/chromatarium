// =============================================================================
// Name:             App.test.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Component tests of the whole app on the stub engine:
//                   navigation, layout switching (buttons, arrows, Alt+L),
//                   typing a color, undo, shared links, the JSON settings
//                   review flow, the tutorial and the shortcuts dialog.
// Requirements:     Vitest 5, @testing-library/react, @testing-library/user-event
// Associated Files: App.tsx, ../test/helpers.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { glassOpacity } from '../shells/Glass';
import { makeServices, renderWithServices } from '../test/helpers';
import { App } from './App';

/** Renders the app with the tutorial off unless asked. */
function renderApp(options: { tutorial?: boolean; hash?: string } = {}) {
  window.location.hash = options.hash ?? '';
  const services = makeServices({ file: { tutorial: { enabled: options.tutorial ?? false } } });
  const result = renderWithServices(<App services={services} />, services);
  return { ...result, user: userEvent.setup() };
}

/** Moves to another screen as a link click would. */
function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('App', () => {
  it('opens on the lobby with the tools catalog', () => {
    renderApp();
    expect(screen.getByRole('link', { name: 'Lobby' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByText('Dive').length).toBeGreaterThan(0);
  });

  it('switches layouts with the switcher and Alt+L', async () => {
    const { user, services } = renderApp();
    // Each layout is its own shell, so the switcher is found afresh after a change.
    const radio = (name: RegExp) => within(screen.getByRole('radiogroup', { name: 'Layout' })).getByRole('radio', { name });
    await user.click(radio(/Studio/));
    expect(services.settings.store.get().effective.ui.layout).toBe('studio');
    expect(radio(/Studio/)).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(radio(/Studio/), { key: 'ArrowRight' });
    expect(services.settings.store.get().effective.ui.layout).toBe('glass');
    fireEvent.keyDown(window, { altKey: true, code: 'KeyL', key: 'l' });
    expect(services.settings.store.get().effective.ui.layout).toBe('observatory');
  });

  it('applies a typed color and undoes it', async () => {
    const { user, services } = renderApp({ hash: '#/picker' });
    const input = screen.getByLabelText('Type a color');
    await user.clear(input);
    await user.type(input, '#FF0000{Enter}');
    expect(services.color.store.get().current.info.report.hex).toBe('#FF0000');
    fireEvent.keyDown(window, { ctrlKey: true, code: 'KeyZ', key: 'z' });
    expect(services.color.store.get().current.info.report.hex).not.toBe('#FF0000');
  });

  it('shows an error for an unreadable color', async () => {
    const { user } = renderApp({ hash: '#/picker' });
    const input = screen.getByLabelText('Type a color');
    await user.clear(input);
    await user.type(input, 'definitely not a color{Enter}');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('opens a color from a link after startup', () => {
    const { services } = renderApp({ hash: '#/picker' });
    go('#/picker?c=00FF00');
    expect(services.color.store.get().current.info.report.hex).toBe('#00FF00');
  });

  it('reviews JSON settings changes before applying', async () => {
    const { user, services } = renderApp({ hash: '#/settings' });
    await user.click(screen.getByRole('tab', { name: 'JSON' }));
    const editor = screen.getByLabelText('Settings as JSON');
    const value = JSON.parse((editor as HTMLTextAreaElement).value) as { ui: Record<string, unknown> };
    value.ui['theme'] = 'dark';
    fireEvent.change(editor, { target: { value: JSON.stringify(value) } });
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    expect(screen.getByText('ui.theme')).toBeInTheDocument();
    expect(services.settings.store.get().effective.ui.theme).not.toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(services.settings.store.get().effective.ui.theme).toBe('dark');
  });

  it('rejects invalid JSON with a reason', async () => {
    const { user } = renderApp({ hash: '#/settings' });
    await user.click(screen.getByRole('tab', { name: 'JSON' }));
    fireEvent.change(screen.getByLabelText('Settings as JSON'), { target: { value: '{"ui":' } });
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    expect(screen.getByText(/isn’t valid JSON/)).toBeInTheDocument();
  });

  it('runs and skips the tutorial', async () => {
    const { user, services } = renderApp({ tutorial: true });
    expect(await screen.findByRole('dialog', { name: 'Welcome to Chromatarium' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'Three layouts' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip tutorial' }));
    expect(screen.queryByRole('dialog', { name: 'Three layouts' })).not.toBeInTheDocument();
    expect(services.settings.store.get().effective.tutorial.lastSeenVersion).toBe(__APP_VERSION__);
  });

  it('opens the shortcuts cheat sheet with ?', async () => {
    renderApp();
    fireEvent.keyDown(window, { key: '?' });
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument());
    expect(screen.getByText('Switch to the next layout')).toBeInTheDocument();
  });

  it('ends a temporary layout when leaving demo mode', () => {
    const { services } = renderApp({ hash: '#/picker' });
    act(() => services.ui.setLayoutOverride('glass'));
    go('#/settings');
    expect(services.ui.store.get().layoutOverride).toBeNull();
    expect(document.documentElement.dataset['layout']).toBe('observatory');
  });

  it('marks the stub engine on the page', () => {
    renderApp();
    expect(document.documentElement.dataset['engine']).toBe('stub');
  });
});

describe('glassOpacity', () => {
  it('goes more solid as contrast drops', () => {
    expect(glassOpacity(10)).toBe('62%');
    expect(glassOpacity(5)).toBe('74%');
    expect(glassOpacity(2)).toBe('88%');
  });
});
