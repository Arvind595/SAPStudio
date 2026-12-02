/**
 * Turn an edited profile into the smallest `extends` document that recreates it.
 *
 * This is how SAPStudio saves a variant: instead of copying all of Ben's
 * profile, it writes only what changed, following the same merge rules as
 * `mergeProfiles` (resolve.ts):
 *   - signals and instructions are compared by name / mnemonic; changed or new
 *     entries are written in full, removed ones as `{ "remove": true }`
 *   - other objects are compared key by key; a removed key is written as null
 *   - arrays and plain values are written whole when they differ
 * Guarantee (tested): resolving the document against `base` gives back `edited`.
 */
import type { MachineProfile } from "./types.js";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const isObject = (v: unknown): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);

/** Structural equality for plain JSON values. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (!jsonEqual(a[k], b[k])) return false;
    return true;
  }
  return false;
}

function diffObject(base: JsonObject, edited: JsonObject): JsonObject | undefined {
  const out: JsonObject = {};
  for (const key of new Set([...Object.keys(base), ...Object.keys(edited)])) {
    const b = base[key];
    const e = edited[key];
    if (jsonEqual(b, e)) continue;
    if (e === undefined) out[key] = null;
    else if (isObject(b) && isObject(e)) {
      const inner = diffObject(b, e);
      if (inner) out[key] = inner;
    } else out[key] = e;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function diffKeyed(
  base: Json | undefined,
  edited: Json | undefined,
  keyOf: (e: JsonObject) => string,
  keyField: string,
): Json[] | undefined {
  const b = Array.isArray(base) ? base.filter(isObject) : [];
  const e = Array.isArray(edited) ? edited.filter(isObject) : [];
  const out: Json[] = [];
  for (const entry of b) {
    if (!e.some((x) => keyOf(x) === keyOf(entry))) out.push({ [keyField]: entry[keyField] ?? null, remove: true });
  }
  for (const entry of e) {
    const old = b.find((x) => keyOf(x) === keyOf(entry));
    if (!old || !jsonEqual(old, entry)) {
      // Written in full: the merge is shallow per entry, so stale fields
      // (e.g. a deleted `conditional`) must not survive from the parent.
      const full: JsonObject = { ...entry };
      if (old) for (const k of Object.keys(old)) if (!(k in full)) full[k] = null;
      out.push(full);
    }
  }
  return out.length > 0 ? out : undefined;
}

export interface VariantMeta {
  id: string;
  name: string;
  version?: string;
  description?: string;
  author?: string;
}

const IDENTITY_KEYS = new Set(["id", "name", "version", "description", "author", "references", "extends", "$schema"]);

export function createVariantDocument(base: MachineProfile, edited: MachineProfile, meta: VariantMeta): Record<string, unknown> {
  const b = base as unknown as JsonObject;
  const e = edited as unknown as JsonObject;
  const doc: JsonObject = {
    id: meta.id,
    extends: base.id,
    name: meta.name,
    version: meta.version ?? "1.0.0",
  };
  if (meta.description) doc.description = meta.description;
  if (meta.author) doc.author = meta.author;
  for (const key of new Set([...Object.keys(b), ...Object.keys(e)])) {
    if (IDENTITY_KEYS.has(key)) continue;
    if (key === "signals") {
      const d = diffKeyed(b.signals, e.signals, (x) => String(x.name), "name");
      if (d) doc.signals = d;
    } else if (key === "instructions") {
      const d = diffKeyed(b.instructions, e.instructions, (x) => String(x.mnemonic).toUpperCase(), "mnemonic");
      if (d) doc.instructions = d;
    } else if (jsonEqual(b[key], e[key])) {
    } else if (e[key] === undefined) {
      doc[key] = null;
    } else if (isObject(b[key]) && isObject(e[key])) {
      const d = diffObject(b[key] as JsonObject, e[key] as JsonObject);
      if (d) doc[key] = d;
    } else {
      doc[key] = e[key] as Json;
    }
  }
  return doc;
}

/** True when two profiles describe the same machine (identity fields ignored, instruction/signal order ignored). */
export function sameMachine(a: MachineProfile, b: MachineProfile): boolean {
  const norm = (p: MachineProfile) => {
    const copy = JSON.parse(JSON.stringify(p)) as JsonObject;
    for (const k of IDENTITY_KEYS) delete copy[k];
    const byKey = (key: string) => (x: Json, y: Json) =>
      String((x as JsonObject)[key]).localeCompare(String((y as JsonObject)[key]));
    (copy.instructions as Json[]).sort(byKey("mnemonic"));
    (copy.signals as Json[]).sort(byKey("name"));
    return copy;
  };
  return jsonEqual(norm(a), norm(b));
}
