import { Array, Option, Schema } from "effect";
import PreferencesViolation from "./preferences-violation.js";

/** The hours in a working year: 52 weeks of 40 hours */
const hoursPerYear = 52 * 40;

/** The match percentages of a Preferences file, ignoring every other key */
const MatchPercentagesPart = Schema.Struct({
  matchPercentages: Schema.Struct({
    medium: Schema.Number,
    high: Schema.Number,
  }),
});

/** The match limits of a Preferences file, ignoring every other key */
const MatchLimitsPart = Schema.Struct({
  matchLimits: Schema.Struct({ medium: Schema.Number, high: Schema.Number }),
});

/** The minimum salary of a Preferences file, ignoring every other key */
const MinimumSalaryPart = Schema.Struct({
  minimumSalary: Schema.Struct({
    hourly: Schema.Number,
    yearly: Schema.Number,
  }),
});

/**
 * Builds the violation of one ordering rule when the rule is broken
 *
 * @param numbers - The two numbers the rule relates, in the order it names
 * them, or none to skip it
 * @param isBroken - Tells whether the two numbers break the rule
 * @param violation - Builds the violation from the two numbers
 * @returns The violation when the rule is broken; empty otherwise
 */
const checkOrdering = (
  numbers: Option.Option<readonly [number, number]>,
  isBroken: (first: number, second: number) => boolean,
  violation: (first: number, second: number) => PreferencesViolation,
): readonly PreferencesViolation[] =>
  numbers.pipe(
    Option.filter(([first, second]) => isBroken(first, second)),
    Option.map(([first, second]) => violation(first, second)),
    Option.toArray,
  );

/**
 * Checks the rules that order the numbers of a Preferences file: a Medium
 * match needs a smaller percentage of the posting requirements met than a
 * High match, and allows more potential problems, and the minimum yearly
 * salary is at least the minimum hourly rate over a working year (52 weeks of
 * 40 hours). Each violation is reported at the value the rule names first. A
 * rule whose numbers are missing or not numbers is skipped, leaving the
 * schema rule to report them.
 *
 * @param input - The parsed JSON of the Preferences file
 * @returns One violation per broken rule; empty when none is broken
 */
const findOrderingViolations = (
  input: unknown,
): readonly PreferencesViolation[] =>
  Array.flatten([
    checkOrdering(
      Schema.decodeUnknownOption(MatchPercentagesPart)(input).pipe(
        Option.map(
          ({ matchPercentages: { medium, high } }) => [medium, high] as const,
        ),
      ),
      (medium, high) => medium >= high,
      (_, high) => ({
        path: ["matchPercentages", "medium"],
        message: `Expected less than matchPercentages/high (${String(high)})`,
      }),
    ),
    checkOrdering(
      Schema.decodeUnknownOption(MatchLimitsPart)(input).pipe(
        Option.map(
          ({ matchLimits: { medium, high } }) => [high, medium] as const,
        ),
      ),
      (high, medium) => high >= medium,
      (_, medium) => ({
        path: ["matchLimits", "high"],
        message: `Expected less than matchLimits/medium (${String(medium)})`,
      }),
    ),
    checkOrdering(
      Schema.decodeUnknownOption(MinimumSalaryPart)(input).pipe(
        Option.map(
          ({ minimumSalary: { hourly, yearly } }) => [yearly, hourly] as const,
        ),
      ),
      (yearly, hourly) => yearly < hourly * hoursPerYear,
      (_, hourly) => ({
        path: ["minimumSalary", "yearly"],
        message: `Expected at least minimumSalary/hourly (${String(hourly)}) times ${String(hoursPerYear)}, which is ${String(hourly * hoursPerYear)}`,
      }),
    ),
  ]);

export default findOrderingViolations;
