import { Array, DateTime, Effect, Option, pipe, Record, String } from "effect";
import type FilePath from "../helpers/file-path.js";
import type { EmailParts } from "./email-parts.js";
import matchGroup from "./match-group.js";
import MissingEmailHeaderError from "./missing-email-header-error.js";
import makeIsBlacklisted from "./make-is-blacklisted.js";
import type ParsedPosting from "./parsed-posting.js";
import type ParsingRules from "./parsing-rules.js";
import readHtmlEmail from "./read-html-email.js";
import {
  BUILT_IN_DOMAIN,
  countJobLinks,
} from "./parsers/parse-built-in-email.js";
import readTextEmail from "./read-text-email.js";
import senderParsers from "./sender-parsers.js";
import UnknownSenderError from "./unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "./unsupported-email-file-type-error.js";

/** The email file a reader splits, and the time it is read at */
interface EmailFile {
  /** The email file's contents */
  readonly text: string;
  /** The email file's name without its extension */
  readonly fileName: string;
  /** The current time as an ISO string */
  readonly now: string;
}

/**
 * How each supported file type is split into headers and body, keyed by its
 * extension
 */
const emailReaders: Readonly<Record<string, (file: EmailFile) => EmailParts>> =
  {
    ".txt": ({ text }) => readTextEmail(text),
    ".html": ({ text, fileName, now }) => readHtmlEmail(text, fileName, now),
  };

/**
 * The extension of a file name with its dot (e.g. `.txt`), as Python's
 * `Path.suffix` gives it: none for a name starting with its only dot or
 * ending with a dot. Node's `path.extname`, behind Effect's `Path`, gives `.`
 * for a name ending with a dot, so it doesn't fit.
 */
const extensionOf = matchGroup(/^[^]+(?<extension>\.[^.]+)$/u, "extension");

/** An email file's supported type, as {@link checkEmailFileType} finds it */
interface EmailFileType {
  /** The email file's name without its folder and extension */
  readonly fileName: string;
  /** The email file's extension, `.txt` or `.html` */
  readonly extension: string;
  /** How the email file is split into headers and body */
  readonly readEmail: (file: EmailFile) => EmailParts;
}

/**
 * Checks that an email file's extension is a supported one, `.txt` or
 * `.html`, before anything reads the file, as job-tracking does
 *
 * @param path - The path of the email file
 * @returns An effect that resolves to the file's type, or fails with
 * {@link UnsupportedEmailFileTypeError} when the file is neither `.txt` nor
 * `.html`
 */
const checkEmailFileType = (
  path: typeof FilePath.Type,
): Effect.Effect<EmailFileType, UnsupportedEmailFileTypeError> => {
  const name = Array.lastNonEmpty(String.split(path, "/"));
  const extension = Option.getOrElse(extensionOf(name), () => "");

  return Record.get(emailReaders, extension).pipe(
    Effect.fromOption,
    Effect.mapBoth({
      onFailure: () => new UnsupportedEmailFileTypeError({ path, extension }),
      onSuccess: (readEmail) => ({
        fileName: String.takeLeft(name, name.length - extension.length),
        extension,
        readEmail,
      }),
    }),
  );
};

/** What {@link parseJobPostingEmail} reads from one Job posting email */
interface ParsedEmail {
  /** The Parsed postings, in the order they occur in the email */
  readonly postings: readonly ParsedPosting[];
  /**
   * The number of Job links in the email, only when it went to the Built In
   * parser
   */
  readonly jobLinks: Option.Option<number>;
}

/**
 * Parses one Job posting email into its Parsed postings, routing it to its
 * sender's parser by the email's `From` header, or for an `.html` email
 * without one, to the Built In parser when it has Built In links. Does no
 * I/O; an `.html` email without a `Received` comment takes the current time
 * from the `Clock`.
 *
 * @param path - The path of the email file, whose extension says how its
 * headers are read, and whose name stands in for a missing subject
 * @param text - The email file's contents
 * @param rules - The parts of the Preferences file that set the flags
 * @param companyNames - The names in the `Company` column of the Job postings CSV
 * @returns An effect that resolves to the Parsed postings, with the number of
 * Job links of an email that went to the Built In parser, or fails with
 * {@link UnsupportedEmailFileTypeError} when the file is neither `.txt` nor
 * `.html`, {@link UnknownSenderError} when no parser handles its sender, or
 * {@link MissingEmailHeaderError} when a `.txt` email with Parsed postings
 * has no `Subject` or `Received` header
 */
const parseJobPostingEmail: (
  path: typeof FilePath.Type,
  text: string,
  rules: ParsingRules,
  companyNames: readonly string[],
) => Effect.Effect<
  ParsedEmail,
  UnsupportedEmailFileTypeError | UnknownSenderError | MissingEmailHeaderError
> = Effect.fn("parse-job-posting-email")(
  function* (path, text, rules, companyNames) {
    const { fileName, extension, readEmail } = yield* checkEmailFileType(path);

    const { headers, body } = readEmail({
      // Python reads text files with universal newlines, so every line ending
      // becomes `\n` before the email is split
      text: text.replace(/\r\n?/gu, "\n"),
      fileName,
      now: DateTime.formatIso(yield* DateTime.now),
    });
    const header = (key: string) => Option.fromNullishOr(headers.get(key));
    const sender = header("from");
    // An HTML email without a `From` comment is still recognized by its
    // Built In links
    const routedSender = Option.orElse(sender, () =>
      Option.liftPredicate(
        BUILT_IN_DOMAIN,
        () => extension === ".html" && body.includes(BUILT_IN_DOMAIN),
      ),
    );

    const [domain, parse] = yield* pipe(
      Record.toEntries(senderParsers),
      Array.findFirst(([key]) =>
        Option.exists(routedSender, (from) => from.toLowerCase().includes(key)),
      ),
      Effect.fromOption,
      Effect.mapError(() => new UnknownSenderError({ path, sender })),
    );
    const postings = parse(body, {
      subject: Option.getOrElse(header("subject"), () => ""),
      receivedAt: Option.getOrElse(header("received"), () => ""),
      rules,
      isBlacklisted: makeIsBlacklisted(rules, companyNames),
    });
    const requireHeader = (name: string) =>
      Effect.fromOption(header(name.toLowerCase())).pipe(
        Effect.mapError(
          () => new MissingEmailHeaderError({ path, header: name }),
        ),
      );

    const result: ParsedEmail = {
      postings,
      // Only Built In postings are checked against their links, counted apart
      // from the parsing so that whatever drops a posting can't drop its link
      jobLinks: Option.liftPredicate(
        domain,
        (key) => key === BUILT_IN_DOMAIN,
      ).pipe(Option.map(() => countJobLinks(body))),
    };
    // Like job-tracking, only an email with Parsed postings needs a subject
    // and a received time (an `.html` email always has both), so the empty
    // fallbacks above never reach the result
    return yield* Array.match(postings, {
      onEmpty: () => Effect.succeed(result),
      onNonEmpty: () =>
        Effect.as(
          Effect.all([requireHeader("Subject"), requireHeader("Received")]),
          result,
        ),
    });
  },
);

export type { ParsedEmail };
export { checkEmailFileType };
export default parseJobPostingEmail;
