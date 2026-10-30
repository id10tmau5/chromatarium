// =============================================================================
// Name:             stage.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The 3D stage every 3D view uses: creates the renderer
//                   (WebGPU first, WebGL2 automatically when WebGPU isn't
//                   available, D-005), runs the frame loop outside React,
//                   owns the camera rig and the autopilot, and turns pointer,
//                   wheel and keyboard input into camera moves. Draws only
//                   when something changed, so a still view costs nothing.
//                   Scenes plug in through the StageContent interface.
// Requirements:     three 0.186 (three/webgpu), a browser with WebGPU or WebGL2
// Associated Files: rig.ts, space.ts, color-space.ts, light-lab.ts,
//                   StageView.tsx, ../autopilot/flight.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import * as THREE from 'three/webgpu';
import { Autopilot, planFlight } from '../autopilot/flight';
import { DEFAULT_RIG, poseOf, rigForKey, turn, zoom, type Rig } from './rig';
import type { Vec3 } from './space';

/** Which graphics API is drawing. */
export type Backend = 'webgpu' | 'webgl2';

/** A scene that can be shown on the stage. */
export interface StageContent {
  /** Everything to draw. */
  readonly root: THREE.Object3D;
  /** Called before each drawn frame (keeps camera-facing parts aligned). */
  frame?(rig: Rig): void;
  /** Receives the function that asks for a redraw (call it after any change). */
  bind?(invalidate: () => void): void;
  /** Frees GPU memory. */
  dispose(): void;
}

/** How the stage behaves. */
export interface StageOptions {
  /** Fewer pixels and 30 fps (battery saver, D-005 performance budget). */
  readonly lowPower: boolean;
  /** Asked at the start of each flight: true jumps straight there. */
  readonly instant: () => boolean;
  /** Keep the pivot fixed (Light Lab orbits one object). */
  readonly fixedPivot?: boolean;
  /** The starting camera. */
  readonly rig?: Rig;
  /** Force WebGL2 (testing and troubleshooting). */
  readonly forceWebGL?: boolean;
  /** The element that receives pointer and key input (defaults to the canvas). */
  readonly inputElement?: HTMLElement;
}

/** Radians turned per pixel dragged. */
const DRAG_SPEED = 0.006;
/** Zoom factor per wheel "line". */
const WHEEL_ZOOM = 1.0015;
/** Frame interval in low-power mode (30 fps). */
const LOW_POWER_FRAME_MS = 1000 / 30 - 1;

/**
 * Creates the renderer for a canvas. Resolves with the renderer and which
 * API it ended up using; rejects when neither WebGPU nor WebGL2 works.
 */
export async function createRenderer(canvas: HTMLCanvasElement, options: Pick<StageOptions, 'lowPower' | 'forceWebGL'>): Promise<{ renderer: THREE.WebGPURenderer; backend: Backend }> {
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: !options.lowPower,
    forceWebGL: options.forceWebGL ?? false,
  });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lowPower ? 1 : 2));
  const backend: Backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2';
  return { renderer, backend };
}

/** A running 3D view. Create with `Stage.create`, end with `dispose`. */
export class Stage {
  readonly backend: Backend;
  readonly canvas: HTMLCanvasElement;
  #renderer: THREE.WebGPURenderer;
  #scene = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
  #content: StageContent;
  #options: StageOptions;
  #rig: Rig;
  #autopilot = new Autopilot();
  #listeners = new Set<(rig: Rig) => void>();
  #resize: ResizeObserver;
  #lastFrame = 0;
  /** True when the picture is out of date and must be drawn. */
  #dirty = true;
  #drag: { id: number; x: number; y: number } | null = null;
  #cleanup: (() => void)[] = [];

