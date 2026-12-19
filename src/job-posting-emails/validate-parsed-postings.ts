import { Effect, Result, Schema, SchemaIssue } from "effect";
import type FilePath from "../helpers/file-path.js";
import { formatViolationPath } from "../preferences/format-preferences-violation.js";
import ParsedPosting from "./parsed-posting.js";
import ParsedPostingSchemaError from "./parsed-posting-schema-error.js";

const formatter = SchemaIssue.makeFormatterStandardSchemaV1();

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
  Schema.decodeUnknownResult(Schema.Array(ParsedPosting))(postings, {
    errors: "all",
    onExcessProperty: "error",
  }).pipe(
    Result.match({
      onSuccess: Effect.succeed,
      onFailure: (error) =>
        Effect.fail(
          new ParsedPostingSchemaError({
            path,
            violations:
              // The formatter is typed with Standard Schema's issue, whose
              // path is optional and may hold segment objects, but it always
              // builds the path from the issue tree's property keys, so every
              // issue has one made of keys only
              (
                formatter(error.issue).issues as readonly {
                  readonly path: readonly PropertyKey[];
                  readonly message: string;
                }[]
              ).map(
                ({ path: location, message }) =>
                  `${formatViolationPath(location)} ${message}`,
              ),
          }),
        ),
    }),
  );

export default validateParsedPostings;
