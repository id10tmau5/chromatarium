// =============================================================================
// Name:             Tour.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The tutorial overlay: a card beside the highlighted
//                   element with Back / Next / Skip. Not modal, so the page
//                   stays usable; focus moves to the card when a step opens
//                   and Esc skips. When every step is seen, the current
//                   version is recorded so only new steps show after updates.
// Requirements:     React 19
// Associated Files: steps.ts, logic.ts, tour.css, ../state/ui.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { t } from '@chromatarium/i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RouteName } from '../app/routes';
import { useServices } from '../app/services';
import { useStore } from '../app/store';
import { allSeen, pendingSteps } from './logic';
import { STEPS, type TourStep } from './steps';

/** Where to draw the highlight and card. */
interface Placement {
  readonly ring: { top: number; left: number; width: number; height: number } | null;
  readonly card: { top: number; left: number };
}

/** Card size used for placement (matches tour.css). */
const CARD_WIDTH = 320;
const CARD_HEIGHT_GUESS = 190;
const GAP = 12;

/** Positions the card below (or above) the target, kept on screen. */
export function place(target: DOMRect | null, viewport: { width: number; height: number }): Placement {
  if (!target) {
    return { ring: null, card: { top: Math.max(GAP, viewport.height / 2 - CARD_HEIGHT_GUESS / 2), left: Math.max(GAP, viewport.width / 2 - CARD_WIDTH / 2) } };
  }
  const below = target.bottom + GAP + CARD_HEIGHT_GUESS < viewport.height;
  const top = below ? target.bottom + GAP : Math.max(GAP, target.top - GAP - CARD_HEIGHT_GUESS);
  const left = Math.min(Math.max(GAP, target.left), Math.max(GAP, viewport.width - CARD_WIDTH - GAP));
  return { ring: { top: target.top - 4, left: target.left - 4, width: target.width + 8, height: target.height + 8 }, card: { top, left } };
}

/** The `data-tour` values currently on the page, kept up to date as the page changes. */
function readTargets(): ReadonlySet<string> {
  return new Set([...document.querySelectorAll<HTMLElement>('[data-tour]')].map((el) => el.dataset['tour'] ?? ''));
}

/** Tracks which tutorial targets exist (rechecked once per frame at most). */
function usePresentTargets(): ReadonlySet<string> {
  const [targets, setTargets] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    let frame = 0;
    /** Updates only when the set actually changed, to avoid re-renders. */
    const check = () => {
      frame = 0;
      const next = readTargets();
      setTargets((previous) => (previous.size === next.size && [...next].every((t) => previous.has(t)) ? previous : next));
    };
    const observer = new MutationObserver(() => {
      if (!frame) {
        frame = requestAnimationFrame(check);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    check();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return targets;
}

/** The tutorial, for the current screen. */
export function Tour({ route }: { route: RouteName }) {
  const { settings, ui } = useServices();
  const tutorial = useStore(settings.store, (s) => s.effective.tutorial);
  const seenList = useStore(ui.store, (s) => s.tourSeen);
  const replay = useStore(ui.store, (s) => s.tourReplay);
  const dismissed = useStore(ui.store, (s) => s.tourDismissed);
  const seen = useMemo(() => new Set(seenList), [seenList]);
  const present = usePresentTargets();
  const steps = useMemo(
    () =>
      // Only steps whose element is on screen: screens load lazily, and one
      // route can show different modes (Dive's Fly and Light Lab).
      pendingSteps(STEPS, { track: tutorial.track, lastSeen: tutorial.lastSeenVersion, route, seen, replay }).filter((s) => present.has(s.target)),
    [tutorial.track, tutorial.lastSeenVersion, route, seen, replay, present],
  );
  const [index, setIndex] = useState(0);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const active = (tutorial.enabled || replay) && !dismissed && steps.length > 0;
  const step: TourStep | undefined = steps[Math.min(index, steps.length - 1)];

  /** Records the version once every relevant step has been seen. */
  const finishIfDone = (nowSeen: Set<string>) => {
    if (allSeen(STEPS, { track: tutorial.track, lastSeen: tutorial.lastSeenVersion, seen: nowSeen, replay })) {
      settings.set('tutorial.lastSeenVersion', __APP_VERSION__);
    }
  };

  const next = () => {
    if (!step) {
      return;
    }
    if (index < steps.length - 1) {
      setIndex(index + 1);
      return;
    }
    const ids = steps.map((s) => s.id);
    ui.markTourSeen(ids);
    finishIfDone(new Set([...seen, ...ids]));
    setIndex(0);
  };

  const skip = () => {
    settings.set('tutorial.lastSeenVersion', __APP_VERSION__);
    ui.dismissTour();
    setIndex(0);
  };
  // The Escape listener always calls the latest skip().
  const skipRef = useRef(skip);
  useEffect(() => {
    skipRef.current = skip;
  });

  // Keep the card next to its target as the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!active || !step) {
      return;
    }
    const update = () => {
      const target = document.querySelector(`[data-tour="${step.target}"]`);
      setPlacement(place(target?.getBoundingClientRect() ?? null, { width: window.innerWidth, height: window.innerHeight }));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [active, step]);

  // Esc skips, but only while focus is in the card (so it never steals Esc
  // from a dialog or menu).
  useEffect(() => {
    if (!active) {
      return;
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && cardRef.current?.contains(event.target as Node)) {
        event.preventDefault();
        skipRef.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active]);

  // Move focus to the card when a step opens. The card first renders after
  // its position is measured, so this waits for `placed`.
  const placed = placement !== null;
  useEffect(() => {
    if (active && step && placed) {
      cardRef.current?.focus();
    }
  }, [active, step, placed]);

  if (!active || !step || !placement) {
    return null;
  }
  return (
    <>
      {placement.ring && <div className="tour-ring" style={placement.ring} aria-hidden="true" />}
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        style={placement.card}
      >
        <p className="label">{t('tour.step', { current: index + 1, total: steps.length })}</p>
        <h2 id="tour-title" className="tour-card__title">
          {t(step.title)}
        </h2>
        <p id="tour-body">{t(step.body)}</p>
        <div className="tour-card__actions">
          <button type="button" className="button button--quiet" onClick={skip}>
            {t('tour.skip')}
          </button>
          <span className="tour-card__spacer" />
          <button type="button" className="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            {t('tour.back')}
          </button>
          <button type="button" className="button button--primary" onClick={next}>
            {index < steps.length - 1 ? t('tour.next') : t('tour.done')}
          </button>
        </div>
      </div>
    </>
  );
}
