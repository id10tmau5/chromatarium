// =============================================================================
// Name:             ErrorBoundary.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Catches a crash in any screen and shows a calm message
//                   with a Reload button, instead of a blank page. Also the
//                   startup error screen used when the engine can't load.
// Requirements:     React 19
// Associated Files: App.tsx, ../main.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/** A full-page message with a Reload button. */
export function FailureScreen({ title, detail }: { title: string; detail: string }) {
  return (
    <main className="failure" role="alert">
      <h1>{title}</h1>
      <p>{detail}</p>
      <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
        {t('app.reload')}
      </button>
    </main>
  );
}

/** Shown when the engine or settings can't load at startup. */
export function StartupError({ error }: { error: unknown }) {
  const reason = error instanceof Error ? error.message : String(error);
  // Opening index.html straight from disk blocks WebAssembly; say so plainly.
  const fromDisk = window.location.protocol === 'file:';
  return <FailureScreen title={t('app.startupFailed')} detail={fromDisk ? t('app.startupFileHint') : reason} />;
}

interface State {
  readonly failed: boolean;
}

/** The boundary. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Logged locally only; nothing is ever sent anywhere (D-010).
    console.error('Chromatarium screen error:', error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.failed ? <FailureScreen title={t('app.crashed')} detail={t('app.crashedDetail')} /> : this.props.children;
  }
}
