import { Effect, Result } from "effect";
import type FilePath from "../helpers/file-path.js";
import findParsedPostingViolations from "./find-parsed-posting-violations.js";
import type ParsedPosting from "./parsed-posting.js";
import ParsedPostingSchemaError from "./parsed-posting-schema-error.js";

/** The most Parsed posting schema violations listed when they are reported, as job-tracking does */
const MAX_LISTED_VIOLATIONS = 10;

/**
 * Checks the Parsed postings taken from a Job posting email against the
 * {@link ParsedPosting} schema, collecting every violation rather than
 * stopping at the first
 *
 * @param path - The path of the email file
 * @param postings - The Parsed postings
 * @returns An effect that resolves to the Parsed postings, or fails with
 * {@link ParsedPostingSchemaError} listing every violation
 */
const validateParsedPostings = (
  path: typeof FilePath.Type,
  postings: readonly ParsedPosting[],
): Effect.Effect<readonly ParsedPosting[], ParsedPostingSchemaError> =>
  findParsedPostingViolations(postings).pipe(
    Result.match({
      onSuccess: Effect.succeed,
      onFailure: (violations) =>
        Effect.fail(new ParsedPostingSchemaError({ path, violations })),
    }),
  );

export { MAX_LISTED_VIOLATIONS };
export default validateParsedPostings;
