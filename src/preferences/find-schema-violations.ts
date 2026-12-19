import { Result, Schema } from "effect";
import listSchemaIssues from "../helpers/list-schema-issues.js";
import Preferences from "./preferences.js";
import PreferencesViolation from "./preferences-violation.js";

/**
 * Checks the parsed contents of a Preferences file against the
 * {@link Preferences} schema, collecting every violation rather than stopping
 * at the first
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per broken schema rule, in the order the schema
 * reports them; empty when the input matches the schema
 */
const findSchemaViolations = (
  input: unknown,
): readonly PreferencesViolation[] =>
  Schema.decodeUnknownResult(Preferences)(input, {
    errors: "all",
    onExcessProperty: "error",
  }).pipe(
    Result.match({
      onSuccess: () => [],
      onFailure: (error) => listSchemaIssues(error.issue),
    }),
  );

export default findSchemaViolations;
