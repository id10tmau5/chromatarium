// =============================================================================
// Name:             Lobby.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The landing page and tool selector. Ready tools are
//                   links; tools still on the way are listed with the
//                   version they arrive in, and are not interactive.
// Requirements:     React 19
// Associated Files: catalog.ts, lobby.css, ../../app/routes.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useServices } from '../../app/services';
import { toHash } from '../../app/routes';
import { useStore } from '../../app/store';
import { CATALOG, type ToolEntry } from './catalog';

/** The badge text for a tool's status. */
function statusLabel(tool: ToolEntry): string {
  if (tool.status === 'ready') {
    return t('lobby.status.ready');
  }
  return tool.status === 'next' ? t('lobby.status.next') : t('lobby.status.planned', { version: tool.version ?? '' });
}

/** One tool card. */
function ToolCard({ tool }: { tool: ToolEntry }) {
  const body = (
    <>
      <span className={`badge badge--${tool.status}`}>{statusLabel(tool)}</span>
      <h3 className="tool-card__name">{t(tool.name)}</h3>
      <p className="tool-card__description">{t(tool.description)}</p>
    </>
  );
  return tool.route ? (
    <li>
      <a className="tool-card tool-card--ready" href={toHash({ name: tool.route, ...(tool.mode ? { mode: tool.mode } : {}) })}>
        {body}
      </a>
    </li>
  ) : (
    <li>
      <div className="tool-card tool-card--soon">{body}</div>
    </li>
  );
}

/** The Lobby. */
export function Lobby() {
  const { color } = useServices();
  const info = useStore(color.store, (s) => s.current.info);
  const ready = CATALOG.filter((tool) => tool.status === 'ready');
  const coming = CATALOG.filter((tool) => tool.status !== 'ready');
  return (
    <div className="lobby">
      <header className="lobby__hero">
        <p className="label">{t('app.tagline')}</p>
        <h1 className="lobby__title">{t('app.name')}</h1>
        <p className="lobby__intro">{t('lobby.intro')}</p>
        <a className="button button--primary lobby__continue" href={toHash({ name: 'picker' })}>
          <span className="lobby__chip" style={{ background: info.css }} aria-hidden="true" />
          {t('lobby.continue', { hex: info.report.hex })}
        </a>
      </header>
      <section aria-labelledby="lobby-ready" data-tour="lobby-tools">
        <h2 id="lobby-ready" className="lobby__section">
          {t('lobby.ready')}
        </h2>
        <ul className="tool-grid">
          {ready.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="lobby-coming">
        <h2 id="lobby-coming" className="lobby__section">
          {t('lobby.coming')}
        </h2>
        <ul className="tool-grid">
          {coming.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </ul>
      </section>
    </div>
  );
}
