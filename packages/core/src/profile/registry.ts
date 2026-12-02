/**
 * ProfileRegistry: the one place tools get machine profiles from.
 *
 * It stores raw profile documents by id, resolves `extends` chains on demand,
 * validates the result and caches it. The UI and CLI create one registry with
 * the built-in profiles and may `add()` user profiles (e.g. a JSON file opened
 * from disk) at any time.
 */
import { builtinProfiles, DEFAULT_PROFILE_ID } from "@sapstudio/profiles";
import { type Diagnostic, diag } from "../diagnostics.js";
import { mergeProfiles } from "./resolve.js";
import type { MachineProfile } from "./types.js";
import { validateProfile } from "./validate.js";

export interface ProfileSummary {
  id: string;
  name: string;
  description?: string;
  builtin: boolean;
  valid: boolean;
}

export interface ResolveResult {
  profile?: MachineProfile;
  diagnostics: Diagnostic[];
}

export class ProfileRegistry {
  private readonly raw = new Map<string, { doc: Record<string, unknown>; builtin: boolean }>();
  private readonly cache = new Map<string, ResolveResult>();

  constructor(rawProfiles: Iterable<unknown> = [], builtin = false) {
    for (const doc of rawProfiles) this.add(doc, builtin);
  }

  /** Register (or replace) a raw profile document. Returns its id or a diagnostic. */
  add(doc: unknown, builtin = false): { id?: string; diagnostics: Diagnostic[] } {
    if (typeof doc !== "object" || doc === null || typeof (doc as { id?: unknown }).id !== "string") {
      return { diagnostics: [diag("P400", "profile must be an object with a string 'id'")] };
    }
    const id = (doc as { id: string }).id;
    this.raw.set(id, { doc: doc as Record<string, unknown>, builtin });
    this.cache.clear();
    return { id, diagnostics: [] };
  }

  /** The raw document registered under `id` (before `extends` is applied), or undefined. */
  getDocument(id: string): { doc: Record<string, unknown>; builtin: boolean } | undefined {
    const entry = this.raw.get(id);
    return entry ? { doc: JSON.parse(JSON.stringify(entry.doc)) as Record<string, unknown>, builtin: entry.builtin } : undefined;
  }

  has(id: string): boolean {
    return this.raw.has(id);
  }

  ids(): string[] {
    return [...this.raw.keys()];
  }

  list(): ProfileSummary[] {
    return this.ids().map((id) => {
      const entry = this.raw.get(id);
      const result = this.resolve(id);
      return {
        id,
        name: result.profile?.name ?? String(entry?.doc.name ?? id),
        description: result.profile?.description,
        builtin: entry?.builtin ?? false,
        valid: result.profile !== undefined,
      };
    });
  }

  /** Resolve `extends`, validate and cache. Never throws. */
  resolve(id: string): ResolveResult {
    const cached = this.cache.get(id);
    if (cached) return cached;
    const chain: string[] = [];
    let current: string | undefined = id;
    const docs: Record<string, unknown>[] = [];
    while (current !== undefined) {
      if (chain.includes(current)) {
        const result = { diagnostics: [diag("P402", `profile inheritance loops: ${[...chain, current].join(" -> ")}`)] };
        this.cache.set(id, result);
        return result;
      }
      chain.push(current);
      const entry = this.raw.get(current);
      if (!entry) {
        const code = chain.length === 1 ? "P400" : "P401";
        const result = { diagnostics: [diag(code, `unknown profile '${current}'`)] };
        this.cache.set(id, result);
        return result;
      }
      docs.unshift(entry.doc);
      const parent: unknown = entry.doc.extends;
      current = typeof parent === "string" ? parent : undefined;
    }
    let merged: Record<string, unknown> = {};
    for (const doc of docs) merged = mergeProfiles(merged, doc);
    const result = validateProfile(merged);
    this.cache.set(id, result);
    return result;
  }

  /** Like `resolve` but throws with all diagnostics when the profile is invalid. */
  get(id: string): MachineProfile {
    const result = this.resolve(id);
    if (!result.profile) {
      throw new Error(`Profile '${id}' is invalid:\n${result.diagnostics.map((d) => `  ${d.message}`).join("\n")}`);
    }
    return result.profile;
  }
}

/** A registry pre-loaded with the profiles shipped in @sapstudio/profiles. */
export function createBuiltinRegistry(): ProfileRegistry {
  return new ProfileRegistry(builtinProfiles, true);
}

export { DEFAULT_PROFILE_ID };
