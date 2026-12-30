import { DateTime, Effect, FileSystem, Option, Path } from "effect";
import printBanner from "../print-banner.js";
import describeParsedEmail from "./helpers/describe-parsed-email.js";
import { jobPostingsCsvErrorReports } from "./helpers/job-posting-email-error-reports.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import parseJobPostingsFolderPathErrorReports from "./helpers/parse-job-postings-folder-path-error-reports.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import type FilePath from "../../helpers/file-path.js";
import joinFilePath from "../../helpers/join-file-path.js";
import pathIsKind from "../../helpers/path-is-kind.js";
import plural from "../../helpers/plural.js";
import type DuplicateCompanyColumnsError from "../../job-posting-emails/duplicate-company-columns-error.js";
import EmailsFolderNotFoundError from "../../job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../job-posting-emails/job-postings-csv-not-found-error.js";
import type JobPostingsCsvParseError from "../../job-posting-emails/job-postings-csv-parse-error.js";
import type JobPostingsCsvReadError from "../../job-posting-emails/job-postings-csv-read-error.js";
import listEmailFiles from "../../job-posting-emails/list-email-files.js";
import type MissingCompanyColumnError from "../../job-posting-emails/missing-company-column-error.js";
import OutputDirectoryNotFoundError from "../../job-posting-emails/output-directory-not-found-error.js";
import parseEmailFiles from "../../job-posting-emails/parse-email-files.js";
import readJobPostingsCsvCompanies from "../../job-posting-emails/read-job-postings-csv-companies.js";
import type OutputDirectoryWriteError from "../../job-postings-file/output-directory-write-error.js";
import writeJobPostingsFiles from "../../job-postings-file/write-job-postings-files.js";
import { formatParserIssue } from "../../parser-issues/parser-issue.js";
import loadPreferences from "../../preferences/load-preferences.js";
import type PreferencesFileParseError from "../../preferences/preferences-file-parse-error.js";
import type PreferencesFileReadError from "../../preferences/preferences-file-read-error.js";
import type PreferencesViolationsError from "../../preferences/preferences-violations-error.js";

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
  | JobPostingsCsvReadError
  | JobPostingsCsvParseError
  | MissingCompanyColumnError
  | DuplicateCompanyColumnsError
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError
  | OutputDirectoryWriteError;

/**
 * Parses every Job posting email in the Emails folder of an Output directory
 * and writes job-tracking's Job postings files into its `json-output` folder.
 * It first checks, in this order and stopping at the first failure, that the
 * Output directory is an existing folder, that it holds an `emails` folder
 * (its Emails folder), that the Job postings CSV is an existing file that
 * reads without error, and that the Preferences file is valid JSON that
 * follows every Preferences rule. Then it parses every regular file in the
 * Emails folder, in code-point order of their names and ignoring subfolders,
 * combines their Parsed postings and writes, all with one local timestamp in
 * their names: the file with every Parsed posting, one Flag file per Flag and
 * the Eligible file. An email it can't use, including one that is not valid
 * UTF-8, is skipped and recorded as a Parser issue, as is one with no Parsed
 * postings, which still counts; Parser issues never make it fail. It removes
 * the issues report of an earlier run, then writes `parser-output/issues.md`
 * only when there are Parser issues. It creates `json-output` and
 * `parser-output` only when they are missing, and never creates the Output
 * directory. Status messages report each email's count, each Parser issue and
 * each file written; nothing goes to standard out.
 *
 * @param outputDirectory - Path to the Output directory, which must be an
 * existing folder and is never created
 * @param preferencesFile - Path to the Preferences file, which is loaded and
 * checked against every Preferences rule last
 * @param jobPostingsCsv - Path to the Job postings CSV, which must be an
 * existing file and whose `Company` column says which Parsed postings are
 * Blacklisted
 * @param quiet - When true, suppresses the banner and the Status messages;
 * errors are still printed
 * @returns An effect that resolves once every Job postings file has been
 * written, or fails with the {@link ParseJobPostingsFolderError} that stopped
 * it, after logging why
 */
const handleParseJobPostingsFolderCommand: (
  outputDirectory: typeof FilePath.Type,
  preferencesFile: typeof FilePath.Type,
  jobPostingsCsv: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<
  void,
  ParseJobPostingsFolderError,
  FileSystem.FileSystem | Path.Path | DateTime.CurrentTimeZone
> = (outputDirectory, preferencesFile, jobPostingsCsv, quiet) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);
    const path = yield* Path.Path;
    const emailsFolder = joinFilePath(path, outputDirectory, "emails");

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
    const { companyNames, skippedRows } =
      yield* readJobPostingsCsvCompanies(jobPostingsCsv);
    for (const row of skippedRows) {
      yield* logStatus(
        `⚠️ Row [${String(row)}] of Job postings CSV [${jobPostingsCsv}] has no company name; skipping it.`,
      );
    }
    const preferences = yield* loadPreferences(preferencesFile);

    const { postings, issues } = yield* parseEmailFiles(
      yield* listEmailFiles(emailsFolder),
      preferences,
      companyNames,
      ({ path: emailPath, issue, parsedEmail }) =>
        Effect.andThen(
          Option.match(issue, {
            onNone: () => Effect.void,
            onSome: (found) =>
              logStatus(
                `⚠️ Recorded a Parser issue for email file [${emailPath}]: ${formatParserIssue(found)}`,
              ),
          }),
          Option.match(parsedEmail, {
            onNone: () => Effect.void,
            onSome: (parsed) =>
              logStatus(describeParsedEmail(emailPath, parsed)),
          }),
        ),
    );

    yield* writeJobPostingsFiles(outputDirectory, postings, issues, {
      onParserIssuesReport: (report, count) =>
        logStatus(
          `⚠️ Wrote ${String(count)} Parser ${plural(count, "issue")} to [${report}].`,
        ),
      onJobPostingsFile: (file, count) =>
        logStatus(
          `✅ Wrote ${String(count)} Parsed ${plural(count, "posting")} to Job postings file [${file}].`,
        ),
    });
  }).pipe(
    Effect.withSpan("parse-job-postings-folder-command"),
    Effect.catchTags({
      ...parseJobPostingsFolderPathErrorReports,
      ...jobPostingsCsvErrorReports,
      ...preferencesErrorReports,
      OutputDirectoryWriteError: logAndFail<OutputDirectoryWriteError>(
        (e) =>
          `❌ Could not ${e.action} [${e.path}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
      ),
    }),
  );

export default handleParseJobPostingsFolderCommand;
