import { Array, Option, pipe } from "effect";
import type { EmailParts } from "./email-parts.js";
import { PYTHON_WHITESPACE } from "./python-strings.js";

/**
 * An HTML email split after its leading run of comments, which follow an
 * optional byte order mark and hold the headers the gmail Helper writes
 */
const leadingComments = new RegExp(
  `^(\\ufeff?(?:[${PYTHON_WHITESPACE}]*<!--.*?-->)*).*$`,
  "su",
);

/** The gmail message ID the gmail Helper puts before a file name's subject */
const gmailMessageIdPrefix = /^[0-9a-f]+ - /u;

/**
 * The value of a `<!-- Name: value -->` comment in the leading comments, with
 * the hyphen separation the gmail Helper writes undone. The first such
 * comment wins, and an empty value counts as none.
 *
 * @param head - The leading comments
 * @param name - The header's name, matched with its case
 * @returns The header's value, or none
 */
const htmlHeader = (head: string, name: string) =>
  pipe(
    Option.fromNullishOr(
      new RegExp(
        `<!--[${PYTHON_WHITESPACE}]*${name}:[${PYTHON_WHITESPACE}]*([^\\n]*?)[${PYTHON_WHITESPACE}]*-->`,
        "u",
      ).exec(head),
    ),
    Option.flatMap((match) => Array.get(match, 1)),
    Option.map((value) => value.replace(/- (?=-)/gu, "-")),
    Option.filter((value) => value !== ""),
  );

/**
 * Reads an `.html` Job posting email, whose headers are the leading
 * `<!-- Name: value -->` comments the gmail Helper writes. Comments inside
 * the email's own HTML are not headers. The whole file is the body.
 *
 * @param text - The email file's contents
 * @param fileName - The email file's name without its extension, whose
 * subject part stands in for a missing `Subject` comment
 * @param now - The current time as an ISO string, which stands in for a
 * missing `Received` comment
 * @returns The headers and the body
 */
const readHtmlEmail = (
  text: string,
  fileName: string,
  now: string,
): EmailParts => {
  const head = text.replace(leadingComments, "$1");
  const header = (name: string) => htmlHeader(head, name);

  return {
    headers: new Map([
      [
        "subject",
        Option.getOrElse(header("Subject"), () =>
          fileName.replace(gmailMessageIdPrefix, ""),
        ),
      ],
      ["received", Option.getOrElse(header("Received"), () => now)],
      ...Option.match(header("From"), {
        onNone: () => [],
        onSome: (from) => [["from", from] as const],
      }),
    ]),
    body: text,
  };
};

export default readHtmlEmail;
