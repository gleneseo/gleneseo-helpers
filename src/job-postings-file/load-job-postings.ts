import { Effect, FileSystem, Result, Schema } from "effect";
import type FilePath from "../helpers/file-path.js";
import findParsedPostingViolations from "../job-posting-emails/find-parsed-posting-violations.js";
import type ParsedPosting from "../job-posting-emails/parsed-posting.js";
import JobPostingsFileParseError from "./job-postings-file-parse-error.js";
import JobPostingsFileReadError from "./job-postings-file-read-error.js";
import JobPostingsViolationsError from "./job-postings-violations-error.js";

/**
 * Reads the Job postings file at the given path, parses its JSON and checks
 * that it is an array of Parsed postings that follow the Parsed posting
 * schema, collecting every violation rather than stopping at the first
 *
 * @param path - Path to the Job postings file
 * @returns An effect that resolves to the Parsed postings, or fails with
 * {@link JobPostingsFileReadError} when the file cannot be read,
 * {@link JobPostingsFileParseError} when it is not valid JSON, or
 * {@link JobPostingsViolationsError} when it breaks the Parsed posting schema
 */
const loadJobPostings: (
  path: typeof FilePath.Type,
) => Effect.Effect<
  readonly ParsedPosting[],
  | JobPostingsFileReadError
  | JobPostingsFileParseError
  | JobPostingsViolationsError,
  FileSystem.FileSystem
> = Effect.fn("load-job-postings")(function* (path) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem
    .readFileString(path)
    .pipe(
      Effect.mapError((cause) => new JobPostingsFileReadError({ path, cause })),
    );

  const json = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Unknown),
  )(text).pipe(
    Effect.mapError((cause) => new JobPostingsFileParseError({ path, cause })),
  );

  return yield* findParsedPostingViolations(json).pipe(
    Result.match({
      onSuccess: Effect.succeed,
      onFailure: (violations) =>
        Effect.fail(new JobPostingsViolationsError({ path, violations })),
    }),
  );
});

export default loadJobPostings;
