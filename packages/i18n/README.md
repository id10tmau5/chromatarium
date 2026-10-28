<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      What the i18n package provides and how to add strings.
  Requirements:     None
  Associated Files: package.json, src/index.ts, src/en.ts
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# @chromatarium/i18n

Every user-facing string in the web app, looked up by key.

```ts
import { t } from '@chromatarium/i18n';

t('layout.changed', { name: 'Studio' }); // "Studio layout"
```

- `src/en.ts` is the English catalog. Keys are typed, so a misspelled key is a compile error.
- Placeholders are written `{name}`. A missing value is left visible as `{name}` rather than silently dropped, so tests catch it.
- `tMaybe(key)` returns `undefined` for unknown keys, for labels built at run time (the settings form uses it to prefer a hand-written label over a generated one).

To add a language later: add a catalog with the same keys and a way to choose it (`ui.language`). No component needs to change.
