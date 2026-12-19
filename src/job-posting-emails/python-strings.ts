/**
 * The characters Python's `str.isspace()` accepts, as a regex character class
 * body. JavaScript's `\s` and `trim()` differ: they leave out `\x1c`-`\x1f`
 * and `\x85`, and add the byte order mark.
 */
const PYTHON_WHITESPACE =
  "\\t\\n\\x0b\\x0c\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";

const surroundingWhitespace = new RegExp(
  `^[${PYTHON_WHITESPACE}]+|[${PYTHON_WHITESPACE}]+$`,
  "gu",
);

const whitespaceRun = new RegExp(`[${PYTHON_WHITESPACE}]+`, "gu");

/** The line boundaries Python's `str.splitlines()` splits on */
// eslint-disable-next-line no-control-regex
const lineBoundary = /\r\n|[\n\r\x0b\x0c\x1c\x1d\x1e\x85\u2028\u2029]/u;

/**
 * Removes leading and trailing whitespace the way Python's `str.strip()` does
 *
 * @param text - The text to strip
 * @returns The text without its surrounding whitespace
 */
const strip = (text: string) => text.replace(surroundingWhitespace, "");

/**
 * Splits text into lines the way Python's `str.splitlines()` does: on every
 * line boundary it knows, with no empty line after a final line break
 *
 * @param text - The text to split
 * @returns The lines, without their line breaks
 */
const splitLines = (text: string): readonly string[] => {
  const lines = text.split(lineBoundary);
  return lines.at(-1) === "" ? lines.slice(0, -1) : lines;
};

/**
 * Collapses each run of whitespace to one space and removes it around the
 * text, the way Python's `" ".join(text.split())` does
 *
 * @param text - The text to collapse
 * @returns The text with single spaces between its words
 */
const collapseWhitespace = (text: string) =>
  strip(text).replace(whitespaceRun, " ");

export { collapseWhitespace, PYTHON_WHITESPACE, splitLines, strip };
