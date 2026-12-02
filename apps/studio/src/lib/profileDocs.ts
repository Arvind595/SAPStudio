/**
 * Building profile documents to save or export from the microcode editor.
 *
 * Saved variants are written as small `extends` documents (see
 * core/profile/variant.ts and docs/adr/0008), so a variant of Ben's build
 * stays a short, readable JSON file.
 */
import { createVariantDocument, type MachineProfile, type VariantMeta } from "@sapstudio/core";
import { registry } from "./registry";

/**
 * Document for saving `edited` under `meta.id`.
 * - A new id: a variant that extends the profile being edited (`baseId`).
 * - The same id as an existing custom profile: rewritten against that profile's own parent.
 */
export function buildSaveDocument(baseId: string, edited: MachineProfile, meta: VariantMeta): Record<string, unknown> {
  const existing = registry.getDocument(meta.id);
  if (existing && !existing.builtin) {
    const parentId = typeof existing.doc.extends === "string" ? existing.doc.extends : undefined;
    const parent = parentId ? registry.resolve(parentId).profile : undefined;
    if (parent) return createVariantDocument(parent, edited, meta);
    // A complete profile without a parent: store it whole.
    return {
      ...JSON.parse(JSON.stringify(edited)),
      id: meta.id,
      name: meta.name,
      version: meta.version ?? "1.0.0",
      description: meta.description,
    };
  }
  const base = registry.resolve(baseId).profile;
  if (!base) throw new Error(`unknown base profile ${baseId}`);
  return createVariantDocument(base, edited, meta);
}

/** Can `id` be used for a saved profile? Returns a problem, or undefined. */
export function checkProfileId(id: string): string | undefined {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return "Use lowercase letters, digits and dashes, starting with a letter or digit.";
  if (registry.getDocument(id)?.builtin) return "That id belongs to a built-in profile.";
  return undefined;
}

/** The registered document for a profile, as pretty JSON (for "Export profile JSON"). */
export function profileJson(id: string): string | undefined {
  const entry = registry.getDocument(id);
  if (!entry) return undefined;
  const { $schema: _ignored, ...doc } = entry.doc;
  return `${JSON.stringify(doc, null, 2)}\n`;
}
