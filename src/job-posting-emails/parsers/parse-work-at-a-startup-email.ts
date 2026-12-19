import { Array, Option, Order, pipe } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import type ParsedPosting from "../parsed-posting.js";
import { splitLines, strip, WORD_END } from "../python-strings.js";
import cardAbove from "../card-above.js";
import matchGroup from "../match-group.js";
import salaryAmounts from "../salary-amount.js";

// Every pattern carries the `u` flag, with `\p{Nd}` for Python's Unicode `\d`

/** The line that ends a posting card with its URL */
const postingUrl = matchGroup(
  /^[ \t]*(?<url>https:\/\/www\.workatastartup\.com\/jobs\/\p{Nd}+\S*)\s*$/u,
  "url",
);

/** A YC batch such as `(W22)` at the end of a company name */
const batch = /\s*\([SWFX]\p{Nd}{2}\)\s*$/u;

/** A `(remote)` label at the end of a title, in any case */
const remoteLabel = /\s*\(remote\)\s*$/iu;

/**
 * The pay before the ` / ` that separates it from the equity, and `monthly`
 * when the pay is monthly
 */
const payLine = new RegExp(
  String.raw`^(?<pay>[^/]*?)\s*\/\s*(?<period>monthly${WORD_END})?`,
  "u",
);

/**
 * Whether a pay is hourly: its largest amount is under 1,000 and it has no
 * K or M anywhere
 *
 * @param pay - The pay, such as `$220 - $285`
 * @returns Whether the pay is hourly
 */
const isHourly = (pay: string) =>
  !/[KkMm]/u.test(pay) &&
  pipe(
    salaryAmounts(pay),
    Array.map(({ value }) => value),
    Array.match({
      onEmpty: () => false,
      onNonEmpty: (amounts) => Array.max(amounts, Order.Number) < 1000,
    }),
  );

/**
 * Takes the salary of a posting card's pay line, such as `$220 - $285 / 0.10%`
 *
 * @param line - The posting card's pay line
 * @returns The pay, with `/hr` added when it is hourly, or none when it is
 * missing, monthly or not in dollars
 */
const salaryOf = (line: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(payLine.exec(strip(line))?.groups),
    Option.filter(({ period }) => period === undefined),
    Option.flatMap(({ pay }) => Option.fromNullishOr(pay)),
    Option.filter((pay) => pay.startsWith("$")),
    Option.map((pay) => (isHourly(pay) ? `${pay}/hr` : pay)),
  );

/**
 * Reads the Parsed postings of a YC Work at a Startup Job posting email: each
 * posting URL line ends a posting card, the block of lines above it up to a blank
 * line, whose lines are the title, the company with its batch, a tagline,
 * optionally the skills, then the pay and equity
 *
 * @param body - The email's body
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseWorkAtAStartupEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] => {
  const lines = splitLines(body);

  return Array.getSomes(
    Array.map(lines, (line, index) =>
      Option.flatMap(postingUrl(line), (url) => {
        const card = cardAbove(lines, index);

        return Option.all({
          title: Array.get(card, 0),
          company: Array.get(card, 1),
          last: Array.last(card),
        }).pipe(
          Option.map(({ title, company, last }) => {
            const remote = Option.liftPredicate("Remote", () =>
              remoteLabel.test(title),
            );

            return buildParsedPosting(context, {
              title,
              url,
              company: company.replace(batch, ""),
              location: remote,
              workplace: remote,
              salary:
                last.includes(" / ") || last.endsWith("/")
                  ? salaryOf(last)
                  : Option.none(),
            });
          }),
        );
      }),
    ),
  );
};

export default parseWorkAtAStartupEmail;
