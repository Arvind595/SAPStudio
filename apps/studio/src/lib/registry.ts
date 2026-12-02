/**
 * The app's single ProfileRegistry: built-in profiles plus any profile files
 * the user has loaded (kept in local storage so they survive a restart).
 */
import { createBuiltinRegistry } from "@sapstudio/core";
import { load, save } from "./storage";

export const registry = createBuiltinRegistry();

const CUSTOM_KEY = "customProfiles";
for (const doc of load<unknown[]>(CUSTOM_KEY, [])) registry.add(doc);

/** Add a user profile document, persist it, and return its id or the problems found. */
export function addCustomProfile(doc: unknown): { id?: string; errors: string[] } {
  const added = registry.add(doc);
  if (!added.id) return { errors: added.diagnostics.map((d) => d.message) };
  const result = registry.resolve(added.id);
  if (!result.profile) return { id: added.id, errors: result.diagnostics.map((d) => d.message) };
  const stored = load<Array<{ id?: string }>>(CUSTOM_KEY, []).filter((p) => p.id !== added.id);
  save(CUSTOM_KEY, [...stored, doc]);
  return { id: added.id, errors: [] };
}
