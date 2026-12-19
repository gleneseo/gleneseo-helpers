import { String } from "effect";
import { PYTHON_SPACE } from "./python-strings.js";

/** The `or` or `and` between two alternatives */
const alternativeSeparator = new RegExp(
  `${PYTHON_SPACE}+(?:or|and)${PYTHON_SPACE}+`,
  "iu",
);

/**
 * Splits text listing alternatives into its options, like the location
 * `Remote or Washington, USA` or the workplace `Hybrid and Remote`
 *
 * @param text - The text
 * @returns The options, in the order the text lists them
 */
const splitAlternatives = (text: string) =>
  String.split(text, alternativeSeparator);

export default splitAlternatives;
