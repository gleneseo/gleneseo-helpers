import { Array, Option, pipe, String } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import type ParsedPosting from "../parsed-posting.js";
import { PYTHON_WHITESPACE, splitLines, strip } from "../python-strings.js";
import matchGroup from "../match-group.js";
import salaryLine from "../salary-line.js";

// Every pattern carries the `u` flag, with Python's whitespace for `\s`,
// `\p{Nd}` for its Unicode `\d` and `[\p{L}\p{N}_]` for its Unicode `\w`

const whitespace = `[${PYTHON_WHITESPACE}]`;

/** A `Title  <url>` line, which starts a job in an email listing several */
const titleUrl = new RegExp(
  `^[ \\t]*(?<title>[^<${PYTHON_WHITESPACE}][^<]*?)${whitespace}+<(?<url>https://[^>${PYTHON_WHITESPACE}]+)>[\\p{L}\\p{N}_]*${whitespace}*$`,
  "u",
);

/** The title of a `Title  <url>` line */
const titleOf = matchGroup(titleUrl, "title");

/** The URL of a `Title  <url>` line */
const urlOf = matchGroup(titleUrl, "url");

/** A `<url>` line under the title line of an email about a single job */
const urlOnly = matchGroup(
  new RegExp(
    `^[ \\t]*<(?<url>https://[^>${PYTHON_WHITESPACE}]+)>${whitespace}*$`,
    "u",
  ),
  "url",
);

/** The whitespace at the start of a line */
const leadingWhitespace = new RegExp(`^${whitespace}+`, "u");

/** A `+1` count at the end of a details part, such as `On-site +1` */
const plusCount = new RegExp(`${whitespace}*\\+\\p{Nd}+$`, "u");

/** The separator between the parts of a details line */
const DETAILS_SEPARATOR = " • ";

/**
 * Whether a line holds more than whitespace
 *
 * @param line - The line
 * @returns Whether the line is not blank
 */
const isNotBlank = (line: string) => strip(line) !== "";

/**
 * The index of the first line from `start` on that is not blank
 *
 * @param lines - The email's lines
 * @param start - The index to start looking from
 * @returns The line's index, or none
 */
const nextNotBlank = (lines: readonly string[], start: number) =>
  Option.map(
    Array.findFirstIndex(Array.drop(lines, start), isNotBlank),
    (index) => index + start,
  );

/**
 * The first salary line from `start` on, stopping at the next `Title  <url>`
 * line
 *
 * @param lines - The email's lines
 * @param start - The index to start looking from
 * @returns The salary, or none
 */
const findSalary = (
  lines: readonly string[],
  start: number,
): Option.Option<string> =>
  pipe(
    Array.findFirst(Array.drop(lines, start), (line) =>
      titleUrl.test(line)
        ? Option.some(Option.none<string>())
        : Option.map(salaryLine(line), Option.some),
    ),
    Option.flatten,
  );

/**
 * A line without its surrounding whitespace and its leading `*` bullet, as
 * Python's `line.strip().removeprefix("*").strip()` gives it
 *
 * @param line - The line
 * @returns The line's text
 */
const withoutBullet = (line: string) => strip(strip(line).replace(/^\*/u, ""));

/**
 * A part of a details line that is present and not empty
 *
 * @param parts - The details line's parts
 * @param index - The part's index
 * @returns The part, or none
 */
const detailsPart = (parts: readonly string[], index: number) =>
  Option.filter(Array.get(parts, index), String.isNonEmpty);

/**
 * Reads the job a line starts in an email listing several jobs: a
 * `Title  <url>` line followed by a `Company • Location • Workplace` line.
 * Missing parts are left out, and `+1` counts are removed.
 *
 * @param lines - The email's lines
 * @param index - The line's index
 * @param context - What the email's Parsed postings share
 * @returns The job's Parsed posting, or none
 */
const readMultiJobLayout = (
  lines: readonly string[],
  index: number,
  context: PostingContext,
): Option.Option<ParsedPosting> =>
  Option.gen(function* () {
    const line = yield* Array.get(lines, index);
    const title = yield* titleOf(line);
    const url = yield* urlOf(line);
    const detailsIndex = yield* nextNotBlank(lines, index + 1);
    const detailsLine = yield* Array.get(lines, detailsIndex);
    const details = strip(detailsLine);
    if (!detailsLine.includes(DETAILS_SEPARATOR) || details.startsWith("*")) {
      return yield* Option.none();
    }
    const parts = Array.map(String.split(details, DETAILS_SEPARATOR), (part) =>
      strip(part).replace(plusCount, ""),
    );

    return buildParsedPosting(context, {
      title: strip(title),
      url,
      company: Array.headNonEmpty(parts),
      location: detailsPart(parts, 1),
      workplace: detailsPart(parts, 2),
      salary: findSalary(lines, detailsIndex + 1),
    });
  });

/**
 * Reads the job a line starts in an email about a single job: a `<url>` line
 * under the title line, followed by a `* Company` line and a
 * `* Location • Workplace` line
 *
 * @param lines - The email's lines
 * @param index - The line's index
 * @param context - What the email's Parsed postings share
 * @returns The job's Parsed posting, or none
 */
const readSingleJobLayout = (
  lines: readonly string[],
  index: number,
  context: PostingContext,
): Option.Option<ParsedPosting> =>
  Option.gen(function* () {
    const url = yield* urlOnly(yield* Array.get(lines, index));
    const companyIndex = yield* nextNotBlank(lines, index + 1);
    const companyLine = yield* Array.get(lines, companyIndex);
    if (!companyLine.replace(leadingWhitespace, "").startsWith("* ")) {
      return yield* Option.none();
    }
    const detailsIndex = yield* nextNotBlank(lines, companyIndex + 1);
    const title = yield* Array.findLast(Array.take(lines, index), isNotBlank);
    const [location, ...workplace] = String.split(
      withoutBullet(yield* Array.get(lines, detailsIndex)),
      DETAILS_SEPARATOR,
    );

    return buildParsedPosting(context, {
      title: strip(title),
      url,
      company: withoutBullet(companyLine),
      location: Option.liftPredicate(location, String.isNonEmpty),
      workplace: Option.liftPredicate(
        strip(workplace.join(DETAILS_SEPARATOR)),
        String.isNonEmpty,
      ),
      salary: findSalary(lines, detailsIndex + 1),
    });
  });

/**
 * Reads the Parsed postings of a ZipRecruiter Job posting email, in either of
 * its layouts: listing several jobs, or about a single job
 *
 * @param body - The email's body
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseZipRecruiterEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] => {
  const lines = splitLines(body);

  // A `Title  <url>` line never matches the `<url>` line of the single job
  // layout, so at most one layout reads each line
  return Array.getSomes(
    Array.map(lines, (_, index) =>
      Option.orElse(readMultiJobLayout(lines, index, context), () =>
        readSingleJobLayout(lines, index, context),
      ),
    ),
  );
};

export default parseZipRecruiterEmail;
