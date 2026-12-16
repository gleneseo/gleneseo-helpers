import { Array, Option, Predicate, Record, Result, Schema } from "effect";
import { formatViolationPath } from "./format-preferences-violation.js";
import PreferencesViolation from "./preferences-violation.js";

/** The root lists of strings in which no two entries may match, ignoring case */
const uniqueLists = [
  "domains",
  "blacklist",
  "ignoredTitles",
  "blacklistReasons",
  "ignoredTitleReasons",
  "automaticLow",
  "inStateTooFar",
] as const;

/** A value of the input and the keys and indexes leading to it */
interface Located {
  readonly path: PreferencesViolation["path"];
  readonly value: unknown;
}

/**
 * Reads one key of a value of the input, when the value is an object
 *
 * @param container - The value to read the key of
 * @param key - The key to read
 * @returns The key's value, or none when the container is not an object or
 * has no such key
 */
const valueAt = (container: unknown, key: string): Option.Option<unknown> =>
  Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown))(
    container,
  ).pipe(Option.flatMap(Record.get(key)));

/**
 * Reads one key of a value of the input as a list
 *
 * @param container - The value to read the key of
 * @param key - The key to read
 * @returns The list's entries, whatever their types, or an empty list when
 * the container or the key's value is not the expected shape, which the schema
 * rule reports
 */
const listAt = (container: unknown, key: string): readonly unknown[] =>
  valueAt(container, key).pipe(
    Option.flatMap(Schema.decodeUnknownOption(Schema.Array(Schema.Unknown))),
    Option.getOrElse(() => []),
  );

/**
 * Locates each entry of a list
 *
 * @param path - The keys and indexes leading to the list
 * @param entries - The list's entries
 * @returns Each entry with its location
 */
const locateEntries = (
  path: PreferencesViolation["path"],
  entries: readonly unknown[],
): readonly Located[] =>
  entries.map((value, index) => ({ path: [...path, index], value }));

/**
 * Finds the values that repeat an earlier value, ignoring case. A value that
 * is not a string is skipped, since the schema rule reports it.
 *
 * @param values - The values to compare, in the order they appear in the file
 * @returns One violation per value that repeats an earlier one, located at
 * the later value and naming where the first one is
 */
const findRepeats = (
  values: readonly Located[],
): readonly PreferencesViolation[] => {
  const firstSeen = new Map<string, Located>();
  return Array.filterMap(values, ({ path, value }) => {
    if (!Predicate.isString(value)) {
      return Result.failVoid;
    }
    const key = value.toLowerCase();
    return Option.match(Option.fromUndefinedOr(firstSeen.get(key)), {
      onNone: () => {
        firstSeen.set(key, { path, value });
        return Result.failVoid;
      },
      onSome: (first) =>
        Result.succeed({
          path,
          message: `Repeats ${formatViolationPath(first.path)} (${JSON.stringify(first.value)}), ignoring case`,
        }),
    });
  });
};

/**
 * Lists every name in the alias groups with its location: each group's name,
 * then its aliases
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns The names, in the order they appear in the file
 */
const aliasGroupNames = (input: unknown): readonly Located[] =>
  listAt(input, "aliases").flatMap((group, index) => [
    ...Option.toArray(
      valueAt(group, "name").pipe(
        Option.map((value) => ({ path: ["aliases", index, "name"], value })),
      ),
    ),
    ...locateEntries(["aliases", index, "aliases"], listAt(group, "aliases")),
  ]);

/**
 * Checks the parsed contents of a Preferences file for repeated values,
 * ignoring case: within each of the root lists of strings and within
 * `profile/personalFacts`, and across every name in the alias groups (a name
 * belongs to one group, and a group's own name is not one of its aliases).
 * Values that are not the expected shape are skipped, since the schema rule
 * reports them.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per value that repeats an earlier one; empty when
 * nothing repeats
 */
const findRepeatViolations = (
  input: unknown,
): readonly PreferencesViolation[] => [
  ...uniqueLists.flatMap((key) =>
    findRepeats(locateEntries([key], listAt(input, key))),
  ),
  ...findRepeats(
    locateEntries(
      ["profile", "personalFacts"],
      listAt(
        valueAt(input, "profile").pipe(Option.getOrUndefined),
        "personalFacts",
      ),
    ),
  ),
  ...findRepeats(aliasGroupNames(input)),
];

export default findRepeatViolations;
