import { Array } from "effect";
import { strip } from "./python-strings.js";

/**
 * The non-blank entries of a Preferences list, stripped and lowercased, so
 * they compare with lowercased text
 *
 * @param values - The entries
 * @returns The stripped, lowercased entries, without blank ones
 */
const strippedLowercasedNonBlank = (
  values: readonly string[],
): readonly string[] =>
  Array.filter(
    Array.map(values, (value) => strip(value).toLowerCase()),
    (value) => value !== "",
  );

export default strippedLowercasedNonBlank;
