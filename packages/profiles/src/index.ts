/**
 * @sapstudio/profiles: the built-in machine profiles, as raw JSON.
 *
 * This package holds data only. Types, `extends` resolution and validation
 * live in @sapstudio/core (see `ProfileRegistry`).
 *
 * To add a built-in profile:
 *   1. Create `profiles/<id>.json` (start from an existing file, or use `"extends"`).
 *   2. Import it below and add it to `builtinProfiles`.
 *   3. Run `pnpm test`: the schema test checks every profile listed here.
 */

import benEaterSap1 from "../profiles/ben-eater-sap1.json" with { type: "json" };
import benEaterSap1NoFlags from "../profiles/ben-eater-sap1-noflags.json" with { type: "json" };
import profileSchema from "../schema/profile.schema.json" with { type: "json" };

/** Raw profile documents, in the order they appear in profile pickers. */
export const builtinProfiles: readonly unknown[] = [benEaterSap1, benEaterSap1NoFlags];

/** Id of the profile used when nothing else is selected. */
export const DEFAULT_PROFILE_ID = "ben-eater-sap1";

/** JSON Schema (draft-07) for profile files. */
export { profileSchema };
