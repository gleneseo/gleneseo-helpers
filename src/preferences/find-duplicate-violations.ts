import { Array, Option, Record, Result, Schema } from "effect";
import { formatViolationPath } from "./format-preferences-violation.js";
import PreferencesViolation from "./preferences-violation.js";

/** The lists of strings in which no two items may match, ignoring case */
const caseInsensitiveUniqueFields = [
  "domains",
  "blacklist",
  "ignoredTitles",
  "automaticLow",
  "inStateTooFar",
] as const;

/** The lists of strings in which no two items may be identical */
const caseSensitiveUniqueFields = [
  "blacklistReasons",
  "ignoredTitleReasons",
] as const;

/** How two items are compared to tell whether one repeats the other */
type Comparison = "case-sensitive" | "ignoring case";

/** An `aliases` entry, ignoring every key but its name */
const NamedEntry = Schema.Struct({ name: Schema.String });

/**
 * Reads a field of the raw input as a list
 *
 * @param input - The parsed JSON of the Preferences file
 * @param field - The key of the field at the root of the file
 * @returns The field's items, whatever their types, or an empty list when the
 * input or the field is not the expected shape
 */
const listAt = (input: unknown, field: string): readonly unknown[] =>
  Schema.decodeUnknownOption(
    Schema.Struct({ [field]: Schema.Array(Schema.Unknown) }),
  )(input).pipe(
    Option.flatMap(Record.get(field)),
    Option.getOrElse(() => []),
  );

/**
 * Finds the items whose key matches the key of an earlier item
 *
 * @param keys - The key of each item, or none for an item with no key to compare
 * @returns The index of each repeating item paired with the index of the
 * first item with the same key
 */
const findRepeats = (keys: readonly Option.Option<string>[]) => {
  const firstIndexes = new Map<string, number>();
  return Array.filterMap(keys, (key, index) =>
    Option.match(key, {
      onNone: () => Result.failVoid,
      onSome: (value) =>
        Option.match(Option.fromUndefinedOr(firstIndexes.get(value)), {
          onNone: () => {
            firstIndexes.set(value, index);
            return Result.failVoid;
          },
          onSome: (first) => Result.succeed({ index, first }),
        }),
    }),
  );
};

/**
 * Finds the duplicates in one list of strings
 *
 * @param input - The parsed JSON of the Preferences file
 * @param field - The key of the list at the root of the file
 * @param comparison - Whether items that differ only in case are duplicates
 * @returns One violation per item that repeats an earlier item
 */
const findStringDuplicates = (
  input: unknown,
  field: string,
  comparison: Comparison,
): readonly PreferencesViolation[] =>
  findRepeats(
    listAt(input, field).map((item) =>
      Schema.decodeUnknownOption(Schema.String)(item).pipe(
        Option.map((value) =>
          comparison === "ignoring case" ? value.toLowerCase() : value,
        ),
      ),
    ),
  ).map(({ index, first }) => ({
    path: [field, index],
    message: `Duplicates ${formatViolationPath([field, first])}${comparison === "ignoring case" ? " (ignoring case)" : ""}`,
  }));

/**
 * Finds the `aliases` entries whose name repeats an earlier entry's name,
 * ignoring case
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per entry whose name repeats
 */
const findRepeatedAliasNames = (
  input: unknown,
): readonly PreferencesViolation[] =>
  findRepeats(
    listAt(input, "aliases").map((entry) =>
      Schema.decodeUnknownOption(NamedEntry)(entry).pipe(
        Option.map(({ name }) => name.toLowerCase()),
      ),
    ),
  ).map(({ index, first }) => ({
    path: ["aliases", index, "name"],
    message: `Duplicates ${formatViolationPath(["aliases", first, "name"])} (ignoring case)`,
  }));

/**
 * Checks the parsed contents of a Preferences file for repeated entries:
 * case-insensitive duplicates in `domains`, `blacklist`, `ignoredTitles`,
 * `automaticLow` and `inStateTooFar`, case-sensitive duplicates in
 * `blacklistReasons` and `ignoredTitleReasons`, and a case-insensitively
 * repeated `aliases[].name`. Input that is not the expected shape is ignored,
 * since the schema rule reports it.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per repeated entry, located at the entry that
 * repeats an earlier one; empty when nothing repeats
 */
const findDuplicateViolations = (
  input: unknown,
): readonly PreferencesViolation[] => [
  ...caseInsensitiveUniqueFields.flatMap((field) =>
    findStringDuplicates(input, field, "ignoring case"),
  ),
  ...caseSensitiveUniqueFields.flatMap((field) =>
    findStringDuplicates(input, field, "case-sensitive"),
  ),
  ...findRepeatedAliasNames(input),
];

export default findDuplicateViolations;
