import { Array, Option, pipe } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import type ParsedPosting from "../parsed-posting.js";
import { PYTHON_WHITESPACE, splitLines, strip } from "../python-strings.js";
import matchGroup from "../match-group.js";
import salaryLine from "../salary-line.js";

// Every pattern carries the `u` flag, with `\p{Nd}` for Python's Unicode `\d`

/** The separator line between job cards */
const cardSeparator = new RegExp(`^-{20,}[${PYTHON_WHITESPACE}]*$`, "mu");

/** The line that ends a job card with its URL */
const viewJobUrl = matchGroup(/^View job:\s*(?<url>https:\/\/\S+)\s*$/u, "url");

/**
 * Lines that are not part of a job card: the `Your job alert for` header, the
 * count line under it since 2026-11 (such as
 * `30+ new jobs match your preferences.`), and the greeting, "is hiring" and "Jobs similar to" intro
 * lines of the newer emails
 */
const header = new RegExp(
  [
    "^(?:Your job alert.*",
    String.raw`|\p{Nd}+\+? new jobs? match(?:es)? your preferences\.?`,
    "|Hi [^,]+,",
    String.raw`|.+ is hiring for an? .+ role\. This is based on your alert for .*`,
    String.raw`|Jobs similar to .+ https?:\/\/\S+)$`,
  ].join(""),
  "u",
);

/** A `(Remote)`, `(Hybrid)` or `(On-site)` label at the end of a location */
const workplaceLabel = matchGroup(
  /\((?<label>Remote|Hybrid|On[- ]?site)\)\s*$/iu,
  "label",
);

/**
 * Reads the Parsed postings of a LinkedIn Job posting email: each block
 * between separator lines that ends with a `View job:` line is a job card,
 * whose lines are the title, the company, then optionally the location and
 * the salary
 *
 * @param body - The email's body
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseLinkedInEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] =>
  Array.getSomes(
    Array.map(body.split(cardSeparator), (block) => {
      const lines = pipe(
        splitLines(block),
        Array.map(strip),
        Array.filter((line) => line !== ""),
      );

      return pipe(
        Array.findFirst(lines, (line, view) =>
          Option.map(viewJobUrl(line), (url) => ({ url, view })),
        ),
        Option.flatMap(({ url, view }) => {
          const card = Array.filter(
            Array.take(lines, view),
            (line) => !header.test(line),
          );
          const location = Array.get(card, 2);

          return Option.all({
            title: Array.get(card, 0),
            company: Array.get(card, 1),
          }).pipe(
            Option.map(({ title, company }) =>
              buildParsedPosting(context, {
                title,
                url,
                company,
                location,
                workplace: Option.flatMap(location, workplaceLabel),
                salary: Array.findFirst(Array.drop(card, 3), salaryLine),
              }),
            ),
          );
        }),
      );
    }),
  );

export default parseLinkedInEmail;
