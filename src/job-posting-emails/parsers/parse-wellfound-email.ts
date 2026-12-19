import { Array, Option, pipe, String } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import chooseOption from "../choose-option.js";
import matchGroup from "../match-group.js";
import type ParsedPosting from "../parsed-posting.js";
import { PYTHON_WHITESPACE, splitLines, strip } from "../python-strings.js";
import workplaceFlag from "../workplace-flag.js";

const space = `[${PYTHON_WHITESPACE}]`;

// Python's `\b` and `\d` are Unicode-aware, while JavaScript's only know ASCII,
// so the word boundaries and digits are spelled out
const wordEnd = "(?![\\p{L}\\p{N}_])";

/**
 * A company line, `Company / 11-50 Employees`, possibly with the title before
 * the company and the salary and location after it
 */
const companyLine = new RegExp(
  `^[ \\t]*(?<head>[^${PYTHON_WHITESPACE}].*?)[ \\t]+/[ \\t]*(?:[\\p{Nd},+-]+[ \\t]+)?Employees${wordEnd}(?<rest>.*)$`,
  "u",
);

/** A line starting with a Wellfound job URL in angle brackets */
const jobUrl = matchGroup(
  new RegExp(
    `^${space}*<(?<url>https://wellfound\\.com/(?:jobs|job_ads)[^>${PYTHON_WHITESPACE}]*)>`,
    "u",
  ),
  "url",
);

/**
 * The line above a job URL: `Learn more` in older emails, `View job` (or
 * `Promoted View job` for an ad) since 2026-12
 */
const jobLink = new RegExp(
  `^${space}*(?<promoted>Promoted${space}+)?(?<link>Learn more|View job)${wordEnd}`,
  "iu",
);

/** The text of an email whose alert only finds remote postings */
const remoteOnlyAlert = new RegExp(`job alerts for:${space}*Remote Only`, "iu");

/** The run of whitespace between an inline title and its company */
const titleGap = new RegExp(`${space}{2,}`, "u");

/** The `or` or `and` between the alternatives of a location */
const alternativeSeparator = new RegExp(`${space}+(?:or|and)${space}+`, "iu");

/** A job link of the email */
interface JobLink {
  /** The index of the `Learn more` or `View job` line above the URL */
  readonly index: number;
  /** The job's URL */
  readonly url: string;
  /** Whether the job is an ad, which says nothing about the alert */
  readonly promoted: boolean;
}

/**
 * Reads the job links of the email: each `Learn more` or `View job` line
 * whose next line that isn't blank starts with a job URL
 *
 * @param lines - The email's lines
 * @returns The job links, in the order they occur in the email
 */
const readJobLinks = (lines: readonly string[]): readonly JobLink[] =>
  Array.getSomes(
    Array.map(lines, (line, index) =>
      Option.flatMap(matchGroup(jobLink, "link")(line), () =>
        pipe(
          Array.drop(lines, index + 1),
          Array.findFirst((below) => strip(below) !== ""),
          Option.flatMap(jobUrl),
          Option.map((url) => ({
            index,
            url,
            promoted: Option.isSome(matchGroup(jobLink, "promoted")(line)),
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
  const labels = Array.map(String.split(head, alternativeSeparator), strip);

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
): Option.Option<{ readonly title: string; readonly company: string }> => {
  const gap = titleGap.exec(head);
  if (gap !== null) {
    return Option.some({
      title: head.slice(0, gap.index),
      company: head.slice(gap.index + gap[0].length),
    });
  }
  return pipe(
    Array.take(lines, index),
    Array.map(strip),
    Array.findLast((above) => above !== "" && !above.startsWith("<")),
    Option.map((title) => ({ title, company: head })),
  );
};

/**
 * Reads the Parsed postings of a Wellfound Job posting email: each company
 * line gives one, with the next job link below it. The salary and location
 * follow the company, separated by `|`. Workplace labels at the start of the
 * location set the workplace flag; without them, a posting in a `Remote Only`
 * alert is remote unless it is promoted.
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
  const remoteOnly = remoteOnlyAlert.test(body);
  const links = readJobLinks(lines);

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
