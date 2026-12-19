import { Array, Effect, Option, pipe, Record } from "effect";
import type FilePath from "../helpers/file-path.js";
import type { EmailParts } from "./email-parts.js";
import makeIsBlacklisted from "./make-is-blacklisted.js";
import type ParsedPosting from "./parsed-posting.js";
import type ParsingRules from "./parsing-rules.js";
import readTextEmail from "./read-text-email.js";
import senderParsers from "./sender-parsers.js";
import UnknownSenderError from "./unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "./unsupported-email-file-type-error.js";

/**
 * How each supported file type is split into headers and body, keyed by its
 * extension. An `.html` email's headers are not read yet, so its sender is
 * always unknown.
 */
const emailReaders: Readonly<Record<string, (text: string) => EmailParts>> = {
  ".txt": readTextEmail,
  ".html": (text) => ({ headers: new Map(), body: text }),
};

/**
 * The extension of a path's last segment, as Python's `Path.suffix` gives it
 *
 * @param path - The path
 * @returns The extension with its dot (e.g. `.txt`), or an empty string when
 * the last segment has none
 */
const extensionOf = (path: string) => {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 || dot === name.length - 1 ? "" : name.slice(dot);
};

/**
 * Parses one Job posting email into its Parsed postings, routing it to its
 * sender's parser by the email's `From` header. Does no I/O.
 *
 * @param path - The path of the email file, whose extension says how its
 * headers are read
 * @param text - The email file's contents
 * @param rules - The parts of the Preferences file that set the flags
 * @param companyNames - The names in the Company names file
 * @returns An effect that resolves to the Parsed postings, in the order they
 * occur in the email, or fails with {@link UnsupportedEmailFileTypeError}
 * when the file is neither `.txt` nor `.html`, or {@link UnknownSenderError}
 * when no parser handles its sender
 */
const parseJobPostingEmail: (
  path: typeof FilePath.Type,
  text: string,
  rules: ParsingRules,
  companyNames: readonly string[],
) => Effect.Effect<
  readonly ParsedPosting[],
  UnsupportedEmailFileTypeError | UnknownSenderError
> = Effect.fn("parse-job-posting-email")(
  function* (path, text, rules, companyNames) {
    const extension = extensionOf(path);

    const readEmail = yield* Record.get(emailReaders, extension).pipe(
      Effect.fromOption,
      Effect.mapError(
        () => new UnsupportedEmailFileTypeError({ path, extension }),
      ),
    );

    // Python reads text files with universal newlines, so every line ending
    // becomes `\n` before the email is split
    const { headers, body } = readEmail(text.replace(/\r\n?/gu, "\n"));
    const header = (name: string) => Option.fromNullishOr(headers.get(name));
    const sender = header("from");

    const parse = yield* pipe(
      Record.toEntries(senderParsers),
      Array.findFirst(([domain]) =>
        Option.exists(sender, (from) => from.toLowerCase().includes(domain)),
      ),
      Option.map(([, parser]) => parser),
      Effect.fromOption,
      Effect.mapError(() => new UnknownSenderError({ path, sender })),
    );

    return parse(body, {
      subject: Option.getOrElse(header("subject"), () => ""),
      receivedAt: Option.getOrElse(header("received"), () => ""),
      rules,
      isBlacklisted: makeIsBlacklisted(rules, companyNames),
    });
  },
);

export default parseJobPostingEmail;
