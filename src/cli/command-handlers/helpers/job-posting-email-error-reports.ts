import { Array } from "effect";
import logAndFail from "./log-and-fail.js";
import type DuplicateCompanyColumnsError from "../../../job-posting-emails/duplicate-company-columns-error.js";
import type EmailFileReadError from "../../../job-posting-emails/email-file-read-error.js";
import type JobPostingsCsvParseError from "../../../job-posting-emails/job-postings-csv-parse-error.js";
import type JobPostingsCsvReadError from "../../../job-posting-emails/job-postings-csv-read-error.js";
import type MissingCompanyColumnError from "../../../job-posting-emails/missing-company-column-error.js";
import type MissingEmailHeaderError from "../../../job-posting-emails/missing-email-header-error.js";
import type ParsedPostingSchemaError from "../../../job-posting-emails/parsed-posting-schema-error.js";
import type UnknownSenderError from "../../../job-posting-emails/unknown-sender-error.js";
import type UnsupportedEmailFileTypeError from "../../../job-posting-emails/unsupported-email-file-type-error.js";
import {
  extensionOrNone,
  senderOrMissing,
} from "../../../job-posting-emails/email-file-placeholders.js";
import { MAX_LISTED_VIOLATIONS } from "../../../job-posting-emails/validate-parsed-postings.js";

/**
 * The `catchTags` cases for the errors from reading the Job postings CSV,
 * shared by the Helpers that parse Job posting emails so their messages can't
 * drift apart
 */
const jobPostingsCsvErrorReports = {
  JobPostingsCsvReadError: logAndFail<JobPostingsCsvReadError>(
    (e) =>
      `❌ Could not read Job postings CSV [${e.path}]. Make sure the file exists and is readable.`,
  ),
  JobPostingsCsvParseError: logAndFail<JobPostingsCsvParseError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] is not valid CSV: ${String(e.cause)}. Pass the CSV that the job-postings Helper prints.`,
  ),
  MissingCompanyColumnError: logAndFail<MissingCompanyColumnError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] is empty or has no Company column in its header row. Pass the CSV that the job-postings Helper prints.`,
  ),
  DuplicateCompanyColumnsError: logAndFail<DuplicateCompanyColumnsError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] has more than one Company column in its header row. Keep one Company column.`,
  ),
};

/**
 * The `catchTags` cases for the errors from reading the Job postings CSV and
 * from reading, parsing and checking a Job posting email
 */
const jobPostingEmailErrorReports = {
  ...jobPostingsCsvErrorReports,
  EmailFileReadError: logAndFail<EmailFileReadError>(
    (e) =>
      `❌ Could not read email file [${e.path}]. Make sure the file exists and is readable.`,
  ),
  UnsupportedEmailFileTypeError: logAndFail<UnsupportedEmailFileTypeError>(
    (e) =>
      `❌ Email file [${e.path}] has the unsupported file type ${extensionOrNone(e.extension)}. Pass a .txt or .html file saved by the gmail Helper.`,
  ),
  UnknownSenderError: logAndFail<UnknownSenderError>(
    (e) =>
      `❌ No parser handles the sender ${senderOrMissing(e.sender)} of email file [${e.path}]. Pass a Job posting email from a supported job site.`,
  ),
  MissingEmailHeaderError: logAndFail<MissingEmailHeaderError>(
    (e) =>
      `❌ Email file [${e.path}] has no ${e.header} header. Pass a .txt file saved by the gmail Helper, which writes it.`,
  ),
  ParsedPostingSchemaError: logAndFail<ParsedPostingSchemaError>((e) =>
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
};

export { jobPostingsCsvErrorReports };
export default jobPostingEmailErrorReports;
