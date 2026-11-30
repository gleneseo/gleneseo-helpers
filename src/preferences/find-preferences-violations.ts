import { Array, Effect } from "effect";
import findDuplicateViolations from "./find-duplicate-violations.js";
import findMatchOrderingViolations from "./find-match-ordering-violations.js";
import findSchemaViolations from "./find-schema-violations.js";
import PreferencesViolation from "./preferences-violation.js";

/**
 * Checks the parsed contents of a Preferences file against every rule and
 * gathers all the violations into one list. Each rule runs on the raw input
 * independently of the others, so one rule's violations never hide
 * another's. A new rule is one more effect in the list below.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns An effect that resolves with every violation found, grouped by
 * rule in the order the rules are listed; empty when the file is valid
 */
const findPreferencesViolations = (
  input: unknown,
): Effect.Effect<readonly PreferencesViolation[]> =>
  Effect.all([
    Effect.sync(() => findSchemaViolations(input)),
    Effect.sync(() => findMatchOrderingViolations(input)),
    Effect.sync(() => findDuplicateViolations(input)),
  ]).pipe(Effect.map(Array.flatten));

export default findPreferencesViolations;
