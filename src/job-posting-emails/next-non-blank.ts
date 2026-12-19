import { Array, Option } from "effect";
import { strip } from "./python-strings.js";

/**
 * The index of the first line from a start index on that isn't blank
 *
 * @param lines - The email's lines
 * @param start - The index to search from
 * @returns The line's index, or none when every line from there is blank
 */
const nextNonBlank = (
  lines: readonly string[],
  start: number,
): Option.Option<number> =>
  Option.map(
    Array.findFirstIndex(
      Array.drop(lines, start),
      (line) => strip(line) !== "",
    ),
    (index) => start + index,
  );

export default nextNonBlank;
