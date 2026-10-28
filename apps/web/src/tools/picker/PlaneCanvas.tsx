// =============================================================================
// Name:             PlaneCanvas.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The color plane: every hue (left to right) and chroma
//                   (top = most colorful) at the current lightness, drawn by
//                   the engine in one call. Pick by pointer, or by keyboard
//                   (arrows change hue and chroma; Shift for bigger steps).
//                   Colors screens can't show are transparent over a
//                   checkerboard.
// Requirements:     React 19, canvas 2D
// Associated Files: PickerStage.tsx, picker.css,
//                   ../../../../../crates/chromatarium-wasm/src/plane.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Oklch } from '@chromatarium/core-wasm';
import { t } from '@chromatarium/i18n';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useServices } from '../../app/services';
import { useStore } from '../../app/store';

/** Plane image size in pixels (CSS scales it to fit). */
export const PLANE_WIDTH = 360;
export const PLANE_HEIGHT = 140;
/** Chroma at the top edge: just above the most colorful sRGB color. */
export const PLANE_MAX_CHROMA = 0.37;

/** Keeps a number inside a range. */
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Wraps a hue into 0–360. */
const wrapHue = (h: number) => ((h % 360) + 360) % 360;

/** Hue and chroma for a point on the plane (0–1 fractions across and down). */
export function pointToLch(x: number, y: number, lightness: number): Oklch {
  return { l: lightness, h: wrapHue(clamp(x, 0, 1) * 360), c: (1 - clamp(y, 0, 1)) * PLANE_MAX_CHROMA };
}

/** The plane. */
export function PlaneCanvas() {
  const { engine, color } = useServices();
  const lch = useStore(color.store, (s) => s.current.lch);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const helpId = useId();
  const dragging = useRef(false);

  // Redraw only when lightness changes (hue and chroma just move the marker).
  const lightness = Math.round(lch.l * 1000) / 1000;
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const context = canvasRef.current?.getContext('2d');
      if (!context) {
        return;
      }
      const pixels = engine.plane(lightness, PLANE_WIDTH, PLANE_HEIGHT, PLANE_MAX_CHROMA);
      if (!pixels.ok) {
        setFailed(true);
        return;
      }
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels.value), PLANE_WIDTH, PLANE_HEIGHT), 0, 0);
      setFailed(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [engine, lightness]);

  /** Picks the color under the pointer. */
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    color.setLch(pointToLch((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, lch.l), 'plane');
  };

  /** Arrow keys move the marker. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const big = event.shiftKey;
    const moves: Record<string, Partial<Oklch>> = {
      ArrowLeft: { h: wrapHue(lch.h - (big ? 10 : 1)) },
      ArrowRight: { h: wrapHue(lch.h + (big ? 10 : 1)) },
      ArrowUp: { c: clamp(lch.c + (big ? 0.02 : 0.005), 0, PLANE_MAX_CHROMA) },
      ArrowDown: { c: clamp(lch.c - (big ? 0.02 : 0.005), 0, PLANE_MAX_CHROMA) },
      Home: { h: 0 },
      End: { h: 359.9 },
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      color.setLch({ ...lch, ...move }, 'plane');
    }
  };

  const markerLeft = `${(wrapHue(lch.h) / 360) * 100}%`;
  const markerTop = `${(1 - clamp(lch.c / PLANE_MAX_CHROMA, 0, 1)) * 100}%`;
  return (
    <div className="plane" data-tour="plane">
      <span className="label" id={`${helpId}-label`}>
        {t('picker.plane')}
      </span>
      <div
        className="plane__surface"
        role="slider"
        tabIndex={0}
        aria-labelledby={`${helpId}-label`}
        aria-describedby={helpId}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(lch.h)}
        aria-valuetext={t('picker.planeValue', { hue: Math.round(lch.h), chroma: lch.c.toFixed(3) })}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event);
        }}
        onPointerMove={(event) => {
          if (dragging.current) {
            pick(event);
          }
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
      >
        <canvas ref={canvasRef} width={PLANE_WIDTH} height={PLANE_HEIGHT} aria-hidden="true" />
        <span className="plane__marker" style={{ left: markerLeft, top: markerTop }} aria-hidden="true" />
      </div>
      <p id={helpId} className="label">
        {failed ? t('picker.planeUnavailable') : `${t('picker.planeHelp')} ${t('picker.gamutLegend')}`}
      </p>
    </div>
  );
}
