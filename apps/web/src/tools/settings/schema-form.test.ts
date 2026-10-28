// =============================================================================
// Name:             schema-form.test.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Builds the settings form from the real generated
//                   schema and checks every setting gets a usable field.
// Requirements:     Vitest 5
// Associated Files: schema-form.ts, ../../../../../config/chromatarium.schema.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createStubEngine } from '@chromatarium/core-wasm/stub';
import { describe, expect, it } from 'vitest';
import schema from '../../../../../config/chromatarium.schema.json';
import { HIDDEN_KEYS } from '../../state/layers';
import { buildForm, humanize } from './schema-form';

describe('buildForm', () => {
  const groups = buildForm(schema);
  const fields = groups.flatMap((g) => g.fields);

  it('covers every settable key the engine knows, exactly once', () => {
    // The stub's key list is checked against the real engine's in core-wasm.
    const keys = fields.map((f) => f.key).sort();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(createStubEngine().settingsKeys().filter((k) => !HIDDEN_KEYS.has(k)));
  });

  it('gives every field a label, help text and options where needed', () => {
    for (const field of fields) {
      expect(field.label.length).toBeGreaterThan(0);
      expect(field.description.length).toBeGreaterThan(0);
      // Language has one choice (English) until more translations arrive.
      if ((field.kind === 'enum' || field.kind === 'multiEnum') && field.key !== 'ui.language') {
        expect(field.options.length).toBeGreaterThan(1);
      }
    }
  });

  it('puts groups in the intended order', () => {
    expect(groups.map((g) => g.id)).toEqual(['ui', 'motion', 'output', 'tutorial', 'privacy', 'demo']);
  });

  it('survives junk input', () => {
    expect(buildForm(null)).toEqual([]);
    expect(buildForm({ properties: 7 })).toEqual([]);
  });
});

describe('humanize', () => {
  it('turns camelCase into words', () => {
    expect(humanize('skipAnimations')).toBe('Skip animations');
  });
});
