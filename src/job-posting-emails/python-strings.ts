import { Array, Option, Record, String } from "effect";

/**
 * The characters Python's `str.isspace()` accepts, as a regex character class
 * body. JavaScript's `\s` and `trim()` differ: they leave out `\x1c`-`\x1f`
 * and `\x85`, and add the byte order mark.
 */
const PYTHON_WHITESPACE =
  "\\t\\n\\x0b\\x0c\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";

/** One character Python's `\s` matches, as a regex character class */
const PYTHON_SPACE = `[${PYTHON_WHITESPACE}]`;

/** One character Python's Unicode `\w` matches, as a regex character class */
const PYTHON_WORD_CHARACTER = "[\\p{L}\\p{N}_]";

/**
 * Python's `\b` at the start of a word, as a regex lookbehind. JavaScript's
 * `\b` only knows ASCII word characters, even with the `u` flag.
 */
const WORD_START = `(?<!${PYTHON_WORD_CHARACTER})`;

/**
 * Python's `\b` at the end of a word, as a regex lookahead. JavaScript's
 * `\b` only knows ASCII word characters, even with the `u` flag.
 */
const WORD_END = `(?!${PYTHON_WORD_CHARACTER})`;

const surroundingWhitespace = new RegExp(
  `^${PYTHON_SPACE}+|${PYTHON_SPACE}+$`,
  "gu",
);

const whitespaceRun = new RegExp(`${PYTHON_SPACE}+`, "gu");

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
  return Option.contains(Array.last(lines), "")
    ? Array.dropRight(lines, 1)
    : lines;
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

/**
 * Builds the regex that finds a word anywhere in text, ignoring case, the way
 * Python's `re.search(r"\bword\b", text, re.I)` does
 *
 * @param word - The word, as a regex source
 * @returns The regex
 */
const wholeWord = (word: string) =>
  new RegExp(`${WORD_START}${word}${WORD_END}`, "iu");

/** The characters Python's `repr()` writes as `\t`, `\n` and `\r` */
const namedEscapes: Record<string, string> = {
  "\t": "\\t",
  "\n": "\\n",
  "\r": "\\r",
};

/**
 * The characters Python's `str.isprintable()` rejects (other than the space,
 * which it accepts), so its `repr()` escapes them
 */
const unprintable = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;

/**
 * Escapes one character the way Python's `repr()` does inside a string
 * literal quoted with the given quote
 *
 * @param character - The character, a whole code point
 * @param quote - The quote around the literal
 * @returns The character, escaped when Python escapes it
 */
const escapeCharacter = (character: string, quote: string): string => {
  if (character === "\\" || character === quote) {
    return `\\${character}`;
  }
  if (character === " " || !unprintable.test(character)) {
    return character;
  }
  return Option.getOrElse(Record.get(namedEscapes, character), () => {
    // `character` is one whole code point taken from iterating a string, so
    // it always has one
    const codePoint = Option.getOrThrow(String.codePointAt(character, 0));
    const [prefix, digits] =
      codePoint < 0x100 ? ["x", 2] : codePoint < 0x10000 ? ["u", 4] : ["U", 8];
    return `\\${prefix}${codePoint.toString(16).padStart(digits, "0")}`;
  });
};

/**
 * Writes a string the way Python's `repr()` does: in single quotes, or in
 * double quotes when it holds a single quote and no double quote, with
 * backslashes, the chosen quote and unprintable characters escaped
 *
 * @param text - The string
 * @returns Its Python `repr()`
 */
const pythonRepr = (text: string) => {
  const quote = text.includes("'") && !text.includes('"') ? '"' : "'";
  const body = Array.map(Array.fromIterable(text), (character) =>
    escapeCharacter(character, quote),
  ).join("");
  return `${quote}${body}${quote}`;
};

export {
  collapseWhitespace,
  pythonRepr,
  PYTHON_SPACE,
  PYTHON_WHITESPACE,
  PYTHON_WORD_CHARACTER,
  splitLines,
  strip,
  wholeWord,
  WORD_END,
};
