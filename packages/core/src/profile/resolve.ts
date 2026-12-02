/**
 * `extends` resolution for profiles.
 *
 * Merge rules (also documented in docs/profile-format.md):
 *   - `signals` merge by `name`, `instructions` merge by `mnemonic` (case-insensitive).
 *     An entry with `"remove": true` deletes the inherited entry; an existing entry
 *     is shallow-merged with the child's fields (a field set to null is deleted);
 *     a new entry is appended.
 *   - Other objects merge key by key, recursively. A key set to `null` is deleted.
 *   - Arrays and plain values replace the inherited value.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepMerge(base: JsonObject, child: JsonObject): JsonObject {
  const out: JsonObject = { ...base };
  for (const [key, value] of Object.entries(child)) {
    if (value === null) {
      delete out[key];
    } else if (isObject(value) && isObject(out[key])) {
      out[key] = deepMerge(out[key] as JsonObject, value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function mergeKeyed(base: Json | undefined, child: Json, keyOf: (entry: JsonObject) => string): Json[] {
  const result: JsonObject[] = Array.isArray(base) ? base.filter(isObject).map((e) => ({ ...e })) : [];
  if (!Array.isArray(child)) return result;
  for (const entry of child) {
    if (!isObject(entry)) continue;
    const key = keyOf(entry);
    const index = result.findIndex((existing) => keyOf(existing) === key);
    if (entry.remove === true) {
      if (index >= 0) result.splice(index, 1);
      continue;
    }
    const { remove: _ignored, ...fields } = entry;
    const merged: JsonObject = index >= 0 ? { ...(result[index] as JsonObject), ...fields } : { ...fields };
    // A field set to null deletes the inherited value (e.g. dropping a conditional).
    for (const [k, v] of Object.entries(merged)) if (v === null) delete merged[k];
    if (index >= 0) result[index] = merged;
    else result.push(merged);
  }
  return result;
}

/** Apply `child` on top of `base`. Both are raw profile documents. */
export function mergeProfiles(base: unknown, child: unknown): Record<string, unknown> {
  const baseObj = isObject(base) ? base : {};
  const childObj = isObject(child) ? child : {};
  const out: JsonObject = { ...baseObj };
  delete out.extends;
  delete out.$schema;
  for (const [key, value] of Object.entries(childObj)) {
    if (key === "extends" || key === "$schema") continue;
    if (key === "signals") {
      out.signals = mergeKeyed(baseObj.signals, value, (e) => String(e.name ?? ""));
    } else if (key === "instructions") {
      out.instructions = mergeKeyed(baseObj.instructions, value, (e) => String(e.mnemonic ?? "").toUpperCase());
    } else if (value === null) {
      delete out[key];
    } else if (isObject(value) && isObject(out[key])) {
      out[key] = deepMerge(out[key] as JsonObject, value);
    } else {
      out[key] = value;
    }
  }
  return out;
}
