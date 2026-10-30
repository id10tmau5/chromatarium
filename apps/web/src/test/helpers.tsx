// =============================================================================
// Name:             helpers.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Shared test helpers: builds a full set of services on the
//                   stub engine and renders components inside the provider.
// Requirements:     Vitest 5, @testing-library/react
// Associated Files: setup.ts, ../app/services.tsx,
//                   ../../../../packages/core-wasm/src/stub-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createStubEngine } from '@chromatarium/core-wasm/stub';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createServices, ServicesProvider, type Services } from '../app/services';
import type { JsonObject } from '../state/layers';
import type { LocalSession } from '../state/local-server';

/** Options for a test service set. */
export interface TestServiceOptions {
  readonly file?: JsonObject;
  readonly saved?: JsonObject | null;
  readonly initialColor?: string;
  /** Pretend to run under the portable server. */
  readonly local?: LocalSession | null;
}

/** Fresh services on the stub engine. */
export function makeServices(options: TestServiceOptions = {}): Services {
  return createServices(
    createStubEngine(),
    { file: options.file ?? {}, fileStatus: { kind: options.file ? 'loaded' : 'absent' }, saved: options.saved ?? null },
    { ...(options.initialColor ? { initialColor: options.initialColor } : {}), local: options.local ?? null },
  );
}

/** Renders `ui` with services (created fresh unless passed in). */
export function renderWithServices(ui: ReactNode, services: Services = makeServices()): RenderResult & { services: Services } {
  return { ...render(<ServicesProvider services={services}>{ui}</ServicesProvider>), services };
}
