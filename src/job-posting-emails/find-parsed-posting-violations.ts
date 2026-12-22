import { Result, Schema } from "effect";
import listSchemaIssues from "../helpers/list-schema-issues.js";
import { formatViolationPath } from "../preferences/format-preferences-violation.js";
import ParsedPosting from "./parsed-posting.js";

/**
 * Checks a value against an array of {@link ParsedPosting}s, collecting every
 * violation rather than stopping at the first, and rejecting extra keys
 *
 * @param input - The value to check, such as the parsed JSON of a Job
 * postings file
 * @returns A result that succeeds with the Parsed postings, or fails with one
 * `<location> <message>` line per violation, in the order the schema reports
 * them
 */
const findParsedPostingViolations = (
  input: unknown,
): Result.Result<readonly ParsedPosting[], readonly string[]> =>
  Schema.decodeUnknownResult(Schema.Array(ParsedPosting))(input, {
    errors: "all",
    onExcessProperty: "error",
  }).pipe(
    Result.mapError((error) =>
      listSchemaIssues(error.issue).map(
        ({ path, message }) => `${formatViolationPath(path)} ${message}`,
      ),
    ),
  );

export default findParsedPostingViolations;
