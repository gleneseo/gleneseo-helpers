import { Array, DateTime, Effect, FileSystem, Path, Result } from "effect";
import printBanner from "../print-banner.js";
import describeParsedEmail, {
  plural,
} from "./helpers/describe-parsed-email.js";
import { jobPostingsCsvErrorReports } from "./helpers/job-posting-email-error-reports.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import parseJobPostingsFolderPathErrorReports from "./helpers/parse-job-postings-folder-path-error-reports.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import codePointOrder from "../../helpers/code-point-order.js";
import FilePath from "../../helpers/file-path.js";
import formatFileTimestamp from "../../helpers/format-file-timestamp.js";
import pathIsKind from "../../helpers/path-is-kind.js";
import DuplicateCompanyColumnsError from "../../job-posting-emails/duplicate-company-columns-error.js";
import EmailsFolderNotFoundError from "../../job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../job-posting-emails/job-postings-csv-not-found-error.js";
import JobPostingsCsvParseError from "../../job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../job-posting-emails/missing-company-column-error.js";
import OutputDirectoryNotFoundError from "../../job-posting-emails/output-directory-not-found-error.js";
import parseJobPostingEmailFile from "../../job-posting-emails/parse-job-posting-email-file.js";
import readJobPostingsCsvCompanies from "../../job-posting-emails/read-job-postings-csv-companies.js";
import JobPostingsFileWriteError from "../../job-postings-file/job-postings-file-write-error.js";
import {
  formatParserIssue,
  formatParserIssues,
  noPostingsIssue,
  type ParserIssue,
  parserIssueOf,
} from "../../job-postings-file/parser-issue.js";
import planJobPostingsFiles from "../../job-postings-file/plan-job-postings-files.js";
import type ParsedPosting from "../../job-posting-emails/parsed-posting.js";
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
  | PreferencesViolationsError
  | JobPostingsCsvReadError
  | JobPostingsCsvParseError
  | MissingCompanyColumnError
  | DuplicateCompanyColumnsError
  | JobPostingsFileWriteError;

