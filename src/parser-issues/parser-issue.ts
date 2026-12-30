import { Array, Match } from "effect";
import type EmailFileName from "../helpers/email-file-name.js";
import type EmailFileReadError from "../job-posting-emails/email-file-read-error.js";
import type MissingEmailHeaderError from "../job-posting-emails/missing-email-header-error.js";
import type ParsedPostingSchemaError from "../job-posting-emails/parsed-posting-schema-error.js";
import { pythonRepr } from "../job-posting-emails/python-strings.js";
import { MAX_LISTED_VIOLATIONS } from "../job-posting-emails/validate-parsed-postings.js";
import type UnknownSenderError from "../job-posting-emails/unknown-sender-error.js";
import type UnsupportedEmailFileTypeError from "../job-posting-emails/unsupported-email-file-type-error.js";
import {
  extensionOrNone,
  senderOrMissing,
} from "../job-posting-emails/email-file-placeholders.js";

/** Why a Job posting email became a Parser issue, in job-tracking's words */
type ParserIssueKind =
  | "unrecognized email format"
  | "parser error"
  | "postings fail the schema"
  | "no postings found";

/** One Job posting email skipped, or parsed into no Parsed postings */
interface ParserIssue {
  /** Why the email became a Parser issue */
  readonly kind: ParserIssueKind;
  /** The email file's name, without its folder */
  readonly fileName: typeof EmailFileName.Type;
  /** What went wrong with the email */
  readonly detail: string;
}

/** The errors from parsing one Job posting email that make it a Parser issue */
type ParserIssueError =
  | UnsupportedEmailFileTypeError
  | UnknownSenderError
  | EmailFileReadError
  | MissingEmailHeaderError
  | ParsedPostingSchemaError;

/**
 * Turns the error that stopped one Job posting email from being parsed into
 * its Parser issue, with job-tracking's exact detail for an unrecognized email
 * format and the Helper's own for the other kinds
 *
 * @param fileName - The email file's name, without its folder
 * @param error - The error from parsing the email
 * @returns The Parser issue
 */
const parserIssueOf = (
  fileName: typeof EmailFileName.Type,
  error: ParserIssueError,
): ParserIssue => ({
  fileName,
  ...Match.valueTags(error, {
    UnsupportedEmailFileTypeError: ({ extension }) => ({
      kind: "unrecognized email format" as const,
      detail: `unsupported file type ${extensionOrNone(extension)}`,
    }),
    UnknownSenderError: ({ sender }) => ({
      kind: "unrecognized email format" as const,
      detail: `no parser for sender ${pythonRepr(senderOrMissing(sender))}`,
    }),
    EmailFileReadError: () => ({
      kind: "parser error" as const,
      detail: "could not read the email file as UTF-8 text",
    }),
    MissingEmailHeaderError: ({ header }) => ({
      kind: "parser error" as const,
      detail: `the email has Parsed postings but no ${header} header`,
    }),
    ParsedPostingSchemaError: ({ violations }) => ({
      kind: "postings fail the schema" as const,
      detail: Array.take(violations, MAX_LISTED_VIOLATIONS).join("; "),
    }),
  }),
});

/**
 * The Parser issue of a Job posting email from a recognized sender that has
 * no Parsed postings
 *
 * @param fileName - The email file's name, without its folder
 * @returns The Parser issue
 */
const noPostingsIssue = (fileName: typeof EmailFileName.Type): ParserIssue => ({
  kind: "no postings found",
  fileName,
  detail: "recognized sender, but nothing was parsed",
});

/**
 * Writes one Parser issue as its line of the issues report, without its
 * number
 *
 * @param issue - The Parser issue
 * @returns `<kind>: <file name>: <detail>`
 */
const formatParserIssue = ({ kind, fileName, detail }: ParserIssue) =>
  `${kind}: ${fileName}: ${detail}`;

/**
 * Writes the issues report as job-tracking does: `# Parser issues`, a blank
 * line, then one numbered line per Parser issue, each ending in a newline
 *
 * @param issues - The Parser issues, in the order they were found
 * @returns The contents of `issues.md`
 */
const formatParserIssues = (issues: readonly ParserIssue[]) =>
  `# Parser issues\n\n${issues
    .map(
      (issue, index) => `${String(index + 1)}. ${formatParserIssue(issue)}\n`,
    )
    .join("")}`;

export type { ParserIssue };
export {
  formatParserIssue,
  formatParserIssues,
  noPostingsIssue,
  parserIssueOf,
};
