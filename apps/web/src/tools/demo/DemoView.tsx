// =============================================================================
// Name:             DemoView.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Demo mode: a self-running tour through the seeded colors
//                   from the demo settings, with a recorder for the 3D view
//                   or the whole tab. The screen opens in the demo layout
//                   (shown temporarily; the layout setting is untouched;
//                   picking a layout by hand wins), before anything starts,
//                   because switching layouts rebuilds the screen. A
//                   recording running when the tour ends is saved.
// Requirements:     React 19
// Associated Files: script.ts, recorder.ts, ../space/useSpaceStage.ts,
//                   ../../state/ui.ts (layout override)
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useEffect, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';
import { downloadBlob } from '../../components/download';
import { StageView } from '../../three/StageView';
import { BackendNote } from '../space/BackendNote';
import { positionOf, useSpaceStage } from '../space/useSpaceStage';
import { canvasStream, formatLabel, recordingName, startRecording, supportedMime, tabStream, type Recording } from './recorder';
import { buildDemoScript, DemoRunner } from './script';

/** The tour's state. */
type Tour = { readonly kind: 'idle' } | { readonly kind: 'running'; readonly index: number; readonly total: number; readonly hex: string } | { readonly kind: 'done' };

/** Demo mode. */
export function DemoView() {
  const { engine, color, settings, ui } = useServices();
  const demo = useStore(settings.store, (s) => s.effective.demo);
  const declined = useStore(ui.store, (s) => s.overrideDeclined);
  const space = useSpaceStage();
  const [tour, setTour] = useState<Tour>({ kind: 'idle' });
  const [recording, setRecording] = useState<Recording | null>(null);
  const [message, setMessage] = useState('');
  const runner = useRef<DemoRunner | null>(null);
  const recordingRef = useRef<Recording | null>(null);
  const mime = supportedMime();

  /** Stops the recorder (if running) and saves the video. */
  const saveRecording = async () => {
    const active = recordingRef.current;
    if (!active) {
      return;
    }
    recordingRef.current = null;
    setRecording(null);
    try {
      const blob = await active.stop();
      const file = recordingName(demo.seed, active.mime);
      setMessage(downloadBlob(file, blob) ? t('demo.saved', { file }) : t('demo.failed', { reason: 'download blocked' }));
    } catch (error) {
      setMessage(t('demo.failed', { reason: error instanceof Error ? error.message : String(error) }));
    }
  };

  /** Ends the tour. */
  const stopTour = (finished: boolean) => {
    runner.current?.stop();
    runner.current = null;
    setTour(finished ? { kind: 'done' } : { kind: 'idle' });
    if (finished) {
      ui.announce(t('demo.done'));
      void saveRecording();
    }
  };

  /** Starts the tour from the first color. */
  const startTour = () => {
    const stage = space.stage;
    const script = buildDemoScript(engine, demo.seed, demo.colorCount);
    if (!stage || !script.ok) {
      setMessage(script.ok ? '' : script.error);
      return;
    }
    const next = new DemoRunner(script.value, {
      fly: (hex, arrived) => {
        const info = engine.analyze(hex);
        if (!info.ok) {
          arrived();
          return;
        }
        stage.flyTo(positionOf(info.value), () => {
          color.setText(hex, 'demo');
          arrived();
        });
      },
      schedule: (fn, ms) => {
        const id = window.setTimeout(fn, ms);
        return () => window.clearTimeout(id);
      },
      onStep: (index, hex) => setTour({ kind: 'running', index, total: script.value.length, hex }),
      onDone: () => stopTour(true),
    });
    runner.current = next;
    setMessage('');
    next.start();
  };

  /** Starts recording the 3D view or the whole tab. */
  const record = async (what: 'canvas' | 'tab') => {
    if (!mime || recordingRef.current) {
      return;
    }
    try {
      const stream = what === 'canvas' ? (space.stage ? canvasStream(space.stage.canvas) : null) : await tabStream();
      if (!stream) {
        setMessage(t('demo.unsupported'));
        return;
      }
      const active = startRecording(stream, mime);
      recordingRef.current = active;
      setRecording(active);
      setMessage('');
    } catch {
      setMessage(what === 'tab' ? t('demo.tabDenied') : t('demo.unsupported'));
    }
  };

  // Show the demo layout from the start (App clears it when the screen closes).
  useEffect(() => {
    if (!declined) {
      ui.setLayoutOverride(demo.layout);
    }
  }, [ui, demo.layout, declined]);

  // Leaving the screen stops the tour and any recording.
  useEffect(
    () => () => {
      runner.current?.stop();
      void recordingRef.current?.stop();
      recordingRef.current = null;
    },
    [],
  );

  const running = tour.kind === 'running';
  return (
    <div className="space-tool">
      <header className="space-tool__header">
        <h1 className="space-tool__title">{t('demo.title')}</h1>
      </header>
      <p className="space-tool__intro">{t('demo.intro', { count: demo.colorCount, seed: demo.seed, layout: t(`layout.${demo.layout}`) })}</p>
      <p className="space-tool__intro">{t('demo.settings')}</p>
      <div className="space-tool__controls" data-tour="demo-controls">
        <div className="button-row">
          <button type="button" className="button button--primary" disabled={!space.stage} onClick={() => (running ? stopTour(false) : startTour())}>
            {running ? t('demo.stop') : t('demo.start')}
          </button>
        </div>
        <p className="space-tool__status" role="status">
          {tour.kind === 'running' ? t('demo.running', { current: tour.index + 1, total: tour.total, hex: tour.hex }) : tour.kind === 'done' ? t('demo.done') : ''}
        </p>
        <section className="recorder" aria-labelledby="demo-record">
          <h2 id="demo-record" className="label">
            {t('demo.record.title')}
          </h2>
          {mime ? (
            <>
              <div className="button-row">
                {recording ? (
                  <button type="button" className="button" onClick={() => void saveRecording()}>
                    {t('demo.record.stop')}
                  </button>
                ) : (
                  <>
                    <button type="button" className="button" disabled={!space.stage} onClick={() => void record('canvas')}>
                      {t('demo.record.canvas')}
                    </button>
                    <button type="button" className="button" onClick={() => void record('tab')}>
                      {t('demo.record.tab')}
                    </button>
                  </>
                )}
              </div>
              <p className="field__help">{recording ? t('demo.recording', { format: formatLabel(recording.mime) }) : t('demo.record.hint')}</p>
            </>
          ) : (
            <p className="field__help">{t('demo.unsupported')}</p>
          )}
          {message && (
            <p className="space-tool__status" role="status">
              {message}
            </p>
          )}
        </section>
      </div>
      <div className="space-tool__stage">
        <StageView label={t('demo.label')} makeContent={space.makeContent} onReady={space.onReady} />
      </div>
      <BackendNote stage={space.stage} />
    </div>
  );
}
