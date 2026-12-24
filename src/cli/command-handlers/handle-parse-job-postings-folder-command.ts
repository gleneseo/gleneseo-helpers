import { Effect, FileSystem } from "effect";
import printBanner from "../print-banner.js";
import inputPathErrorReports from "./helpers/input-path-error-reports.js";
import makeLogStatus from "./helpers/make-log-status.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import FilePath from "../../helpers/file-path.js";
import EmailsFolderNotFoundError from "../../job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../job-posting-emails/job-postings-csv-not-found-error.js";
import OutputFolderNotFoundError from "../../job-posting-emails/output-folder-not-found-error.js";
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
  | OutputFolderNotFoundError
  | JobPostingsCsvNotFoundError
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError;

/**
 * Will parse every Job posting email in the Emails folder into a Job postings
 * file in the output folder. For now it is a placeholder. It first checks, in
 * this order and stopping at the first failure, that the Emails folder and the
 * output folder are existing folders, that the Job postings CSV is an existing
 * file and that the Preferences file is valid JSON that follows every
 * Preferences rule, logging a human-readable message for the first check that
 * fails. Then it prints a status message saying it is not implemented yet, writes
 * nothing to standard out and writes no file.
 *
 * @param emailsFolder - Path to the Emails folder, which must be an existing
 * folder
 * @param outputFolder - Path to the folder that will hold the Job postings
 * files, which must be an existing folder and is never created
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
  emailsFolder: typeof FilePath.Type,
  outputFolder: typeof FilePath.Type,
  preferencesFile: typeof FilePath.Type,
  jobPostingsCsv: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void, ParseJobPostingsFolderError, FileSystem.FileSystem> = (
  emailsFolder,
  outputFolder,
  preferencesFile,
  jobPostingsCsv,
  quiet,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const logStatus = makeLogStatus(quiet);

    const requireKind = (
      path: typeof FilePath.Type,
      kind: FileSystem.File.Type,
      notFound: () => ParseJobPostingsFolderError,
    ) =>
      fileSystem.stat(path).pipe(
        Effect.map((info) => info.type === kind),
        Effect.orElseSucceed(() => false),
        Effect.flatMap((found) =>
          found ? Effect.void : Effect.fail(notFound()),
        ),
      );

    yield* printBanner(quiet);

    yield* requireKind(
      emailsFolder,
      "Directory",
      () => new EmailsFolderNotFoundError({ path: emailsFolder }),
    );
    yield* requireKind(
      outputFolder,
      "Directory",
      () => new OutputFolderNotFoundError({ path: outputFolder }),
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
    Effect.catchTags({ ...inputPathErrorReports, ...preferencesErrorReports }),
  );

export default handleParseJobPostingsFolderCommand;
