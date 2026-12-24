import { Array, Option } from "effect";
import logAndFail from "./log-and-fail.js";
import type EmailFileReadError from "../../../job-posting-emails/email-file-read-error.js";
import type MissingEmailHeaderError from "../../../job-posting-emails/missing-email-header-error.js";
import type ParsedPostingSchemaError from "../../../job-posting-emails/parsed-posting-schema-error.js";
import type UnknownSenderError from "../../../job-posting-emails/unknown-sender-error.js";
import type UnsupportedEmailFileTypeError from "../../../job-posting-emails/unsupported-email-file-type-error.js";

/** The most schema violations listed after the error message */
const MAX_LISTED_VIOLATIONS = 10;

/**
 * The `catchTags` cases for the errors from parsing a Job posting email file,
 * shared by the Helpers that parse them so their messages can't drift apart
 */
const jobPostingEmailErrorReports = {
  EmailFileReadError: logAndFail<EmailFileReadError>(
    (e) =>
      `❌ Could not read email file [${e.path}]. Make sure the file exists and is readable.`,
  ),
  UnsupportedEmailFileTypeError: logAndFail<UnsupportedEmailFileTypeError>(
    (e) =>
      `❌ Email file [${e.path}] has the unsupported file type ${e.extension || "(none)"}. Pass a .txt or .html file saved by the gmail Helper.`,
  ),
  UnknownSenderError: logAndFail<UnknownSenderError>(
    (e) =>
      `❌ No parser handles the sender ${Option.getOrElse(e.sender, () => "(missing)")} of email file [${e.path}]. Pass a Job posting email from a supported job site.`,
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

export default jobPostingEmailErrorReports;
