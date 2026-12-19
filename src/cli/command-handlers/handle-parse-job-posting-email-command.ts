import { Array, Console, Effect, FileSystem, Option } from "effect";
import printBanner from "../print-banner.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import preferencesErrorReports from "./helpers/preferences-error-reports.js";
import FilePath from "../../helpers/file-path.js";
import CompanyNamesFileReadError from "../../job-posting-emails/company-names-file-read-error.js";
import EmailFileReadError from "../../job-posting-emails/email-file-read-error.js";
import loadCompanyNames from "../../job-posting-emails/load-company-names.js";
import parseJobPostingEmail, {
  checkEmailFileType,
} from "../../job-posting-emails/parse-job-posting-email.js";
import MissingEmailHeaderError from "../../job-posting-emails/missing-email-header-error.js";
import ParsedPostingSchemaError from "../../job-posting-emails/parsed-posting-schema-error.js";
import UnknownSenderError from "../../job-posting-emails/unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "../../job-posting-emails/unsupported-email-file-type-error.js";
import validateParsedPostings from "../../job-posting-emails/validate-parsed-postings.js";
import loadPreferences from "../../preferences/load-preferences.js";
import PreferencesFileParseError from "../../preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../preferences/preferences-violations-error.js";

/**
 * Gives a noun in the singular or plural form a count calls for
 *
 * @param count - How many there are
 * @param noun - The noun in the singular
 * @returns The noun, with an `s` unless the count is 1
 */
const plural = (count: number, noun: string) =>
  count === 1 ? noun : `${noun}s`;

/** The most schema violations listed after the error message */
const MAX_LISTED_VIOLATIONS = 10;

/**
 * The domain errors that can end a {@link handleParseJobPostingEmailCommand}
 * run. Each carries a distinct `Runtime.errorExitCode` so the process exits
 * with a code specific to the failure that occurred.
 */
type ParseJobPostingEmailError =
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError
  | CompanyNamesFileReadError
  | EmailFileReadError
  | UnsupportedEmailFileTypeError
  | UnknownSenderError
  | MissingEmailHeaderError
  | ParsedPostingSchemaError;

/**
 * Parses one Job posting email and prints its Parsed postings to standard out
 * as one line of compact JSON, after loading the Preferences file (checked
 * against every Preferences rule) and the Company names file. Status messages
 * go to standard error, including a warning with both counts when a Built In
 * email has more Job links than Parsed postings. For a domain error it logs
 * a human-readable message and fails with it, printing nothing to standard
 * out.
 *
 * @param emailPath - Path to the Job posting email file (`.txt` or `.html`)
 * @param preferencesPath - Path to the Preferences file
 * @param companyNamesPath - Path to the Company names file
 * @param quiet - When true, suppresses the banner and the status messages;
 * errors are still printed
 * @returns An effect that resolves once the Parsed postings have been
 * printed, or fails with the {@link ParseJobPostingEmailError} that stopped
 * it, after logging why
 */
const handleParseJobPostingEmailCommand: (
  emailPath: typeof FilePath.Type,
  preferencesPath: typeof FilePath.Type,
  companyNamesPath: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void, ParseJobPostingEmailError, FileSystem.FileSystem> = (
  emailPath,
  preferencesPath,
  companyNamesPath,
  quiet,
) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);
    const fileSystem = yield* FileSystem.FileSystem;

    yield* printBanner(quiet);

    const preferences = yield* loadPreferences(preferencesPath);
    const companyNames = yield* loadCompanyNames(companyNamesPath);

    // An unsupported file type fails before the file is read, as job-tracking
    // does
    yield* checkEmailFileType(emailPath);
    const text = yield* fileSystem
      .readFileString(emailPath)
      .pipe(
        Effect.mapError(
          (cause) => new EmailFileReadError({ path: emailPath, cause }),
        ),
      );

    const { postings: unvalidated, jobLinks } = yield* parseJobPostingEmail(
      emailPath,
      text,
      preferences,
      companyNames,
    );
    const postings = yield* validateParsedPostings(emailPath, unvalidated);

    yield* Console.log(JSON.stringify(postings));

    const { length } = postings;
    yield* logStatus(
      Option.match(
        Option.filter(jobLinks, (links) => links > length),
        {
          onSome: (links) =>
            `⚠️ Found ${String(length)} Parsed ${plural(length, "posting")} in email file [${emailPath}], but it has ${String(links)} Job ${plural(links, "link")}. Some postings may have been dropped; report it as a bug.`,
          onNone: () =>
            length === 0
              ? `⚠️ Found no Parsed postings in email file [${emailPath}].`
              : `✅ Found ${String(length)} Parsed ${plural(length, "posting")} in email file [${emailPath}].`,
        },
      ),
    );
  }).pipe(
    Effect.withSpan("parse-job-posting-email-command"),
    Effect.catchTags({
      ...preferencesErrorReports,
      CompanyNamesFileReadError: logAndFail(
        (e) =>
          `❌ Could not read Company names file [${e.path}]. Make sure the file exists and is readable.`,
      ),
      EmailFileReadError: logAndFail(
        (e) =>
          `❌ Could not read email file [${e.path}]. Make sure the file exists and is readable.`,
      ),
      UnsupportedEmailFileTypeError: logAndFail(
        (e) =>
          `❌ Email file [${e.path}] has the unsupported file type ${e.extension || "(none)"}. Pass a .txt or .html file saved by the gmail Helper.`,
      ),
      UnknownSenderError: logAndFail(
        (e) =>
          `❌ No parser handles the sender ${Option.getOrElse(e.sender, () => "(missing)")} of email file [${e.path}]. Pass a Job posting email from a supported job site.`,
      ),
      MissingEmailHeaderError: logAndFail(
        (e) =>
          `❌ Email file [${e.path}] has no ${e.header} header. Pass a .txt file saved by the gmail Helper, which writes it.`,
      ),
      ParsedPostingSchemaError: logAndFail((e) =>
        [
          `❌ The Parsed postings of email file [${e.path}] fail the Parsed posting schema. Report it as a bug.`,
          ...Array.take(e.violations, MAX_LISTED_VIOLATIONS),
          ...(e.violations.length > MAX_LISTED_VIOLATIONS
            ? [
                `... and ${String(e.violations.length - MAX_LISTED_VIOLATIONS)} more`,
              ]
            : []),
        ].join("\n"),
      ),
    }),
  );

export default handleParseJobPostingEmailCommand;
