import { Array, Option, pipe } from "effect";
import chooseOption from "../choose-option.js";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import cardAbove from "../card-above.js";
import matchGroup from "../match-group.js";
import nextNonBlank from "../next-non-blank.js";
import type ParsedPosting from "../parsed-posting.js";
import splitAlternatives from "../split-alternatives.js";
import {
  PYTHON_SPACE,
  PYTHON_WHITESPACE,
  splitLines,
  strip,
} from "../python-strings.js";

/** A line that holds only a Dice posting URL in angle brackets */
const postingUrl = matchGroup(
  new RegExp(
    `^[ \\t]*<(?<url>https://www\\.dice\\.com/job-detail/[^>${PYTHON_WHITESPACE}]+)>${PYTHON_SPACE}*$`,
    "u",
  ),
  "url",
);

/**
 * Reads the Parsed postings of a Dice Job posting email: each line holding
 * only a posting URL gives one, whose title is the run of lines above it up to a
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
      Option.flatMap(postingUrl(line), (url) => {
        const titleLines = cardAbove(lines, index);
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
