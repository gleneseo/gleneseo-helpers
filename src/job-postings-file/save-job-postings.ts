import { Effect, FileSystem } from "effect";
import type FilePath from "../helpers/file-path.js";
import type ParsedPosting from "../job-posting-emails/parsed-posting.js";
import JobPostingsFileWriteError from "./job-postings-file-write-error.js";

/**
 * Writes Parsed postings to a Job postings file as one line of compact JSON,
 * replacing any file already at the path
 *
 * @param path - Path to the Job postings file
 * @param postings - The Parsed postings, which may be empty
 * @returns An effect that resolves once the file is written, or fails with
 * {@link JobPostingsFileWriteError} when it cannot be
 */
const saveJobPostings: (
  path: typeof FilePath.Type,
  postings: readonly ParsedPosting[],
) => Effect.Effect<void, JobPostingsFileWriteError, FileSystem.FileSystem> =
  Effect.fn("save-job-postings")(function* (path, postings) {
    const fileSystem = yield* FileSystem.FileSystem;

    yield* fileSystem
      .writeFileString(path, `${JSON.stringify(postings)}\n`)
      .pipe(
        Effect.mapError(
          (cause) => new JobPostingsFileWriteError({ path, cause }),
        ),
      );
  });

export default saveJobPostings;
