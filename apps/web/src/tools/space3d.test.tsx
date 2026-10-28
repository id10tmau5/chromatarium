// =============================================================================
// Name:             space3d.test.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Component tests of the 3D tools with the GPU replaced by a
//                   fake stage (jsdom can't draw): Dive's readout and "Use
//                   this color", Light Lab's mixing and errors, Shuffle's
//                   reveal on landing, Homing's validation and arrival, and
//                   demo mode's tour and layout override.
// Requirements:     Vitest 5, @testing-library/react
// Associated Files: dive/DiveView.tsx, dive/LightLab.tsx, shuffle/ShuffleView.tsx,
//                   homing/HomingView.tsx, demo/DemoView.tsx, ../test/helpers.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { makeServices, renderWithServices } from '../test/helpers';
import { DEFAULT_RIG, type Rig } from '../three/rig';
import type { StageContent } from '../three/stage';
import { DemoView } from './demo/DemoView';
import { DiveView } from './dive/DiveView';
import { HomingView } from './homing/HomingView';
import { ShuffleView } from './shuffle/ShuffleView';

/** Every stage the fake created, newest last. */
const stages: FakeStage[] = [];

/** A stand-in for the WebGPU/WebGL stage. Flights land when `land()` is called. */
class FakeStage {
  backend = 'webgl2' as const;
  rig: Rig = DEFAULT_RIG;
  canvas = document.createElement('canvas');
  targets: [number, number, number][] = [];
  #pending: (() => void)[] = [];
  flyTo = (target: [number, number, number], onArrive?: () => void) => {
    this.targets.push(target);
    if (onArrive) {
      this.#pending.push(onArrive);
    }
  };
  subscribe = () => () => undefined;
  /** Lands every flight in progress. */
  land = () => {
    const done = this.#pending.splice(0);
    act(() => done.forEach((f) => f()));
  };
}

// Replace the real canvas component with one that hands over a fake stage.
vi.mock('../three/StageView', () => ({
  wantsInstant: () => true,
  StageView: ({ makeContent, onReady }: { makeContent: () => StageContent; onReady: (s: unknown, c: unknown) => void }) => {
    useEffect(() => {
      const stage = new FakeStage();
      stages.push(stage);
      const content = { ...makeContent(), setMarker: vi.fn(), setReticleColor: vi.fn(), setLights: vi.fn() };
      onReady(stage, content);
      return () => onReady(null, null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="stage" />;
  },
}));
// The real scenes need a GPU-backed three.js; tests only need their handles.
vi.mock('../three/color-space', () => ({ createColorSpace: () => ({ root: {}, dispose: vi.fn(), setMarker: vi.fn(), setReticleColor: vi.fn() }) }));
vi.mock('../three/light-lab', () => ({ createLightLab: () => ({ root: {}, dispose: vi.fn(), setLights: vi.fn() }), LIGHT_POSITIONS: [] }));

/** The newest fake stage. */
const latest = () => stages.at(-1) as FakeStage;

describe('Dive', () => {
  it('reads out the reticle color and uses it', async () => {
    const services = makeServices();
    renderWithServices(<DiveView mode="fly" />, services);
    const use = await screen.findByRole('button', { name: 'Use this color' });
    await userEvent.click(use);
    // The reticle starts at mid-gray in the middle of the space.
    expect(services.color.store.get().current.source).toBe('dive');
    expect(screen.getByText('Drawing with WebGL2')).toBeInTheDocument();
  });

  it('flies to the current color on request', async () => {
    renderWithServices(<DiveView mode="fly" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Fly to the current color' }));
    expect(latest().targets).toHaveLength(1);
  });
});

describe('Light Lab', () => {
  it('mixes the default lights to white and reports bad input per light', async () => {
    const services = makeServices();
    renderWithServices(<DiveView mode="light" />, services);
    expect(await screen.findByText('#FFFFFF')).toBeInTheDocument();
    const color2 = screen.getAllByLabelText('Color', { selector: 'input:not([type=color])' })[1] as HTMLInputElement;
    await userEvent.clear(color2);
    await userEvent.type(color2, 'not a color{Enter}');
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    // With light 2 off, red + blue = magenta.
    expect(screen.getByText('#FF00FF')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use this color' }));
    expect(services.color.store.get().current.info.report.hex).toBe('#FF00FF');
    await userEvent.click(screen.getByRole('button', { name: 'Reset lights' }));
    expect(screen.getByText('#FFFFFF')).toBeInTheDocument();
  });

  it('marks the current mode in the mode links', () => {
    renderWithServices(<DiveView mode="light" />);
    expect(screen.getByRole('link', { name: 'Light Lab' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Fly' })).not.toHaveAttribute('aria-current');
  });
});

describe('Shuffle', () => {
  it('reveals the color only on landing', async () => {
    const services = makeServices();
    const before = services.color.store.get().current.info.report.hex;
    renderWithServices(<ShuffleView />, services);
    await userEvent.click(await screen.findByRole('button', { name: 'Shuffle' }));
    expect(screen.getByText('Flying to a random color…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeDisabled();
    expect(services.color.store.get().current.info.report.hex).toBe(before);
    latest().land();
    expect(services.color.store.get().current.source).toBe('shuffle');
    expect(screen.getByText(/^Landed on/)).toBeInTheDocument();
  });
});

describe('Homing', () => {
  it('rejects empty and unreadable input, then flies and arrives', async () => {
    const services = makeServices();
    renderWithServices(<HomingView />, services);
    const go = await screen.findByRole('button', { name: 'Fly there' });
    await userEvent.click(go);
    expect(screen.getByText(/Type a color first/)).toBeInTheDocument();
    const input = screen.getByLabelText('Color to find');
    await userEvent.type(input, 'definitely not a color');
    await userEvent.click(go);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(latest().targets).toHaveLength(0);
    await userEvent.clear(input);
    await userEvent.type(input, 'teal{Enter}');
    expect(screen.getByText(/^Flying to #008080/)).toBeInTheDocument();
    latest().land();
    expect(services.color.store.get().current.info.report.hex).toBe('#008080');
    expect(screen.getByText(/^Arrived at/)).toBeInTheDocument();
  });
});

describe('Demo mode', () => {
  it('opens in the demo layout and tours the seeded colors', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const services = makeServices();
    const { unmount } = renderWithServices(<DemoView />, services);
    // The layout switches when the screen opens, before anything starts.
    expect(services.ui.store.get().layoutOverride).toBe('glass');
    expect(services.settings.store.get().effective.ui.layout).toBe('observatory');
    fireEvent.click(await screen.findByRole('button', { name: 'Start demo' }));
    expect(screen.getByText(/^Color 1 of 5/)).toBeInTheDocument();
    latest().land();
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByText(/^Color 2 of 5/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop demo' }));
    expect(screen.getByRole('button', { name: 'Start demo' })).toBeInTheDocument();
    unmount();
    vi.useRealTimers();
  });

  it('respects a layout picked by hand', () => {
    const services = makeServices();
    services.ui.declineLayoutOverride();
    renderWithServices(<DemoView />, services);
    expect(services.ui.store.get().layoutOverride).toBeNull();
  });
});
