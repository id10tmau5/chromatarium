// =============================================================================
// Name:             Notices.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Messages above the content: the permanent test-engine
//                   banner (stub builds only), plus dismissible notices such
//                   as "chromatarium.config.json was ignored".
// Requirements:     React 19
// Associated Files: ../state/ui.ts, components.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../app/services';
import { useStore } from '../app/store';

/** The notice stack. */
export function Notices() {
  const { engine, ui } = useServices();
  const notices = useStore(ui.store, (s) => s.notices);
  return (
    <div className="notices">
      {engine.kind === 'stub' && (
        <p className="notice notice--warning" role="status">
          {t('app.stubBanner')}
        </p>
      )}
      {notices.map((notice) => (
        <div key={notice.id} className={`notice notice--${notice.tone}`} role="status">
          <p>{notice.id === 'config-file' ? t('settings.fileError', { reason: notice.text }) : notice.text}</p>
          <button type="button" className="button button--quiet" onClick={() => ui.dismissNotice(notice.id)}>
            {t('app.dismiss')}
          </button>
        </div>
      ))}
    </div>
  );
}
