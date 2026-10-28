// =============================================================================
// Name:             StageView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The React side of a 3D view: a focusable canvas that
//                   hosts a Stage, with a loading state and a plain-language
//                   fallback (pointing to the 2D Picker) when the browser
//                   can't draw 3D. Hands the running Stage to its parent and
//                   keeps the background in step with the theme. React never
//                   runs per frame (D-005: React stays out of the frame loop).
// Requirements:     React 19, three 0.186
// Associated Files: stage.ts, color-space.ts, light-lab.ts, stage.css,
//                   ../tools/dive/DiveView.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { toHash } from '../app/routes';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import type { Rig } from './rig';
import { Stage, type Backend, type StageContent } from './stage';

/** What happened when starting the renderer. */
type Status = { readonly kind: 'loading' } | { readonly kind: 'ready'; readonly backend: Backend } | { readonly kind: 'failed'; readonly reason: string };

/** Props for a 3D view. */
export interface StageViewProps<C extends StageContent> {
  /** Accessible name, for example "3D color space". */
  readonly label: string;
  /** Builds the scene once the renderer is ready. */
  readonly makeContent: () => C;
  /** Receives the stage and its scene (and null when it goes away). */
  readonly onReady: (stage: Stage | null, content: C | null) => void;
  /** Keep the pivot fixed (Light Lab). */
  readonly fixedPivot?: boolean;
  /** Starting camera. */
  readonly rig?: Rig;
}

/** True when flights should jump straight to the end (reduced motion or the setting). */
export function wantsInstant(skipAnimations: boolean): boolean {
  return skipAnimations || document.documentElement.dataset['reduceMotion'] === 'true';
}

/** The theme's stage color, read from the CSS variables. */
function stageColor(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--stage').trim() || '#08070d';
}

/** A 3D view. */
export function StageView<C extends StageContent>({ label, makeContent, onReady, fixedPivot = false, rig }: StageViewProps<C>) {
  const { settings } = useServices();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const helpId = useId();
  const theme = useStore(settings.store, (s) => `${s.effective.ui.theme}/${s.effective.ui.layout}`);
  // Keep the latest callbacks without restarting the renderer.
  const latest = useRef({ makeContent, onReady });
  useEffect(() => {
    latest.current = { makeContent, onReady };
  });

  // Start the renderer once; tear it down on unmount.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    let cancelled = false;
    let content: C | null = null;
    const lowPower = document.documentElement.dataset['lowPower'] === 'true';
    const forceWebGL = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('renderer') === 'webgl';
    Stage.create(
      canvas,
      () => {
        content = latest.current.makeContent();
        return content;
      },
      {
        lowPower,
        instant: () => wantsInstant(settings.store.get().effective.motion.skipAnimations),
        fixedPivot,
        forceWebGL,
        ...(surfaceRef.current ? { inputElement: surfaceRef.current } : {}),
        ...(rig ? { rig } : {}),
      },
    ).then(
      (stage) => {
        if (cancelled) {
          stage.dispose();
          return;
        }
        stageRef.current = stage;
        stage.setBackground(stageColor());
        setStatus({ kind: 'ready', backend: stage.backend });
        latest.current.onReady(stage, content);
      },
      (error: unknown) => {
        if (!cancelled) {
          setStatus({ kind: 'failed', reason: error instanceof Error ? error.message : String(error) });
        }
      },
    );
    return () => {
      cancelled = true;
      latest.current.onReady(null, null);
      stageRef.current?.dispose();
      stageRef.current = null;
    };
    // The renderer is created once per mount; options are fixed for its life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow theme and layout changes (the stage color comes from CSS).
  useEffect(() => {
    // Wait a frame so the new data attributes have applied.
    const id = requestAnimationFrame(() => stageRef.current?.setBackground(stageColor()));
    return () => cancelAnimationFrame(id);
  }, [theme]);

  return (
    <div className="stage-view" data-renderer={status.kind === 'ready' ? status.backend : status.kind}>
      {/* The focusable surface takes pointer and key input; the canvas only draws. */}
      <div
        ref={surfaceRef}
        className="stage-view__surface"
        role="application"
        tabIndex={status.kind === 'failed' ? -1 : 0}
        aria-label={label}
        aria-describedby={helpId}
        hidden={status.kind === 'failed'}
      >
        <canvas ref={canvasRef} className="stage-view__canvas" aria-hidden="true" />
      </div>
      <p id={helpId} className="stage-view__help">
        {t('stage.help')}
      </p>
      {status.kind === 'loading' && (
        <p className="stage-view__status" role="status">
          {t('stage.loading')}
        </p>
      )}
      {status.kind === 'failed' && (
        <div className="stage-view__fallback" role="alert">
          <p>{t('stage.unavailable')}</p>
          <p className="stage-view__reason">{t('stage.reason', { reason: status.reason })}</p>
          <a className="button button--primary" href={toHash({ name: 'picker' })}>
            {t('stage.usePicker')}
          </a>
        </div>
      )}
    </div>
  );
}
