import { Effect, FileSystem, Path } from "effect";
import printBanner from "../print-banner.js";
import makeLogStatus from "./helpers/make-log-status.js";
import parseJobPostingsFolderPathErrorReports from "./helpers/parse-job-postings-folder-path-error-reports.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import FilePath from "../../helpers/file-path.js";
import pathIsKind from "../../helpers/path-is-kind.js";
import EmailsFolderNotFoundError from "../../job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../job-posting-emails/job-postings-csv-not-found-error.js";
import OutputDirectoryNotFoundError from "../../job-posting-emails/output-directory-not-found-error.js";
import loadPreferences from "../../preferences/load-preferences.js";
import PreferencesFileParseError from "../../preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../preferences/preferences-violations-error.js";

/**
 * The domain errors that can end a
 * {@link handleParseJobPostingsFolderCommand} run. Each carries a distinct
 * `Runtime.errorExitCode` so the process exits with a code specific to the
 * failure that occurred.
 */
type ParseJobPostingsFolderError =
  | EmailsFolderNotFoundError
  | OutputDirectoryNotFoundError
  | JobPostingsCsvNotFoundError
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError;

/**
 * Will parse every Job posting email in the Emails folder of an Output
 * directory into Job postings files. For now it is a placeholder. It first
 * checks, in this order and stopping at the first failure, that the Output
 * directory is an existing folder, that it holds an `emails` folder (its Emails
 * folder), that the Job postings CSV is an existing file and that the
 * Preferences file is valid JSON that follows every Preferences rule, logging a
 * human-readable message for the first check that fails. Then it prints a
 * status message saying it is not implemented yet, writes nothing to standard
 * out and writes no file.
 *
 * @param outputDirectory - Path to the Output directory, which must be an
 * existing folder and is never created
 * @param preferencesFile - Path to the Preferences file, which is loaded and
 * checked against every Preferences rule last
 * @param jobPostingsCsv - Path to the Job postings CSV, which must be an
 * existing file; it is not read yet
 * @param quiet - When true, suppresses the banner and the status message;
 * errors are still printed
 * @returns An effect that resolves once the status message has been written,
 * or fails with the {@link ParseJobPostingsFolderError} that stopped it, after
 * logging why
 */
const handleParseJobPostingsFolderCommand: (
  outputDirectory: typeof FilePath.Type,
  preferencesFile: typeof FilePath.Type,
  jobPostingsCsv: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<
  void,
  ParseJobPostingsFolderError,
  FileSystem.FileSystem | Path.Path
> = (outputDirectory, preferencesFile, jobPostingsCsv, quiet) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);
    const path = yield* Path.Path;
    const emailsFolder = FilePath.make(path.join(outputDirectory, "emails"));

    const requireKind = (
      target: typeof FilePath.Type,
      kind: FileSystem.File.Type,
      notFound: () => ParseJobPostingsFolderError,
    ) =>
      pathIsKind(target, kind).pipe(
        Effect.flatMap((found) =>
          found ? Effect.void : Effect.fail(notFound()),
        ),
      );

    yield* printBanner(quiet);

    yield* requireKind(
      outputDirectory,
      "Directory",
      () => new OutputDirectoryNotFoundError({ path: outputDirectory }),
    );
    yield* requireKind(
      emailsFolder,
      "Directory",
      () => new EmailsFolderNotFoundError({ path: emailsFolder }),
    );
    yield* requireKind(
      jobPostingsCsv,
      "File",
      () => new JobPostingsCsvNotFoundError({ path: jobPostingsCsv }),
    );

    yield* loadPreferences(preferencesFile);

    yield* logStatus(
      "⚠️ The parse-job-postings-folder Helper is not implemented yet, so it parsed nothing and wrote no file.",
    );
  }).pipe(
    Effect.withSpan("parse-job-postings-folder-command"),
    Effect.catchTags({
      ...parseJobPostingsFolderPathErrorReports,
      ...preferencesErrorReports,
    }),
  );

export default handleParseJobPostingsFolderCommand;
