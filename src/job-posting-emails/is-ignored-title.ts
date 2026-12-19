import { Array } from "effect";
import lowercased from "./lowercased.js";
import type ParsingRules from "./parsing-rules.js";

/**
 * Whether a posting's title contains any of the non-blank ignored titles,
 * ignoring case
 *
 * @param title - The posting's title
 * @param ignoredTitles - The ignored titles
 * @returns Whether the title is ignored
 */
const isIgnoredTitle = (
  title: string,
  ignoredTitles: ParsingRules["ignoredTitles"],
): boolean => {
  const lowered = title.toLowerCase();
  return Array.some(lowercased(ignoredTitles), (ignored) =>
    lowered.includes(ignored),
  );
};

export default isIgnoredTitle;
