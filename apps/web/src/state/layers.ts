// =============================================================================
// Name:             layers.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Pure helpers for layered settings: deep merge, dotted-key
//                   get/set/unset, flattening, diffs, minimal overrides and
//                   "where did this value come from". No React, no engine,
//                   fully unit-tested.
// Requirements:     TypeScript 6.0+
// Associated Files: settings.ts, layers.test.ts, ../../../../docs/ARCHITECTURE.md
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** Any JSON value. */
export type Json = null | boolean | number | string | readonly Json[] | JsonObject;
/** A JSON object. */
export interface JsonObject {
  readonly [key: string]: Json;
}

/** The layers, lowest priority first (see "Configuration" in ARCHITECTURE.md). */
export const LAYER_NAMES = ['default', 'file', 'saved', 'session'] as const;
export type LayerName = (typeof LAYER_NAMES)[number];
export type Layers = Readonly<Record<LayerName, JsonObject>>;

/** Keys managed automatically; never shown or diffed as user settings. */
export const HIDDEN_KEYS = new Set(['$schema', 'schemaVersion']);

/** Keys that could pollute JavaScript prototypes; rejected everywhere. */
const FORBIDDEN_PARTS = new Set(['__proto__', 'constructor', 'prototype']);

/** True for plain JSON objects (not arrays, not null). */
export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Splits a dotted key, refusing prototype-polluting parts. */
function parts(key: string): string[] {
  const list = key.split('.');
  if (list.some((part) => part === '' || FORBIDDEN_PARTS.has(part))) {
    throw new Error(`'${key}' is not a valid setting key`);
  }
  return list;
}

/** Deep-merges `over` onto `base`. Objects merge; arrays and values replace. */
export function deepMerge(base: JsonObject, over: JsonObject): JsonObject {
  const out: Record<string, Json> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (FORBIDDEN_PARTS.has(key)) {
      continue;
    }
    const current = out[key];
    out[key] = isJsonObject(value) && isJsonObject(current) ? deepMerge(current, value) : value;
  }
  return out;
}

/** Merges the given layers in order. */
export function mergeLayers(...layers: readonly JsonObject[]): JsonObject {
  return layers.reduce<JsonObject>((acc, layer) => deepMerge(acc, layer), {});
}

/** The value at a dotted key, or undefined. */
export function getPath(object: JsonObject, key: string): Json | undefined {
  let node: Json | undefined = object;
  for (const part of parts(key)) {
    if (!isJsonObject(node) || !Object.hasOwn(node, part)) {
      return undefined;
    }
    node = node[part];
  }
  return node;
}

/** A copy of `object` with `value` at a dotted key (parents created as needed). */
export function setPath(object: JsonObject, key: string, value: Json): JsonObject {
  const [head, ...rest] = parts(key);
  if (head === undefined) {
    return object;
  }
  if (rest.length === 0) {
    return { ...object, [head]: value };
  }
  const child = object[head];
  return { ...object, [head]: setPath(isJsonObject(child) ? child : {}, rest.join('.'), value) };
}

/** A copy of `object` without a dotted key; parents left empty are removed. */
export function unsetPath(object: JsonObject, key: string): JsonObject {
  const [head, ...rest] = parts(key);
  if (head === undefined || !Object.hasOwn(object, head)) {
    return object;
  }
  const copy: Record<string, Json> = { ...object };
  if (rest.length === 0) {
    delete copy[head];
    return copy;
  }
  const child = object[head];
  if (!isJsonObject(child)) {
    return object;
  }
  const pruned = unsetPath(child, rest.join('.'));
  if (Object.keys(pruned).length === 0) {
    delete copy[head];
  } else {
    copy[head] = pruned;
  }
  return copy;
}

/** Every leaf (non-object value; arrays count as leaves) by dotted key. */
export function flatten(object: JsonObject, prefix = ''): Map<string, Json> {
  const out = new Map<string, Json>();
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isJsonObject(value)) {
      for (const [child, leaf] of flatten(value, path)) {
        out.set(child, leaf);
      }
    } else {
      out.set(path, value);
    }
  }
  return out;
}

/** Structural JSON equality. */
export function equalJson(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** One changed setting. */
export interface Change {
  readonly key: string;
  readonly before: Json | undefined;
  readonly after: Json | undefined;
}

/** Every user-visible setting that differs between two settings objects. */
export function diffSettings(before: JsonObject, after: JsonObject): Change[] {
  const a = flatten(before);
  const b = flatten(after);
  const keys = [...new Set([...a.keys(), ...b.keys()])].filter((k) => !HIDDEN_KEYS.has(k)).sort();
  return keys.filter((key) => !equalJson(a.get(key), b.get(key))).map((key) => ({ key, before: a.get(key), after: b.get(key) }));
}

/** The smallest object that turns `base` into `target` when merged on top. */
export function overrides(target: JsonObject, base: JsonObject): JsonObject {
  let out: JsonObject = {};
  const baseLeaves = flatten(base);
  for (const [key, value] of flatten(target)) {
    if (!HIDDEN_KEYS.has(key) && !equalJson(value, baseLeaves.get(key))) {
      out = setPath(out, key, value);
    }
  }
  return out;
}

/**
 * Which layer a setting's effective value comes from: the highest layer
 * that sets it to something different from the layers beneath. A config
 * file that repeats a default therefore still reads as "default".
 */
export function sourceOf(key: string, layers: Layers): LayerName {
  for (let i = LAYER_NAMES.length - 1; i > 0; i--) {
    const name = LAYER_NAMES[i] as LayerName;
    const value = getPath(layers[name], key);
    if (value === undefined) {
      continue;
    }
    const beneath = mergeLayers(...LAYER_NAMES.slice(0, i).map((n) => layers[n]));
    if (!equalJson(value, getPath(beneath, key))) {
      return name;
    }
  }
  return 'default';
}
