import { Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import Sender from "../helpers/sender.js";

/** A match percentage: an integer from 1 to 100 */
const MatchPercentage = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: 100 }),
);

/**
 * A list of non-empty strings, described for the generated JSON Schema
 *
 * @param description - What the list holds
 * @param itemDescription - What each item is
 * @returns The list schema
 */
const describedStrings = (description: string, itemDescription: string) =>
  Schema.Array(
    Schema.NonEmptyString.annotate({ description: itemDescription }),
  ).annotate({ description });

/**
 * The contents of a Preferences file. Decoding it with
 * `onExcessProperty: "error"` also rejects keys the format does not define.
 */
const Preferences = Schema.Struct({
  /** Path to the file holding the resume data */
  resume: FilePath.annotate({
    description:
      "Path, relative or absolute, on the local machine to a file containing resume data in JSON format; a relative path is resolved against the folder of the Preferences file, and a leading ~ stands for the home folder",
  }),
  /** Minimum percentage of posting requirements met for a Medium and a High match */
  matchPercentages: Schema.Struct({
    medium: MatchPercentage.annotate({
      description:
        "Minimum percentage of posting requirements met for a Medium match; strictly below high",
    }),
    high: MatchPercentage.annotate({
      description:
        "Minimum percentage of posting requirements met for a High match",
    }),
  }).annotate({
    description:
      "Minimum percentage of posting requirements met for the Medium and High match levels; below medium is Low",
  }),
  /** Maximum number of potential problems allowed for a Medium and a High match */
  matchLimits: Schema.Struct({
    medium: Schema.Natural.annotate({
      description:
        "Maximum number of potential problems allowed for a Medium match",
    }),
    high: Schema.Natural.annotate({
      description:
        "Maximum number of potential problems allowed for a High match; strictly below medium",
    }),
  }).annotate({
    description:
      "Maximum number of potential problems allowed for the Medium and High match levels",
  }),
  /** Senders whose emails are downloaded: at least one (the duplicates rule rejects repeats, ignoring case) */
  domains: Schema.Array(
    Sender.annotate({
      description:
        "A sender email address or domain to search for in the `from:` field (e.g. alerts@ziprecruiter.com or linkedin.com)",
    }),
  )
    .check(Schema.isMinLength(1))
    .annotate({
      description:
        "Senders to download emails from: domains or full addresses; no repeats, ignoring case",
    }),
  /** Minimum acceptable hourly rate and yearly salary */
  minimumSalary: Schema.Struct({
    hourly: Schema.Natural.annotate({
      description: "Minimum acceptable hourly rate",
    }),
    yearly: Schema.Natural.annotate({
      description: "Minimum acceptable yearly salary",
    }),
  }).annotate({ description: "Minimum acceptable salary" }),
  /** Company names to exclude */
  blacklist: Schema.optionalKey(
    describedStrings(
      "Company names to exclude; may be empty; no repeats, ignoring case",
      "A company name to exclude (e.g. Microsoft)",
    ),
  ),
  /** Companies and the alternate names they appear under */
  aliases: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        name: Schema.NonEmptyString.annotate({
          description: "The company name (e.g. Microsoft)",
        }),
        aliases: describedStrings(
          "Names the company appears under; may be empty",
          "An alias for the company (e.g. Microsoft, Inc.)",
        ),
      }).annotate({
        description: "A company and the alternate names it appears under",
      }),
    ).annotate({
      description:
        "Company name aliases; may be empty; no two entries share a name, ignoring case",
    }),
  ),
  /** Job titles to ignore: letters, numbers, spaces, hyphens and plus signs only */
  ignoredTitles: Schema.optionalKey(
    Schema.Array(
      Schema.String.check(
        Schema.isPattern(/^[A-Za-z0-9 +-]+$/, {
          expected:
            "a non-empty job title of only letters, numbers, spaces, hyphens and plus signs",
        }),
      ).annotate({
        description:
          "A job title to ignore, letters, numbers, spaces, hyphens, and plus signs only (e.g. Engineering Manager, Lead Engineer)",
      }),
    ).annotate({
      description:
        "Job titles that downstream processing should ignore; may be empty; no repeats, ignoring case",
    }),
  ),
  /** Reasons offered when blacklisting a company (the duplicates rule rejects repeats) */
  blacklistReasons: Schema.optionalKey(
    describedStrings(
      "One-click reasons the dashboard offers when blacklisting a company; the dashboard shows them in case-insensitive order; may be empty; no repeats",
      "A reason for blacklisting a company (e.g. Crypto)",
    ),
  ),
  /** Reasons offered when ignoring a title (the duplicates rule rejects repeats) */
  ignoredTitleReasons: Schema.optionalKey(
    describedStrings(
      "One-click reasons the dashboard offers when ignoring a title; the dashboard shows them in case-insensitive order; may be empty; no repeats",
      "A reason for ignoring a title (e.g. Wrong discipline)",
    ),
  ),
  /** Topics that make a posting a Low match when they are a primary requirement */
  automaticLow: Schema.optionalKey(
    describedStrings(
      "Topics that make a posting automatically a Low match when any of them is a primary requirement of the role (not a secondary or nice-to-have one); may be empty; no repeats, ignoring case",
      "A topic to look for in the posting description (e.g. blockchain)",
    ),
  ),
  /** California cities, without commas, that are too far away */
  inStateTooFar: Schema.optionalKey(
    Schema.Array(
      Schema.String.check(
        Schema.isPattern(/^[^,]+$/, {
          expected: "a non-empty city name without commas",
        }),
      ).annotate({
        description:
          "A California city name, without commas, that is too far from Los Angeles (e.g. San Francisco)",
      }),
    ).annotate({
      description:
        "California cities that are in state but too far from Los Angeles; may be empty; no repeats, ignoring case",
    }),
  ),
}).annotate({
  title: "Job Tracking Preferences",
  description: "The job-search preferences of the user",
});

/** The type of a decoded {@link Preferences} value */
type Preferences = typeof Preferences.Type;

export default Preferences;
