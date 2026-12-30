import { DateTime, Effect, FileSystem, Option, Path } from "effect";
import OutputDirectoryWriteError from "./output-directory-write-error.js";
import planJobPostingsFiles from "./plan-job-postings-files.js";
import ensureDirectory from "../helpers/ensure-directory.js";
import type FilePath from "../helpers/file-path.js";
import formatFileTimestamp from "../helpers/format-file-timestamp.js";
import joinFilePath from "../helpers/join-file-path.js";
import type ParsedPosting from "../job-posting-emails/parsed-posting.js";
import type { ParserIssue } from "../parser-issues/parser-issue.js";
import writeParserIssuesReport from "../parser-issues/write-parser-issues-report.js";

/** Runs after each file is written, as soon as it is */
interface WrittenFileListener {
  /** Runs after the Parser issues report is written */
  readonly onParserIssuesReport: (
    path: typeof FilePath.Type,
    issueCount: number,
  ) => Effect.Effect<void>;
  /** Runs after each Job postings file is written */
  readonly onJobPostingsFile: (
    path: typeof FilePath.Type,
    postingCount: number,
  ) => Effect.Effect<void>;
}

/**
 * Writes the results of parsing an Output directory's Job posting emails into
 * it, in job-tracking's order: creates `json-output` when it is missing,
 * replaces the Parser issues report, then writes the file with every Parsed
 * posting, one Flag file per Flag and the Eligible file, all named with one
 * local timestamp. Every Job postings file is written, even when empty, with
 * the same bytes as job-tracking's JSON: a 2-space indent, non-ASCII
 * characters as they are and a trailing newline, since Parsed postings hold
 * only strings and booleans.
 *
 * @param outputDirectory - The path of the Output directory
 * @param postings - Every Parsed posting, combined in email order
 * @param issues - Every Parser issue, in email order
 * @param listener - Runs after each file is written
 * @returns An effect that resolves once every file is written, or fails with
 * {@link OutputDirectoryWriteError} when a folder or file cannot be created,
 * written or removed
 */
const writeJobPostingsFiles = Effect.fn("write-job-postings-files")(function* (
  outputDirectory: typeof FilePath.Type,
  postings: readonly ParsedPosting[],
  issues: readonly ParserIssue[],
  listener: WrittenFileListener,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const timestamp = formatFileTimestamp(yield* DateTime.nowInCurrentZone);
  const jsonOutput = joinFilePath(path, outputDirectory, "json-output");

  yield* ensureDirectory(jsonOutput).pipe(
    Effect.mapError(OutputDirectoryWriteError.failed("create", jsonOutput)),
  );

  const report = yield* writeParserIssuesReport(outputDirectory, issues);
  if (Option.isSome(report)) {
    yield* listener.onParserIssuesReport(report.value, issues.length);
  }

  yield* Effect.forEach(
    planJobPostingsFiles(postings, timestamp),
    ({ fileName, postings: filePostings }) => {
      const filePath = joinFilePath(path, jsonOutput, fileName);
      return fileSystem
        .writeFileString(filePath, `${JSON.stringify(filePostings, null, 2)}\n`)
        .pipe(
          Effect.mapError(OutputDirectoryWriteError.failed("write", filePath)),
          Effect.andThen(
            listener.onJobPostingsFile(filePath, filePostings.length),
          ),
        );
    },
    { discard: true },
  );
});

export default writeJobPostingsFiles;
