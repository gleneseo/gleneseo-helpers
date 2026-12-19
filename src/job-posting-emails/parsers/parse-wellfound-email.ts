import { Array, Option, pipe, String } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import chooseOption from "../choose-option.js";
import matchGroup from "../match-group.js";
import nextNonBlank from "../next-non-blank.js";
import type ParsedPosting from "../parsed-posting.js";
import splitAlternatives from "../split-alternatives.js";
import {
  PYTHON_SPACE,
  PYTHON_WHITESPACE,
  splitLines,
  strip,
  WORD_END,
} from "../python-strings.js";
import workplaceFlag from "../workplace-flag.js";

// Python's `\d` is Unicode-aware, while JavaScript's only knows ASCII, so the
// digits are spelled out as `\p{Nd}`

/**
 * A company line, `Company / 11-50 Employees`, possibly with the title before
 * the company and the salary and location after it
 */
const companyLine = new RegExp(
  `^[ \\t]*(?<head>[^${PYTHON_WHITESPACE}].*?)[ \\t]+/[ \\t]*(?:[\\p{Nd},+-]+[ \\t]+)?Employees${WORD_END}(?<rest>.*)$`,
  "u",
);

/** A line starting with a Wellfound posting URL in angle brackets */
const postingUrl = matchGroup(
  new RegExp(
    `^${PYTHON_SPACE}*<(?<url>https://wellfound\\.com/(?:jobs|job_ads)[^>${PYTHON_WHITESPACE}]*)>`,
    "u",
  ),
  "url",
);

/**
 * The line above a posting URL: `Learn more` in older emails, `View job` (or
 * `Promoted View job` for an ad) since 2026-12
 */
const postingLinkLine = new RegExp(
  `^${PYTHON_SPACE}*(?<promoted>Promoted${PYTHON_SPACE}+)?(?<link>Learn more|View job)${WORD_END}`,
  "iu",
);

/** The text of an email whose search only finds remote postings */
const remoteOnlySearch = new RegExp(
  `job alerts for:${PYTHON_SPACE}*Remote Only`,
  "iu",
);

/** The run of whitespace between an inline title and its company */
const titleGap = new RegExp(`${PYTHON_SPACE}{2,}`, "u");

/** A posting link of the email */
interface WellfoundPostingLink {
  /** The index of the `Learn more` or `View job` line above the URL */
  readonly index: number;
  /** The posting's URL */
  readonly url: string;
  /** Whether the posting is an ad, which says nothing about the search */
  readonly promoted: boolean;
}

/**
 * Reads the posting links of the email: each `Learn more` or `View job` line
 * whose next line that isn't blank starts with a posting URL
 *
 * @param lines - The email's lines
 * @returns The posting links, in the order they occur in the email
 */
const readPostingLinks = (
  lines: readonly string[],
): readonly WellfoundPostingLink[] =>
  Array.getSomes(
    Array.map(lines, (line, index) =>
      Option.flatMap(matchGroup(postingLinkLine, "link")(line), () =>
        pipe(
          nextNonBlank(lines, index + 1),
          Option.flatMap((below) => Array.get(lines, below)),
          Option.flatMap(postingUrl),
          Option.map((url) => ({
            index,
            url,
            promoted: Option.isSome(
              matchGroup(postingLinkLine, "promoted")(line),
            ),
          })),
        ),
      ),
    ),
  );

/**
 * Splits the workplace labels off the start of a location:
 * `Onsite or remote, New York` gives `New York` and the labels `Onsite` and
 * `remote`. A location that is only labels, like `In office`, keeps its text. One that
 * doesn't start with workplace labels comes back unchanged, with no labels.
 *
 * @param location - The location
 * @returns The location left and the labels split off
 */
const splitWorkplaceLabels = (
  location: Option.Option<string>,
): readonly [Option.Option<string>, readonly string[]] => {
  const text = Option.getOrElse(location, () => "");
  const comma = text.indexOf(",");
  const head = comma === -1 ? text : text.slice(0, comma);
  const rest = comma === -1 ? "" : strip(text.slice(comma + 1));
  const labels = Array.map(splitAlternatives(head), strip);

  return Array.every(labels, (label) =>
    Option.isSome(workplaceFlag(Option.some(label), Option.none())),
  )
    ? [rest === "" ? location : Option.some(rest), labels]
    : [location, []];
};

/**
 * Reads the title and company of a company line's head: inline as
 * `Title  Company`, with two or more spaces between them, otherwise the company alone
 * with the title on the nearest line above that is neither blank nor a
 * `<link>`
 *
 * @param lines - The email's lines
 * @param index - The index of the company line
 * @param head - The company line's text before `/ N Employees`, stripped
 * @returns The title and company, or none when no line above gives a title
 */
const readTitleAndCompany = (
  lines: readonly string[],
  index: number,
  head: string,
): Option.Option<{ readonly title: string; readonly company: string }> =>
  Option.match(Option.fromNullishOr(titleGap.exec(head)), {
    onSome: (gap) =>
      Option.some({
        title: head.slice(0, gap.index),
        company: head.slice(gap.index + gap[0].length),
      }),
    onNone: () =>
      pipe(
        Array.take(lines, index),
        Array.map(strip),
        Array.findLast((above) => above !== "" && !above.startsWith("<")),
        Option.map((title) => ({ title, company: head })),
      ),
  });

/**
 * Reads the Parsed postings of a Wellfound Job posting email: each company
 * line gives one, with the next posting link below it. The salary and location
 * follow the company, separated by `|`. Workplace labels at the start of the
 * location set the workplace flag; without them, a posting in a `Remote Only`
 * search is remote unless it is promoted.
 *
 * @param body - The email's body
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseWellfoundEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] => {
  const lines = splitLines(body);
  const remoteOnly = remoteOnlySearch.test(body);
  const links = readPostingLinks(lines);

  return Array.getSomes(
    Array.map(lines, (line, index) =>
      Option.gen(function* () {
        const head = yield* matchGroup(companyLine, "head")(line);
        const rest = yield* matchGroup(companyLine, "rest")(line);
        const link = yield* Array.findFirst(
          links,
          (candidate) => candidate.index > index,
        );
        const { title, company } = yield* readTitleAndCompany(
          lines,
          index,
          strip(head),
        );

        const following = pipe(
          Array.drop(lines, index + 1),
          Array.map(strip),
          Array.filter((text) => text !== ""),
          Array.take(3),
        );
        const parts = Array.map(
          String.split(Array.join([strip(rest), ...following], " "), "|"),
          strip,
        );
        const salary = Option.filter(Array.get(parts, 0), (part) =>
          part.startsWith("$"),
        );
        const [location, labels] = splitWorkplaceLabels(
          Option.filter(Array.get(parts, 1), (part) => part !== ""),
        );
        const workplaces = Array.match(labels, {
          onEmpty: () =>
            Array.of(
              remoteOnly && !link.promoted
                ? Option.some("Remote")
                : Option.none<string>(),
            ),
          onNonEmpty: Array.map(Option.some),
        });

        return buildParsedPosting(context, {
          title,
          url: link.url,
          company,
          ...chooseOption(
            Array.map(workplaces, (workplace) => ({ location, workplace })),
          ),
          salary,
        });
      }),
    ),
  );
};

export default parseWellfoundEmail;