/**
 * Parses every Job posting email in the Emails folder of an Output directory
 * and writes job-tracking's Job postings files into its `json-output` folder.
 * It first checks, in this order and stopping at the first failure, that the
 * Output directory is an existing folder, that it holds an `emails` folder
 * (its Emails folder), that the Job postings CSV is an existing file and that
 * the Preferences file is valid JSON that follows every Preferences rule. Then
 * it parses every regular file in the Emails folder, in code-point order of
 * their names and ignoring subfolders, combines their Parsed postings and
 * writes, all with one local timestamp in their names: the file with every
 * Parsed posting, one Flag file per Flag and the Eligible file. An email it
 * can't use is skipped and recorded as a Parser issue, as is one with no
 * Parsed postings, which still counts; Parser issues never make it fail. It
 * removes the issues report of an earlier run, then writes
 * `parser-output/issues.md` only when there are Parser issues. It creates
 * `json-output` and `parser-output` only when they are missing, and never
 * creates the Output directory. Status messages report each email's count,
 * each Parser issue and each file written; nothing goes to standard out.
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
    const fileSystem = yield* FileSystem.FileSystem;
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

    const preferences = yield* loadPreferences(preferencesFile);
    const { companyNames, skippedRows } =
      yield* readJobPostingsCsvCompanies(jobPostingsCsv);
    for (const row of skippedRows) {
      yield* logStatus(
        `⚠️ Row [${String(row)}] of Job postings CSV [${jobPostingsCsv}] has no company name; skipping it.`,
      );
    }

    const names = yield* fileSystem
      .readDirectory(emailsFolder)
      .pipe(
        Effect.mapError(
          () => new EmailsFolderNotFoundError({ path: emailsFolder }),
        ),
      );
    // Like job-tracking, only regular files are emails, read in Python's
    // order of their names
    const emailPaths = yield* Effect.filter(
      Array.map(Array.sort(names, codePointOrder), (name) =>
        FilePath.make(path.join(emailsFolder, name)),
      ),
      (emailPath) => pathIsKind(emailPath, "File"),
    );

    const postings: ParsedPosting[] = [];
    const issues: ParserIssue[] = [];
    const recordIssue = (emailPath: typeof FilePath.Type, issue: ParserIssue) =>
      Effect.andThen(
        Effect.sync(() => issues.push(issue)),
        logStatus(
          `⚠️ Recorded a Parser issue for email file [${emailPath}]: ${formatParserIssue(issue)}`,
        ),
      );
    for (const emailPath of emailPaths) {
      const fileName = path.basename(emailPath);
      const parsed = yield* Effect.result(
        parseJobPostingEmailFile(emailPath, preferences, companyNames),
      );
      if (Result.isFailure(parsed)) {
        yield* recordIssue(emailPath, parserIssueOf(fileName, parsed.failure));
        continue;
      }
      const parsedEmail = parsed.success;
      if (parsedEmail.postings.length === 0) {
        yield* recordIssue(emailPath, noPostingsIssue(fileName));
      }
      yield* logStatus(describeParsedEmail(emailPath, parsedEmail));
      postings.push(...parsedEmail.postings);
    }

    const timestamp = formatFileTimestamp(yield* DateTime.nowInCurrentZone);
    const jsonOutput = FilePath.make(path.join(outputDirectory, "json-output"));
    const writeFailed = (target: typeof FilePath.Type) => (cause: unknown) =>
      new JobPostingsFileWriteError({ path: target, cause });

    if (!(yield* pathIsKind(jsonOutput, "Directory"))) {
      yield* fileSystem
        .makeDirectory(jsonOutput, { recursive: true })
        .pipe(Effect.mapError(writeFailed(jsonOutput)));
    }

    // Like job-tracking, never leave the issues report of an earlier run
    const parserOutput = FilePath.make(
      path.join(outputDirectory, "parser-output"),
    );
    const issuesFile = FilePath.make(path.join(parserOutput, "issues.md"));
    if (yield* pathIsKind(issuesFile, "File")) {
      yield* fileSystem
        .remove(issuesFile)
        .pipe(Effect.mapError(writeFailed(issuesFile)));
    }
    if (issues.length > 0) {
      if (!(yield* pathIsKind(parserOutput, "Directory"))) {
        yield* fileSystem
          .makeDirectory(parserOutput, { recursive: true })
          .pipe(Effect.mapError(writeFailed(parserOutput)));
      }
      yield* fileSystem
        .writeFileString(issuesFile, formatParserIssues(issues))
        .pipe(Effect.mapError(writeFailed(issuesFile)));
      yield* logStatus(
        `⚠️ Wrote ${String(issues.length)} Parser ${plural(issues.length, "issue")} to [${issuesFile}].`,
      );
    }

    for (const file of planJobPostingsFiles(postings, timestamp)) {
      const filePath = FilePath.make(path.join(jsonOutput, file.fileName));
      const { length } = file.postings;
      // The same bytes as job-tracking's `json.dumps(postings, indent=2,
      // ensure_ascii=False) + "\n"`, since Parsed postings hold only strings
      // and booleans
      yield* fileSystem
        .writeFileString(
          filePath,
          `${JSON.stringify(file.postings, null, 2)}\n`,
        )
        .pipe(Effect.mapError(writeFailed(filePath)));
      yield* logStatus(
        `✅ Wrote ${String(length)} Parsed ${plural(length, "posting")} to Job postings file [${filePath}].`,
      );
    }
  }).pipe(
    Effect.withSpan("parse-job-postings-folder-command"),
    Effect.catchTags({
      ...parseJobPostingsFolderPathErrorReports,
      ...preferencesErrorReports,
      ...jobPostingsCsvErrorReports,
      JobPostingsFileWriteError: logAndFail<JobPostingsFileWriteError>(
        (e) =>
          `❌ Could not write [${e.path}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
      ),
    }),
  );

export default handleParseJobPostingsFolderCommand;
