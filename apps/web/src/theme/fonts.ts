// =============================================================================
// Name:             fonts.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Loads each layout's bundled fonts on demand, so a visitor
//                   only downloads the fonts of the layout they use. All
//                   fonts are FOSS (SIL Open Font License) and served from
//                   the app itself; nothing is fetched from Google (D-016).
// Requirements:     Vite (CSS imports)
// Associated Files: useTheme.ts, tokens.css
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import type { Layout } from '@chromatarium/core-wasm';

/** Each layout's font stylesheets (only the weights the layout uses). */
const LOADERS: Readonly<Record<Layout, () => Promise<unknown>[]>> = {
  observatory: () => [
    import('@fontsource-variable/bricolage-grotesque'),
    import('@fontsource/ibm-plex-sans/400.css'),
    import('@fontsource/ibm-plex-sans/600.css'),
    import('@fontsource/ibm-plex-mono/400.css'),
  ],
  studio: () => [
    import('@fontsource/barlow-condensed/500.css'),
    import('@fontsource/barlow-condensed/700.css'),
    import('@fontsource-variable/jetbrains-mono'),
  ],
  glass: () => [import('@fontsource-variable/sora'), import('@fontsource/ibm-plex-mono/400.css')],
};

/** Layouts whose fonts have been requested (each loads once). */
const requested = new Set<Layout>();

/**
 * Starts loading a layout's fonts. Never throws: if a font fails, the CSS
 * fallback stack (system fonts) is used instead.
 */
export function loadLayoutFonts(layout: Layout): void {
  if (requested.has(layout)) {
    return;
  }
  requested.add(layout);
  for (const pending of LOADERS[layout]()) {
    pending.catch(() => undefined);
  }
}