  private constructor(canvas: HTMLCanvasElement, renderer: THREE.WebGPURenderer, backend: Backend, content: StageContent, options: StageOptions) {
    this.canvas = canvas;
    this.#renderer = renderer;
    this.backend = backend;
    this.#content = content;
    this.#options = options;
    this.#rig = options.rig ?? DEFAULT_RIG;
    this.#scene.add(content.root);
    content.bind?.(() => this.invalidate());
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(canvas);
    this.#bindInput();
    this.#fit();
    this.#apply(this.#rig);
    void renderer.setAnimationLoop((time: number) => this.#frame(time));
  }

  /** Creates a stage on a canvas with the given content. */
  static async create(canvas: HTMLCanvasElement, makeContent: () => StageContent, options: StageOptions): Promise<Stage> {
    const { renderer, backend } = await createRenderer(canvas, options);
    return new Stage(canvas, renderer, backend, makeContent(), options);
  }

  /** The current camera rig. */
  get rig(): Rig {
    return this.#rig;
  }

  /** True while the autopilot is flying. */
  get flying(): boolean {
    return this.#autopilot.busy;
  }

  /** Sets the background color (follows the theme). */
  setBackground(css: string): void {
    this.#scene.background = new THREE.Color(css);
    this.invalidate();
  }

  /** Asks for the next frame to be drawn (after any change to the scene). */
  invalidate(): void {
    this.#dirty = true;
  }

  /** Moves the camera immediately. */
  setRig(rig: Rig): void {
    this.#autopilot.cancel();
    this.#apply(rig);
  }

  /** Flies to a world position; `onArrive` runs when the camera gets there. */
  flyTo(target: Vec3, onArrive?: () => void): void {
    const flight = planFlight(this.#rig, target, { instant: this.#options.instant() });
    this.#autopilot.start(flight, performance.now(), onArrive);
    if (flight.duration === 0) {
      // Instant flights still arrive through the frame loop, but don't wait for it.
      const rig = this.#autopilot.update(performance.now());
      if (rig) {
        this.#apply(rig);
      }
    }
  }

  /** Calls `listener` whenever the camera moves; returns an unsubscribe function. */
  subscribe(listener: (rig: Rig) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Stops drawing and frees everything. */
  dispose(): void {
    void this.#renderer.setAnimationLoop(null);
    this.#resize.disconnect();
    for (const undo of this.#cleanup) {
      undo();
    }
    this.#content.dispose();
    void this.#renderer.dispose();
    this.#listeners.clear();
  }

  // ---- Internals -----------------------------------------------------------

  /** Applies a rig to the camera and tells listeners. */
  #apply(rig: Rig): void {
    this.#rig = this.#options.fixedPivot ? { ...rig, pivot: this.#rig.pivot } : rig;
    this.#dirty = true;
    const { position, target } = poseOf(this.#rig);
    this.#camera.position.set(...position);
    this.#camera.lookAt(...target);
    for (const listener of this.#listeners) {
      listener(this.#rig);
    }
  }

  /** Matches the drawing size to the canvas's size on the page. */
  #fit(): void {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#dirty = true;
  }

  /** One frame: advance the autopilot, then draw if anything changed. */
  #frame(time: number): void {
    if (this.#options.lowPower && time - this.#lastFrame < LOW_POWER_FRAME_MS) {
      return;
    }
    this.#lastFrame = time;
    const flown = this.#autopilot.update(performance.now());
    if (flown) {
      this.#apply(flown);
    }
    if (!this.#dirty) {
      return;
    }
    this.#dirty = false;
    this.#content.frame?.(this.#rig);
    void this.#renderer.render(this.#scene, this.#camera);
  }

  /** Pointer drag turns, wheel zooms, keys fly. Any input cancels the autopilot. */
  #bindInput(): void {
    const canvas = this.#options.inputElement ?? this.canvas;
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      canvas.addEventListener(type, handler as EventListener, options);
      this.#cleanup.push(() => canvas.removeEventListener(type, handler as EventListener, options));
    };
    on('pointerdown', (event) => {
      this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    on('pointermove', (event) => {
      if (this.#drag?.id !== event.pointerId) {
        return;
      }
      const dx = event.clientX - this.#drag.x;
      const dy = event.clientY - this.#drag.y;
      this.#drag = { ...this.#drag, x: event.clientX, y: event.clientY };
      this.#autopilot.cancel();
      this.#apply(turn(this.#rig, -dx * DRAG_SPEED, dy * DRAG_SPEED));
    });
    const endDrag = (event: PointerEvent) => {
      if (this.#drag?.id === event.pointerId) {
        this.#drag = null;
      }
    };
    on('pointerup', endDrag);
    on('pointercancel', endDrag);
    on(
      'wheel',
      (event) => {
        event.preventDefault();
        this.#autopilot.cancel();
        this.#apply(zoom(this.#rig, WHEEL_ZOOM ** event.deltaY));
      },
      { passive: false },
    );
    on('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      const next = rigForKey(this.#rig, event.key, event.shiftKey);
      if (next) {
        event.preventDefault();
        this.#autopilot.cancel();
        this.#apply(next);
      }
    });
  }
}
