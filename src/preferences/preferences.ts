import { Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import Sender from "../helpers/sender.js";

/** A match percentage: an integer from 1 to 100 */
const MatchPercentage = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: 100 }),
);

/** A list of non-empty strings */
const NonEmptyStrings = Schema.Array(Schema.NonEmptyString);

/**
 * The contents of a Preferences file. Decoding it with
 * `onExcessProperty: "error"` also rejects keys the format does not define.
 */
const Preferences = Schema.Struct({
  /** Path to the file holding the resume data */
  resume: FilePath,
  /** Minimum percentage of posting requirements met for a Medium and a High match */
  matchPercentages: Schema.Struct({
    medium: MatchPercentage,
    high: MatchPercentage,
  }),
  /** Maximum number of potential problems allowed for a Medium and a High match */
  matchLimits: Schema.Struct({
    medium: Schema.Natural,
    high: Schema.Natural,
  }),
  /** Senders whose emails are downloaded: at least one (the duplicates rule rejects repeats, ignoring case) */
  domains: Schema.Array(Sender).check(Schema.isMinLength(1)),
  /** Minimum acceptable hourly rate and yearly salary */
  minimumSalary: Schema.Struct({
    hourly: Schema.Natural,
    yearly: Schema.Natural,
  }),
  /** Company names to exclude */
  blacklist: Schema.optionalKey(NonEmptyStrings),
  /** Companies and the alternate names they appear under */
  aliases: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        name: Schema.NonEmptyString,
        aliases: NonEmptyStrings,
      }),
    ),
  ),
  /** Job titles to ignore: letters, numbers, spaces, hyphens and plus signs only */
  ignoredTitles: Schema.optionalKey(
    Schema.Array(
      Schema.String.check(
        Schema.isPattern(/^[A-Za-z0-9 +-]+$/, {
          expected:
            "a non-empty job title of only letters, numbers, spaces, hyphens and plus signs",
        }),
      ),
    ),
  ),
  /** Reasons offered when blacklisting a company (the duplicates rule rejects repeats) */
  blacklistReasons: Schema.optionalKey(NonEmptyStrings),
  /** Reasons offered when ignoring a title (the duplicates rule rejects repeats) */
  ignoredTitleReasons: Schema.optionalKey(NonEmptyStrings),
  /** Topics that make a posting a Low match when they are a primary requirement */
  automaticLow: Schema.optionalKey(NonEmptyStrings),
  /** California cities, without commas, that are too far away */
  inStateTooFar: Schema.optionalKey(
    Schema.Array(
      Schema.String.check(
        Schema.isPattern(/^[^,]+$/, {
          expected: "a non-empty city name without commas",
        }),
      ),
    ),
  ),
});

/** The type of a decoded {@link Preferences} value */
type Preferences = typeof Preferences.Type;

export default Preferences;
