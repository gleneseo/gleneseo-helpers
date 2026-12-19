import { Array, Option, pipe, String } from "effect";
import chooseOption from "../choose-option.js";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import matchGroup from "../match-group.js";
import type ParsedPosting from "../parsed-posting.js";
import { PYTHON_WHITESPACE, splitLines, strip } from "../python-strings.js";

/** A line that holds only a Dice job URL in angle brackets */
const jobUrl = matchGroup(
  new RegExp(
    `^[ \\t]*<(?<url>https://www\\.dice\\.com/job-detail/[^>${PYTHON_WHITESPACE}]+)>[${PYTHON_WHITESPACE}]*$`,
    "u",
  ),
  "url",
);

/** The `or` or `and` between the alternatives of a location */
const alternativeSeparator = new RegExp(
  `[${PYTHON_WHITESPACE}]+(?:or|and)[${PYTHON_WHITESPACE}]+`,
  "iu",
);

/**
 * Splits a location listing alternatives (e.g. `Remote or Washington, USA`)
 * into its options
 *
 * @param location - The location
 * @returns The options, in the order the location lists them
 */
const splitAlternatives = (location: string) =>
  String.split(location, alternativeSeparator);

/**
 * The index of the first line from a start index that isn't blank
 *
 * @param lines - The email's lines
 * @param start - The index to search from
 * @returns The index, or none when every line from there is blank
 */
const nextNonBlank = (lines: readonly string[], start: number) =>
  Array.findFirstIndex(
    Array.drop(lines, start),
    (line) => strip(line) !== "",
  ).pipe(Option.map((index) => start + index));

/**
 * Reads the Parsed postings of a Dice Job posting email: each line holding
 * only a job URL gives one, whose title is the run of lines above it up to a
 * blank line, and whose company and location are the next two lines that
 * aren't blank. A location starting with `Posted` counts as no location.
 *
 * @param body - The email's body
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseDiceEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] => {
  const lines = splitLines(body);

  return Array.getSomes(
    Array.map(lines, (line, index) =>
      Option.flatMap(jobUrl(line), (url) => {
        const titleLines = pipe(
          Array.take(lines, index),
          Array.map(strip),
          Array.reverse,
          Array.takeWhile((above) => above !== ""),
          Array.reverse,
        );
        const companyIndex = nextNonBlank(lines, index + 1);
        const location = pipe(
          companyIndex,
          Option.flatMap((company) => nextNonBlank(lines, company + 1)),
          Option.flatMap((at) => Array.get(lines, at)),
          Option.map(strip),
          Option.filter((text) => !text.startsWith("Posted")),
        );

        const chosen = chooseOption(
          Option.match(location, {
            onNone: () => [{ location, workplace: Option.none() }],
            onSome: (text) =>
              Array.map(splitAlternatives(text), (part) => ({
                location: Option.some(part),
                workplace: Option.none(),
              })),
          }),
        );

        return pipe(
          Option.liftPredicate(titleLines, Array.isReadonlyArrayNonEmpty),
          Option.zipWith(
            Option.flatMap(companyIndex, (at) => Array.get(lines, at)),
            (title, company) =>
              buildParsedPosting(context, {
                title: Array.join(title, " "),
                url,
                company: strip(company),
                ...chosen,
                salary: Option.none(),
              }),
          ),
        );
      }),
    ),
  );
};

export default parseDiceEmail;
