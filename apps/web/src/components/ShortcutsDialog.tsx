// =============================================================================
// Name:             ShortcutsDialog.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The keyboard shortcut cheat sheet (press ?). Generated
//                   from the same registry the key handler uses.
// Requirements:     React 19
// Associated Files: Dialog.tsx, ../shortcuts/shortcuts.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { SHORTCUTS, STAGE_SHORTCUTS } from '../shortcuts/shortcuts';
import { Dialog } from './Dialog';

/** Shows "Cmd" instead of "Ctrl" on Apple devices. */
function displayKey(key: string): string {
  const apple = /Mac|iPhone|iPad/.test(navigator.userAgent);
  return apple && key === 'Ctrl' ? 'Cmd' : apple && key === 'Alt' ? 'Option' : key;
}

/** The cheat sheet. */
export function ShortcutsDialog() {
  const { ui } = useServices();
  const open = useStore(ui.store, (s) => s.shortcutsOpen);
  return (
    <Dialog open={open} title={t('shortcuts.title')} onClose={() => ui.setShortcutsOpen(false)}>
      <table className="shortcuts">
        <thead>
          <tr>
            <th scope="col">{t('shortcuts.keys')}</th>
            <th scope="col">{t('shortcuts.action')}</th>
          </tr>
        </thead>
        <tbody>
          {SHORTCUTS.map((shortcut) => (
            <tr key={shortcut.id}>
              <td>
                {shortcut.keys.map((key, i) => (
                  <span key={key}>
                    {i > 0 && ' + '}
                    <kbd>{displayKey(key)}</kbd>
                  </span>
                ))}
              </td>
              <td>{t(shortcut.description)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="label">{t('shortcuts.note')}</p>
      <table className="shortcuts">
        <caption>{t('shortcuts.stageTitle')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('shortcuts.keys')}</th>
            <th scope="col">{t('shortcuts.action')}</th>
          </tr>
        </thead>
        <tbody>
          {STAGE_SHORTCUTS.map((row) => (
            <tr key={row.description}>
              <td>
                {row.keys.map((key, i) => (
                  <span key={key}>
                    {i > 0 && ' '}
                    <kbd>{key}</kbd>
                  </span>
                ))}
              </td>
              <td>{t(row.description)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
