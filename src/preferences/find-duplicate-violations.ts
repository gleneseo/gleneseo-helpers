import { Array, Option, Predicate, Result } from "effect";
import PreferencesViolation from "./preferences-violation.js";

/** The lists of strings in which no two items may match, ignoring case */
const caseInsensitiveUniqueFields = [
  "domains",
  "blacklist",
  "ignoredTitles",
  "automaticLow",
  "inStateTooFar",
] as const;

/**
 * Reads a field of the raw input as a list
 *
 * @param input - The parsed JSON of the Preferences file
 * @param field - The key of the field at the root of the file
 * @returns The field's items, or an empty list when the input or the field
 * is not the expected shape
 */
const listAt = (input: unknown, field: string): readonly unknown[] =>
  Predicate.isObject(input) && Array.isArray(input[field]) ? input[field] : [];

/**
 * Finds the items whose key matches the key of an earlier item
 *
 * @param keys - The key of each item, or none for an item with no key to compare
 * @returns The index of each repeating item paired with the index of the
 * first item with the same key
 */
const findRepeats = (keys: readonly Option.Option<string>[]) =>
  Array.filterMap(keys, (key, index) =>
    Option.flatMap(key, (value) =>
      Array.findFirstIndex(keys, (other) =>
        Option.exists(other, (otherValue) => otherValue === value),
      ),
    ).pipe(
      Option.filter((first) => first < index),
      Option.map((first) => ({ index, first })),
      Result.fromOption(() => undefined),
    ),
  );

/**
 * Finds the case-insensitive duplicates in one list of strings
 *
 * @param input - The parsed JSON of the Preferences file
 * @param field - The key of the list at the root of the file
 * @returns One violation per item that repeats an earlier item
 */
const findCaseInsensitiveDuplicates = (
  input: unknown,
  field: string,
): readonly PreferencesViolation[] =>
  findRepeats(
    listAt(input, field).map((item) =>
      Predicate.isString(item)
        ? Option.some(item.toLowerCase())
        : Option.none(),
    ),
  ).map(({ index, first }) => ({
    path: [field, index],
    message: `Duplicates ${field}/${String(first)} (ignoring case)`,
  }));

/**
 * Finds the `aliases` entries whose name repeats an earlier entry's name
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per entry whose name repeats
 */
const findRepeatedAliasNames = (
  input: unknown,
): readonly PreferencesViolation[] =>
  findRepeats(
    listAt(input, "aliases").map((entry) =>
      Predicate.isObject(entry) && Predicate.isString(entry["name"])
        ? Option.some(entry["name"])
        : Option.none(),
    ),
  ).map(({ index, first }) => ({
    path: ["aliases", index, "name"],
    message: `Duplicates aliases/${String(first)}/name`,
  }));

/**
 * Checks the parsed contents of a Preferences file for repeated entries:
 * case-insensitive duplicates in `domains`, `blacklist`, `ignoredTitles`,
 * `automaticLow` and `inStateTooFar`, and a repeated `aliases[].name`. Input
 * that is not the expected shape is ignored, since the schema rule reports it.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per repeated entry, located at the entry that
 * repeats an earlier one; empty when nothing repeats
 */
const findDuplicateViolations = (
  input: unknown,
): readonly PreferencesViolation[] => [
  ...caseInsensitiveUniqueFields.flatMap((field) =>
    findCaseInsensitiveDuplicates(input, field),
  ),
  ...findRepeatedAliasNames(input),
];

export default findDuplicateViolations;
