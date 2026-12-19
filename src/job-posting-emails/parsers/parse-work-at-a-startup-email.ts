import { Array, Option, pipe } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import type ParsedPosting from "../parsed-posting.js";
import { splitLines, strip } from "../python-strings.js";
import matchGroup from "../match-group.js";

// Every pattern carries the `u` flag, with `\p{Nd}` for Python's Unicode `\d`

/** The line that ends a job card with its URL */
const jobUrl = matchGroup(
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
const payLine = /^(?<pay>[^/]*?)\s*\/\s*(?<period>monthly(?![\p{L}\p{N}_]))?/u;

/** Each amount of a pay, such as `1,000` or `1.5` */
const amount = /\$?([\p{Nd},]+(?:\.\p{Nd}+)?)[KkMm]?/gu;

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
    Array.fromIterable(pay.matchAll(amount)),
    Array.map((match) => Number(match[1]?.replaceAll(",", ""))),
    Array.match({
      onEmpty: () => false,
      onNonEmpty: (amounts) => Math.max(...amounts) < 1000,
    }),
  );

/**
 * Takes the salary of a job card's pay line, such as `$220 - $285 / 0.10%`
 *
 * @param line - The job card's pay line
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
 * job URL line ends a job card, the block of lines above it up to a blank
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
      Option.flatMap(jobUrl(line), (url) => {
        const card = pipe(
          Array.take(lines, index),
          Array.reverse,
          Array.map(strip),
          Array.takeWhile((cardLine) => cardLine !== ""),
          Array.reverse,
        );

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
