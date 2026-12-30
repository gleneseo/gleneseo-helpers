import { Array, Effect, Option, Path } from "effect";
import parseJobPostingEmailFile from "./parse-job-posting-email-file.js";
import type { ParsedEmail } from "./parse-job-posting-email.js";
import type ParsedPosting from "./parsed-posting.js";
import type ParsingRules from "./parsing-rules.js";
import EmailFileName from "../helpers/email-file-name.js";
import type FilePath from "../helpers/file-path.js";
import {
  noPostingsIssue,
  type ParserIssue,
  parserIssueOf,
} from "../parser-issues/parser-issue.js";

/** What parsing one Job posting email gave */
interface ParsedEmailFile {
  /** The path of the email file */
  readonly path: typeof FilePath.Type;
  /** Its Parser issue, when it was skipped or has no Parsed postings */
  readonly issue: Option.Option<ParserIssue>;
  /** What was parsed from it, unless it was skipped */
  readonly parsedEmail: Option.Option<ParsedEmail>;
}

/** The Parsed postings and Parser issues of every Job posting email */
interface ParsedEmailFiles {
  /** Every Parsed posting, combined in email order */
  readonly postings: readonly ParsedPosting[];
  /** Every Parser issue, in email order */
  readonly issues: readonly ParserIssue[];
}

/**
 * Parses each Job posting email in turn, as job-tracking does, so one email
 * never stops the others: an email that fails to parse, is not valid UTF-8 or
 * whose Parsed postings break the Parsed posting schema is skipped and becomes
 * a Parser issue, and one with no Parsed postings becomes a Parser issue but
 * still counts
 *
 * @param emailPaths - The paths of the email files, in the order to parse them
 * @param rules - The parts of the Preferences file that set the flags
 * @param companyNames - The names in the `Company` column of the Job postings CSV
 * @param onParsed - Runs after each email is parsed, as soon as it is, with
 * what it gave
 * @returns An effect that resolves to the combined Parsed postings and every
 * Parser issue; it never fails
 */
const parseEmailFiles = Effect.fn("parse-email-files")(function* (
  emailPaths: readonly (typeof FilePath.Type)[],
  rules: ParsingRules,
  companyNames: readonly string[],
  onParsed: (file: ParsedEmailFile) => Effect.Effect<void>,
) {
  const path = yield* Path.Path;

  const files = yield* Effect.forEach(emailPaths, (emailPath) => {
    const fileName = EmailFileName.make(path.basename(emailPath));
    return parseJobPostingEmailFile(emailPath, rules, companyNames, {
      strictUtf8: true,
    }).pipe(
      Effect.match({
        onFailure: (error): ParsedEmailFile => ({
          path: emailPath,
          issue: Option.some(parserIssueOf(fileName, error)),
          parsedEmail: Option.none(),
        }),
        onSuccess: (parsedEmail): ParsedEmailFile => ({
          path: emailPath,
          issue: Option.liftPredicate(
            noPostingsIssue(fileName),
            () => parsedEmail.postings.length === 0,
          ),
          parsedEmail: Option.some(parsedEmail),
        }),
      }),
      Effect.tap(onParsed),
    );
  });

  // An email with no Parsed postings is a Parser issue that still counts, so
  // both lists are collected from every email rather than split apart
  return {
    postings: Array.flatMap(files, ({ parsedEmail }) =>
      Option.match(parsedEmail, {
        onNone: () => [],
        onSome: ({ postings }) => postings,
      }),
    ),
    issues: Array.getSomes(Array.map(files, ({ issue }) => issue)),
  } satisfies ParsedEmailFiles;
});

export type { ParsedEmailFile };
export default parseEmailFiles;
