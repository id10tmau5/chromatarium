// =============================================================================
// Name:             schema-form.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Turns the generated settings JSON Schema into form field
//                   descriptions (groups, kinds, options, ranges, help
//                   text). The settings form is built from this, so adding a
//                   setting in Rust adds it to the form automatically
//                   (D-025). Pure and unit-tested.
// Requirements:     TypeScript 6.0+
// Associated Files: FormView.tsx, schema-form.test.ts,
//                   ../../../../../config/chromatarium.schema.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { tMaybe } from '@chromatarium/i18n';
import { isJsonObject, type Json, type JsonObject } from '../../state/layers';

/** How a field is edited. */
export type FieldKind = 'enum' | 'boolean' | 'integer' | 'string' | 'multiEnum';

/** One choice for enum and multi-enum fields. */
export interface FieldOption {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

/** One setting in the form. */
export interface Field {
  /** Dotted key, for example `ui.layout`. */
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly kind: FieldKind;
  readonly options: readonly FieldOption[];
  readonly min?: number;
  readonly max?: number;
}

/** A section of the form (one top-level settings object). */
export interface Group {
  readonly id: string;
  readonly title: string;
  readonly fields: readonly Field[];
}

/** Section order (the schema itself is alphabetical). */
const GROUP_ORDER = ['ui', 'motion', 'output', 'tutorial', 'privacy', 'demo'];

/** Preferred field order within each section; anything else follows, alphabetically. */
const FIELD_ORDER: Readonly<Record<string, readonly string[]>> = {
  ui: ['layout', 'theme', 'showLayoutSwitcher', 'language'],
  motion: ['reduceMotion', 'skipAnimations', 'lowPower'],
  output: ['formats', 'hexCase', 'defaultExport'],
  tutorial: ['enabled', 'track', 'lastSeenVersion'],
  privacy: ['rememberSettings', 'allowGoogleFonts', 'telemetry'],
  demo: ['layout', 'colorCount', 'seed'],
};

/** "showLayoutSwitcher" → "Show layout switcher". */
export function humanize(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Joins wrapped doc-comment lines into one paragraph. */
function clean(text: Json | undefined): string {
  return typeof text === 'string' ? text.replace(/\s*\n\s*/g, ' ').trim() : '';
}

/** A section title from its description: "Look and layout." → "Look and layout". */
function title(description: string, fallback: string): string {
  const first = description.split(/(?<=\.)\s/)[0] ?? '';
  return first.replace(/\.$/, '') || humanize(fallback);
}

/** Follows a local `$ref` such as `#/$defs/Layout`. */
function resolve(root: JsonObject, node: JsonObject): JsonObject {
  const ref = node['$ref'];
  if (typeof ref !== 'string' || !ref.startsWith('#/$defs/')) {
    return node;
  }
  const defs = root['$defs'];
  const target = isJsonObject(defs) ? defs[ref.slice('#/$defs/'.length)] : undefined;
  return isJsonObject(target) ? target : node;
}

/** The label for an option value: a translation if one exists, else humanized. */
function optionLabel(value: string): string {
  return tMaybe(`option.${value}`) ?? tMaybe(`output.format.${value}`) ?? humanize(value);
}

/** Options from a `oneOf` of `const` strings, or null if this isn't an enum. */
function enumOptions(node: JsonObject): FieldOption[] | null {
  const variants = node['oneOf'];
  if (!Array.isArray(variants)) {
    return null;
  }
  const options: FieldOption[] = [];
  for (const variant of variants as readonly Json[]) {
    if (isJsonObject(variant) && typeof variant['const'] === 'string') {
      options.push({ value: variant['const'], label: optionLabel(variant['const']), description: clean(variant['description']) });
    }
  }
  return options.length > 0 ? options : null;
}

/** Describes one field, or null for shapes the form doesn't support. */
function describeField(root: JsonObject, key: string, name: string, property: JsonObject): Field | null {
  const node = resolve(root, property);
  const description = clean(property['description']) || clean(node['description']);
  const base = { key, label: tMaybe(`settings.label.${key}`) ?? humanize(name), description };
  const options = enumOptions(node);
  if (options) {
    return { ...base, kind: 'enum', options };
  }
  if (node['type'] === 'array' && isJsonObject(node['items'])) {
    const itemOptions = enumOptions(resolve(root, node['items']));
    return itemOptions ? { ...base, kind: 'multiEnum', options: itemOptions } : null;
  }
  if (node['type'] === 'boolean') {
    return { ...base, kind: 'boolean', options: [] };
  }
  if (node['type'] === 'integer') {
    const min = typeof node['minimum'] === 'number' ? node['minimum'] : undefined;
    const max = typeof node['maximum'] === 'number' ? node['maximum'] : undefined;
    return { ...base, kind: 'integer', options: [], ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
  }
  if (node['type'] === 'string') {
    return { ...base, kind: 'string', options: [] };
  }
  return null;
}

/** Orders names by a preferred list, then alphabetically. */
function ordered(names: readonly string[], preferred: readonly string[] = []): string[] {
  const rank = (n: string) => (preferred.includes(n) ? preferred.indexOf(n) : preferred.length);
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Builds the whole form description from the schema. */
export function buildForm(schema: unknown): Group[] {
  if (!isJsonObject(schema) || !isJsonObject(schema['properties'])) {
    return [];
  }
  const root = schema;
  const properties = schema['properties'];
  const groups: Group[] = [];
  for (const groupId of ordered(Object.keys(properties), GROUP_ORDER)) {
    const property = properties[groupId];
    if (!isJsonObject(property)) {
      continue;
    }
    const node = resolve(root, property);
    const inner = node['properties'];
    if (!isJsonObject(inner)) {
      continue;
    }
    const fields = ordered(Object.keys(inner), FIELD_ORDER[groupId])
      .map((name) => {
        const child = inner[name];
        return isJsonObject(child) ? describeField(root, `${groupId}.${name}`, name, child) : null;
      })
      .filter((field): field is Field => field !== null);
    const description = clean(property['description']) || clean(node['description']);
    groups.push({ id: groupId, title: tMaybe(`settings.group.${groupId}`) ?? title(description, groupId), fields });
  }
  return groups;
}
