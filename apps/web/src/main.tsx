// =============================================================================
// Name:             main.tsx
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Startup. Loads the engine, the optional config file,
//                   the portable server's session (when served by it) and
//                   (only if Remember settings was turned on) saved
//                   settings, then renders the app and turns on offline
//                   support. Any failure shows a
//                   readable error screen instead of a blank page. Calls
//                   functions only.
// Requirements:     A supported browser
// Associated Files: app/App.tsx, app/services.tsx, state/config-file.ts,
//                   state/local-server.ts, pwa/register.ts, engine/load-wasm.ts,
//                   engine/load-stub.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { loadEngine } from 'virtual:engine-loader';
import { App } from './app/App';
import { StartupError } from './app/ErrorBoundary';
import { parseHash } from './app/routes';
import { createServices } from './app/services';
import { loadConfigFile } from './state/config-file';
import { registerWhenLoaded } from './pwa/register';
import { fetchLocalSession } from './state/local-server';
import { loadSavedOverrides } from './state/settings';
import './theme/tokens.css';
import './theme/base.css';
import './shells/shells.css';
import './components/components.css';
import './tools/lobby/lobby.css';
import './tools/picker/picker.css';
import './tools/settings/settings.css';
import './tools/space/space.css';
import './three/stage.css';
import './tutorial/tour.css';

/** The element React renders into. */
function rootElement(): HTMLElement {
  const element = document.getElementById('root');
  if (!element) {
    throw new Error('index.html is missing <div id="root">');
  }
  return element;
}

/** Loads everything the app needs, then renders it. */
async function start(root: Root): Promise<void> {
  // The portable server's session (null elsewhere) is fetched alongside.
  const [engine, local] = await Promise.all([loadEngine(), fetchLocalSession()]);
  const file = await loadConfigFile(engine);
  // A shared link (#/picker?c=3A7F8C) becomes the start color.
  const linked = parseHash(window.location.hash).color;
  const services = createServices(
    engine,
    { file: file.layer, fileStatus: file.status, saved: loadSavedOverrides() },
    { ...(linked ? { initialColor: linked } : {}), local },
  );
  root.render(
    <StrictMode>
      <App services={services} />
    </StrictMode>,
  );
}

/** Entry point. */
function main(): void {
  const root = createRoot(rootElement());
  start(root).catch((error: unknown) => {
    root.render(<StartupError error={error} />);
  });
  registerWhenLoaded();
}

main();
