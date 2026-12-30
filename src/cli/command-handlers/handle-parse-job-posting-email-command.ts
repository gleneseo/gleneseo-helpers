import { Console, Effect, FileSystem } from "effect";
import printBanner from "../print-banner.js";
import describeParsedEmail from "./helpers/describe-parsed-email.js";
import jobPostingEmailErrorReports from "./helpers/job-posting-email-error-reports.js";
import makeLogStatus from "./helpers/make-log-status.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import FilePath from "../../helpers/file-path.js";
import DuplicateCompanyColumnsError from "../../job-posting-emails/duplicate-company-columns-error.js";
import EmailFileReadError from "../../job-posting-emails/email-file-read-error.js";
import JobPostingsCsvParseError from "../../job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../job-posting-emails/missing-company-column-error.js";
import readJobPostingsCsvCompanies from "../../job-posting-emails/read-job-postings-csv-companies.js";
import parseJobPostingEmailFile from "../../job-posting-emails/parse-job-posting-email-file.js";
import MissingEmailHeaderError from "../../job-posting-emails/missing-email-header-error.js";
import ParsedPostingSchemaError from "../../job-posting-emails/parsed-posting-schema-error.js";
import UnknownSenderError from "../../job-posting-emails/unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "../../job-posting-emails/unsupported-email-file-type-error.js";
import loadPreferences from "../../preferences/load-preferences.js";
import PreferencesFileParseError from "../../preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../preferences/preferences-violations-error.js";

/**
 * The domain errors that can end a {@link handleParseJobPostingEmailCommand}
 * run. Each carries a distinct `Runtime.errorExitCode` so the process exits
 * with a code specific to the failure that occurred.
 */
type ParseJobPostingEmailError =
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError
  | JobPostingsCsvReadError
  | JobPostingsCsvParseError
  | MissingCompanyColumnError
  | DuplicateCompanyColumnsError
  | EmailFileReadError
  | UnsupportedEmailFileTypeError
  | UnknownSenderError
  | MissingEmailHeaderError
  | ParsedPostingSchemaError;

/**
 * Parses one Job posting email and prints its Parsed postings to standard out
 * as one line of compact JSON, after loading the Preferences file (checked
 * against every Preferences rule) and the Job postings CSV. Status messages
 * go to standard error, including a warning for each CSV row without a
 * company and a warning with both counts when a Built In
 * email has more Job links than Parsed postings. For a domain error it logs
 * a human-readable message and fails with it, printing nothing to standard
 * out.
 *
 * @param emailPath - Path to the Job posting email file (`.txt` or `.html`)
 * @param preferencesPath - Path to the Preferences file
 * @param jobPostingsCsvPath - Path to the Job postings CSV
 * @param quiet - When true, suppresses the banner and the status messages;
 * errors are still printed
 * @returns An effect that resolves once the Parsed postings have been
 * printed, or fails with the {@link ParseJobPostingEmailError} that stopped
 * it, after logging why
 */
const handleParseJobPostingEmailCommand: (
  emailPath: typeof FilePath.Type,
  preferencesPath: typeof FilePath.Type,
  jobPostingsCsvPath: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void, ParseJobPostingEmailError, FileSystem.FileSystem> = (
  emailPath,
  preferencesPath,
  jobPostingsCsvPath,
  quiet,
) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);

    yield* printBanner(quiet);

    const preferences = yield* loadPreferences(preferencesPath);
    const { companyNames, skippedRows } =
      yield* readJobPostingsCsvCompanies(jobPostingsCsvPath);
    for (const row of skippedRows) {
      yield* logStatus(
        `⚠️ Row [${String(row)}] of Job postings CSV [${jobPostingsCsvPath}] has no company name; skipping it.`,
      );
    }

    const parsedEmail = yield* parseJobPostingEmailFile(
      emailPath,
      preferences,
      companyNames,
    );

    yield* Console.log(JSON.stringify(parsedEmail.postings));
    yield* logStatus(describeParsedEmail(emailPath, parsedEmail));
  }).pipe(
    Effect.withSpan("parse-job-posting-email-command"),
    Effect.catchTags({
      ...preferencesErrorReports,
      ...jobPostingEmailErrorReports,
    }),
  );

export default handleParseJobPostingEmailCommand;
