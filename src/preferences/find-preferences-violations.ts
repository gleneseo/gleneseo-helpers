import { Array, Order } from "effect";
import findOrderingViolations from "./find-ordering-violations.js";
import findRepeatViolations from "./find-repeat-violations.js";
import findSchemaViolations from "./find-schema-violations.js";
import PreferencesViolation from "./preferences-violation.js";

/**
 * Orders violations by location, comparing the keys and indexes one by one
 * as text, so a location comes before the locations inside it
 */
const byLocation: Order.Order<PreferencesViolation> = Order.mapInput(
  Order.Array(Order.String),
  (violation) => violation.path.map(String),
);

/**
 * Checks the parsed contents of a Preferences file against every rule and
 * gathers all the violations into one list. Each rule runs on the raw input
 * independently of the others, so one rule's violations never hide
 * another's, and the rules that relate several values skip a value whose
 * type is wrong, so it is reported once.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns Every violation found, sorted by location, with the schema
 * violations first among those at the same location; empty when the file is
 * valid
 */
const findPreferencesViolations = (
  input: unknown,
): readonly PreferencesViolation[] =>
  Array.sort(
    [
      ...findSchemaViolations(input),
      ...findOrderingViolations(input),
      ...findRepeatViolations(input),
    ],
    byLocation,
  );

export default findPreferencesViolations;
