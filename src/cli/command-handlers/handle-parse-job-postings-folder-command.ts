import { Array, Effect, FileSystem, Order, Path, Result } from "effect";
import printBanner from "../print-banner.js";
import describeParsedEmail from "./helpers/describe-parsed-email.js";
import jobPostingEmailErrorReports from "./helpers/job-posting-email-error-reports.js";
import jobPostingsCsvErrorReports from "./helpers/job-postings-csv-error-reports.js";
import loadCompanyNames from "./helpers/load-company-names.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import parseJobPostingsFolderPathErrorReports from "./helpers/parse-job-postings-folder-path-error-reports.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import FilePath from "../../helpers/file-path.js";
import pathIsKind from "../../helpers/path-is-kind.js";
import plural from "../../helpers/plural.js";
import DuplicateCompanyColumnsError from "../../job-posting-emails/duplicate-company-columns-error.js";
import EmailsFolderNotFoundError from "../../job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../job-posting-emails/job-postings-csv-not-found-error.js";
import JobPostingsCsvParseError from "../../job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../job-posting-emails/missing-company-column-error.js";
import OutputFolderNotFoundError from "../../job-posting-emails/output-folder-not-found-error.js";
import { checkEmailFileType } from "../../job-posting-emails/parse-job-posting-email.js";
import parseJobPostingEmailFile from "../../job-posting-emails/parse-job-posting-email-file.js";
import UnparsedEmailsError from "../../job-posting-emails/unparsed-emails-error.js";
import JobPostingsFileWriteError from "../../job-postings-file/job-postings-file-write-error.js";
import saveJobPostings from "../../job-postings-file/save-job-postings.js";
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
  | PreferencesViolationsError
  | JobPostingsCsvReadError
  | JobPostingsCsvParseError
  | MissingCompanyColumnError
  | DuplicateCompanyColumnsError
  | JobPostingsFileWriteError
  | UnparsedEmailsError;

/**
 * Parses every Job posting email in the Emails folder into a Job postings file
 * in the output folder, named after the email with a `.json` extension. It
 * first checks its inputs, in this order and stopping at the first failure: the
 * Emails folder and the output folder are existing folders, the Job postings
 * CSV is an existing file, the Preferences file follows every Preferences rule,
 * and the Job postings CSV has a `Company` column.
 *
 * It then goes through the `.txt` and `.html` files directly inside the Emails
 * folder in name order, ignoring anything else. An email that can't be parsed
 * doesn't stop the run: its error message is logged, no file is written for it,
 * and the run fails with {@link UnparsedEmailsError} once every other email is
 * done. A Job postings file that can't be written does stop the run. Nothing
 * goes to standard out.
 *
 * @param emailsFolder - Path to the Emails folder, which must be an existing
 * folder
 * @param outputFolder - Path to the folder to write the Job postings files to,
 * which must be an existing folder and is never created; files already there
 * for the same emails are replaced
 * @param preferencesFile - Path to the Preferences file
 * @param jobPostingsCsv - Path to the Job postings CSV
 * @param quiet - When true, suppresses the banner and the status messages;
 * errors are still printed
 * @returns An effect that resolves once every Job postings file has been
 * written, or fails with the {@link ParseJobPostingsFolderError} that stopped
 * it, after logging why
 */
const handleParseJobPostingsFolderCommand: (
  emailsFolder: typeof FilePath.Type,
  outputFolder: typeof FilePath.Type,
  preferencesFile: typeof FilePath.Type,
  jobPostingsCsv: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<
  void,
  ParseJobPostingsFolderError,
  FileSystem.FileSystem | Path.Path
> = (emailsFolder, outputFolder, preferencesFile, jobPostingsCsv, quiet) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const requireKind = (
      path: typeof FilePath.Type,
      kind: FileSystem.File.Type,
      notFound: () => ParseJobPostingsFolderError,
    ) =>
      pathIsKind(path, kind).pipe(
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

    const preferences = yield* loadPreferences(preferencesFile);
    const companyNames = yield* loadCompanyNames(jobPostingsCsv, logStatus);

    const entries = yield* fileSystem
      .readDirectory(emailsFolder)
      .pipe(
        Effect.mapError(
          () => new EmailsFolderNotFoundError({ path: emailsFolder }),
        ),
      );
    // An entry that isn't a `.txt` or `.html` file isn't a Job posting email
    const [emails] = yield* Effect.partition(
      Array.sort(entries, Order.String),
      (entry) => {
        const emailPath = FilePath.make(path.join(emailsFolder, entry));
        return checkEmailFileType(emailPath).pipe(
          Effect.map(({ fileName }) => ({
            emailPath,
            outputPath: FilePath.make(
              path.join(outputFolder, `${fileName}.json`),
            ),
          })),
        );
      },
    );

    const results = yield* Effect.forEach(emails, ({ emailPath, outputPath }) =>
      Effect.gen(function* () {
        const result = yield* parseJobPostingEmailFile(
          emailPath,
          preferences,
          companyNames,
        ).pipe(Effect.catchTags(jobPostingEmailErrorReports), Effect.result);

        // Writing stays outside the result, so a failed write stops the run
        if (Result.isSuccess(result)) {
          yield* saveJobPostings(outputPath, result.success.postings);
          yield* logStatus(describeParsedEmail(emailPath, result.success));
        }
        return result;
      }),
    );

    const total = results.length;
    const written = Array.filter(results, Result.isSuccess).length;

    yield* logStatus(
      total === 0
        ? `⚠️ Found no Job posting emails (.txt or .html files) in Emails folder [${emailsFolder}], so no file was written.`
        : `${written === total ? "✅" : "⚠️"} Wrote ${String(written)} Job postings ${plural(written, "file")} to output folder [${outputFolder}].`,
    );

    if (written < total) {
      return yield* new UnparsedEmailsError({
        path: emailsFolder,
        unparsed: total - written,
        total,
      });
    }
  }).pipe(
    Effect.withSpan("parse-job-postings-folder-command"),
    Effect.catchTags({
      ...parseJobPostingsFolderPathErrorReports,
      ...preferencesErrorReports,
      ...jobPostingsCsvErrorReports,
      JobPostingsFileWriteError: logAndFail(
        (e) =>
          `❌ Could not write Job postings file [${e.path}]. Make sure the output folder is writable and has free space, then run the Helper again.`,
      ),
      UnparsedEmailsError: logAndFail(
        (e) =>
          `❌ Could not parse ${String(e.unparsed)} of ${String(e.total)} Job posting ${plural(e.total, "email")} in Emails folder [${e.path}]. Fix or remove each email file named in the error messages above, then run the Helper again.`,
      ),
    }),
  );

export default handleParseJobPostingsFolderCommand;
