import type ParsingRules from "./parsing-rules.js";

/**
 * Whether a posting's title contains any of the ignored titles. Not checked
 * yet: always false.
 *
 * @param title - The posting's title
 * @param ignoredTitles - The ignored titles
 * @returns Whether the title is ignored
 */
const isIgnoredTitle: (
  title: string,
  ignoredTitles: ParsingRules["ignoredTitles"],
) => boolean = () => false;

export default isIgnoredTitle;
