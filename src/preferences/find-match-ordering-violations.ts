import { Option, Schema } from "effect";
import PreferencesViolation from "./preferences-violation.js";

/** A pair of numeric values for a Medium and a High match */
const MediumAndHigh = Schema.Struct({
  medium: Schema.Number,
  high: Schema.Number,
});

/** The match percentages of a Preferences file, ignoring every other key */
const MatchPercentagesPart = Schema.Struct({ matchPercentages: MediumAndHigh });

/** The match limits of a Preferences file, ignoring every other key */
const MatchLimitsPart = Schema.Struct({ matchLimits: MediumAndHigh });

/**
 * Which of a Medium and High pair must be strictly below the other: the
 * `lower` one below the `higher` one. Only the two real orderings are
 * allowed, so a key can never be ordered against itself.
 */
type Ordering =
  | { readonly lower: "medium"; readonly higher: "high" }
  | { readonly lower: "high"; readonly higher: "medium" };

/**
 * Checks that a Medium and High pair is strictly ordered
 *
 * @param pair - The pair, or none when it could not be read from the file
 * @param key - The root key holding the pair, which the violation points at
 * @param order - Which of the pair must be strictly below the other
 * @returns One violation when the pair is not strictly ordered; empty
 * otherwise or when there is no pair
 */
const findOrderingViolation = (
  pair: Option.Option<typeof MediumAndHigh.Type>,
  key: "matchPercentages" | "matchLimits",
  order: Ordering,
): readonly PreferencesViolation[] =>
  pair.pipe(
    Option.filter((values) => values[order.lower] >= values[order.higher]),
    Option.match({
      onNone: () => [],
      onSome: () => [
        {
          path: [key],
          message: `Expected ${order.lower} to be below ${order.higher}`,
        },
      ],
    }),
  );

/**
 * Checks that a Medium match needs strictly fewer posting requirements met
 * than a High match, and allows strictly more potential problems
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation for each of `matchPercentages` and `matchLimits`
 * whose values are not strictly ordered; empty when both are or when the
 * values can't be read. Input the rule can't read a pair from (a missing
 * key, a value of the wrong type) passes, leaving the schema rule to report
 * it.
 */
const findMatchOrderingViolations = (
  input: unknown,
): readonly PreferencesViolation[] => [
  ...findOrderingViolation(
    Schema.decodeUnknownOption(MatchPercentagesPart)(input).pipe(
      Option.map((part) => part.matchPercentages),
    ),
    "matchPercentages",
    { lower: "medium", higher: "high" },
  ),
  ...findOrderingViolation(
    Schema.decodeUnknownOption(MatchLimitsPart)(input).pipe(
      Option.map((part) => part.matchLimits),
    ),
    "matchLimits",
    { lower: "high", higher: "medium" },
  ),
];

export default findMatchOrderingViolations;
