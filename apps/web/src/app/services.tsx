// =============================================================================
// Name:             services.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Creates the app's services (engine, color, settings, UI)
//                   once at startup and shares them with every component
//                   through React context. Tests create their own set with
//                   the stub engine.
// Requirements:     React 19
// Associated Files: ../main.tsx, App.tsx, ../state/*.ts (local-server.ts for
//                   the portable server's session)
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Engine } from '@chromatarium/core-wasm';
import { createContext, useContext, type ReactNode } from 'react';
import { createColorService, type ColorService } from '../state/color';
import type { LocalSession } from '../state/local-server';
import { createSettingsService, type SettingsInit, type SettingsService } from '../state/settings';
import { createUiService, type Notice, type UiService } from '../state/ui';

/** Everything components need, created once. */
export interface Services {
  readonly engine: Engine;
  readonly color: ColorService;
  readonly settings: SettingsService;
  readonly ui: UiService;
  /** The portable server's session, or null on any other host. */
  readonly local: LocalSession | null;
}

/** Builds the services. Throws only if the engine itself is unusable. */
export function createServices(engine: Engine, init: SettingsInit, options: { initialColor?: string; local?: LocalSession | null } = {}): Services {
  const settings = createSettingsService(engine, init);
  const effective = settings.store.get().effective;
  const color = createColorService(engine, {
    ...(options.initialColor ? { initial: options.initialColor } : {}),
    lowercase: effective.output.hexCase === 'lower',
  });
  const notices: Notice[] = [];
  if (init.fileStatus.kind === 'error') {
    notices.push({ id: 'config-file', tone: 'warning', text: init.fileStatus.message });
  }
  return { engine, color, settings, ui: createUiService(notices), local: options.local ?? null };
}

const ServicesContext = createContext<Services | null>(null);

/** Makes the services available to everything inside. */
export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

/** The services; throws if used outside the provider (a programming error). */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error('useServices must be used inside <ServicesProvider>');
  }
  return services;
}
