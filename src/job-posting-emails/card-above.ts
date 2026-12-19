import { Array, pipe } from "effect";
import { strip } from "./python-strings.js";

/**
 * The card a URL line ends: the lines above it up to the nearest blank line,
 * stripped
 *
 * @param lines - The email's lines
 * @param index - The index of the URL line
 * @returns The card's lines, top to bottom, which are none when the line
 * above is blank
 */
const cardAbove = (
  lines: readonly string[],
  index: number,
): readonly string[] =>
  pipe(
    Array.take(lines, index),
    Array.map(strip),
    Array.reverse,
    Array.takeWhile((line) => line !== ""),
    Array.reverse,
  );

export default cardAbove;
