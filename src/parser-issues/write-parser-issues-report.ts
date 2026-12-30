import { Effect, FileSystem, Option, Path } from "effect";
import { formatParserIssues, type ParserIssue } from "./parser-issue.js";
import ensureDirectory from "../helpers/ensure-directory.js";
import type FilePath from "../helpers/file-path.js";
import joinFilePath from "../helpers/join-file-path.js";
import pathIsKind from "../helpers/path-is-kind.js";
import OutputDirectoryWriteError from "../job-postings-file/output-directory-write-error.js";

/**
 * Replaces the Parser issues report of an Output directory as job-tracking
 * does: removes any `parser-output/issues.md` of an earlier run, then, only
 * when there are Parser issues, writes it again, creating `parser-output` when
 * it is missing
 *
 * @param outputDirectory - The path of the Output directory
 * @param issues - Every Parser issue, in email order
 * @returns An effect that resolves to the path of the report when one was
 * written, or fails with {@link OutputDirectoryWriteError} when the report
 * cannot be removed or written, or `parser-output` cannot be created
 */
const writeParserIssuesReport = Effect.fn("write-parser-issues-report")(
  function* (
    outputDirectory: typeof FilePath.Type,
    issues: readonly ParserIssue[],
  ) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const parserOutput = joinFilePath(path, outputDirectory, "parser-output");
    const issuesFile = joinFilePath(path, parserOutput, "issues.md");

    if (yield* pathIsKind(issuesFile, "File")) {
      yield* fileSystem
        .remove(issuesFile)
        .pipe(
          Effect.mapError(
            OutputDirectoryWriteError.failed("remove", issuesFile),
          ),
        );
    }
    if (issues.length === 0) {
      return Option.none<typeof FilePath.Type>();
    }
    yield* ensureDirectory(parserOutput).pipe(
      Effect.mapError(OutputDirectoryWriteError.failed("create", parserOutput)),
    );
    yield* fileSystem
      .writeFileString(issuesFile, formatParserIssues(issues))
      .pipe(
        Effect.mapError(OutputDirectoryWriteError.failed("write", issuesFile)),
      );
    return Option.some(issuesFile);
  },
);

export default writeParserIssuesReport;
