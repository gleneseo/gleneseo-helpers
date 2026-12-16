import { Result, Schema, SchemaIssue } from "effect";
import Preferences from "./preferences.js";
import PreferencesViolation from "./preferences-violation.js";

const formatter = SchemaIssue.makeFormatterStandardSchemaV1();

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
      onFailure: (error) =>
        // The formatter is typed with Standard Schema's issue, whose path is
        // optional and may hold segment objects, but it always builds the path
        // from the issue tree's property keys, so every issue has one made of
        // keys only
        formatter(error.issue).issues as readonly PreferencesViolation[],
    }),
  );

export default findSchemaViolations;
