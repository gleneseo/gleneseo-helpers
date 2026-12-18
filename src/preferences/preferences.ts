import { Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import LabelName from "../helpers/label-name.js";
import Sender from "../helpers/sender.js";

// Every pattern carries the `u` flag, without which the generated JSON Schema
// drops it

/**
 * The check every string of a Preferences file passes: no leading or
 * trailing whitespace, and words separated by single whitespace characters,
 * which also rules out an empty string
 */
const isTrimmed = Schema.isPattern(/^\S+(\s\S+)*$/u, {
  expected:
    "a trimmed string: no leading or trailing whitespace, and words separated by single whitespace characters",
});

/**
 * A string schema narrowed to trimmed strings of at most the given length
 *
 * @param base - The string schema to narrow
 * @param maxLength - The most characters the string may have
 * @returns The narrowed schema
 */
const trimmedString = <S extends Schema.Top & { readonly Type: string }>(
  base: S,
  maxLength: number,
) => base.check(isTrimmed, Schema.isMaxLength(maxLength));

/**
 * A string schema narrowed to trimmed strings of one kind: at most the given
 * length, and matching the kind's pattern
 *
 * @param base - The string schema to narrow
 * @param pattern - The pattern the kind follows
 * @param expected - What the pattern expects, as the violation states it
 * @param maxLength - The most characters the string may have
 * @returns The narrowed schema
 */
const stringKind = <S extends Schema.Top & { readonly Type: string }>(
  base: S,
  pattern: RegExp,
  expected: string,
  maxLength: number,
) =>
  base.check(
    isTrimmed,
    Schema.isPattern(pattern, { expected }),
    Schema.isMaxLength(maxLength),
  );

/** The path to the resume data: a trimmed path ending in `.json` */
const ResumePath = stringKind(
  FilePath,
  /\.json$/u,
  "a path ending in .json",
  255,
);

/** The output home: a trimmed absolute path, or one under the home folder */
const OutputHome = stringKind(
  FilePath,
  /^(\/|~(\/|$))/u,
  "a path starting with / or ~/, or exactly ~",
  255,
);

/** The full name of a Gmail Label */
const ProcessedLabel = trimmedString(LabelName, 225);

/**
 * A Sender in the `senders` list: a lowercase domain, or a lowercase address
 * at one. The `gmail` Helper's `--sender` takes any non-empty Sender.
 */
const PreferencesSender = stringKind(
  Sender,
  /^([a-z0-9._+-]+@)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/u,
  "a lowercase domain or email address (e.g. linkedin.com or alerts@ziprecruiter.com)",
  100,
);

/** A company name, as listed in `blacklist` and `aliases` */
const CompanyName = stringKind(
  Schema.String,
  /^[A-Za-z0-9][A-Za-z0-9 &+,.'()-]*$/u,
  "a company name: a letter or digit, then letters, digits, spaces or & + , . ' ( ) -",
  80,
);

/** A job title, as listed in `ignoredTitles` */
const Title = stringKind(
  Schema.String,
  /^[A-Za-z0-9.][A-Za-z0-9 +#.-]*$/u,
  "a title: a letter, digit or ., then letters, digits, spaces or + # . -",
  60,
);

/** A topic, as listed in `automaticLow` */
const Topic = stringKind(
  Schema.String,
  /^[A-Za-z0-9.][A-Za-z0-9 +#./-]*$/u,
  "a topic: a letter, digit or ., then letters, digits, spaces or + # . / -",
  40,
);

/** A city, as listed in `inStateTooFar` */
const City = stringKind(
  Schema.String,
  /^[A-Za-z][A-Za-z .'-]*$/u,
  "a city: a letter, then letters, spaces or . ' -",
  30,
);

/** A one-click reason the dashboard offers */
const Reason = trimmedString(Schema.String, 30);

/** A personal fact about the user */
const PersonalFact = trimmedString(Schema.String, 200);

/** A match percentage: an integer from 1 to 100 */
const MatchPercentage = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: 100 }),
);

/** A number of potential problems: an integer from 0 to 10 */
const ProblemCount = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: 10 }),
);

/**
 * A list of items of one kind, described for the generated JSON Schema
 *
 * @param item - The schema of each item
 * @param description - What the list holds
 * @param itemDescription - What each item is
 * @returns The list schema
 */
const describedList = <S extends Schema.Top>(
  item: S,
  description: string,
  itemDescription: string,
) =>
  Schema.Array(item.annotate({ description: itemDescription })).annotate({
    description,
  });

/**
 * The contents of a Preferences file. Decoding it with
 * `onExcessProperty: "error"` also rejects keys the format does not define.
 */
const Preferences = Schema.Struct({
  /** Path to the file holding the resume data */
  resume: ResumePath.annotate({
    description:
      "Path to the .json file of resume data; a relative path starts at the Preferences file's folder. Only its format is checked, not whether the file exists.",
  }),
  /** Base directory of the job-tracking output */
  outputHome: Schema.optionalKey(
    OutputHome.annotate({
      description:
        "Base directory that holds one output directory per job-tracking run; optional. Only its format is checked, not whether the directory exists.",
    }),
  ),
  /** Gmail Label added to every downloaded email once a run succeeds */
  processedLabel: Schema.optionalKey(
    ProcessedLabel.annotate({
      description:
        "Full name of an existing Gmail Label (e.g. Professional/Jobs) that job tracking adds to every downloaded email once a run finishes without a failed step; optional. Only its format is checked, not whether the Label exists.",
    }),
  ),
  /** Facts about the user as a person */
  profile: Schema.Struct({
    personalFacts: describedList(
      PersonalFact,
      "Personal facts about the user that are treated as true when judging a posting's requirements and writing a cover letter; may be empty; no repeats, ignoring case",
      "One personal fact about the user (e.g. US citizen)",
    ),
  }).annotate({
    description: "Facts about the user as a person, not about their work",
  }),
  /** Minimum percentage of posting requirements met for a Medium and a High match */
  matchPercentages: Schema.Struct({
    medium: MatchPercentage.annotate({
      description:
        "Minimum percentage of posting requirements met for a Medium match, from 1 to 100; less than high",
    }),
    high: MatchPercentage.annotate({
      description:
        "Minimum percentage of posting requirements met for a High match, from 1 to 100",
    }),
  }).annotate({
    description:
      "Minimum percentage of posting requirements met for the Medium and High match levels; below medium is Low",
  }),
  /** Maximum number of potential problems allowed for a Medium and a High match */
  matchLimits: Schema.Struct({
    medium: ProblemCount.annotate({
      description:
        "Maximum number of potential problems allowed for a Medium match, from 0 to 10",
    }),
    high: ProblemCount.annotate({
      description:
        "Maximum number of potential problems allowed for a High match, from 0 to 10; less than medium",
    }),
  }).annotate({
    description:
      "Maximum number of potential problems allowed for the Medium and High match levels",
  }),
  /** Senders whose emails are downloaded */
  senders: describedList(
    PreferencesSender,
    "Senders to download emails from: domain names or full addresses; at least one; no repeats, ignoring case",
    "A sender domain (e.g. linkedin.com) or full address (e.g. alerts@ziprecruiter.com)",
  ).check(Schema.isMinLength(1)),
  /** Minimum acceptable hourly rate and yearly salary */
  minimumSalary: Schema.Struct({
    hourly: Schema.Int.check(Schema.isGreaterThanOrEqualTo(50)).annotate({
      description: "Minimum acceptable hourly rate; at least 50",
    }),
    yearly: Schema.Int.check(Schema.isGreaterThanOrEqualTo(104000)).annotate({
      description:
        "Minimum acceptable yearly salary; at least 104000, and at least hourly times 2080",
    }),
  }).annotate({ description: "Minimum acceptable salary" }),
  /** Company names to exclude */
  blacklist: describedList(
    CompanyName,
    "Company names to exclude; may be empty; no repeats, ignoring case",
    "A company name to exclude (e.g. Microsoft)",
  ),
  /** Companies and the alternate names they appear under */
  aliases: Schema.Array(
    Schema.Struct({
      name: CompanyName.annotate({
        description: "The company name (e.g. Microsoft)",
      }),
      aliases: describedList(
        CompanyName,
        "Names the company appears under, other than the group's name; at least one",
        "An alias for the company (e.g. Microsoft, Inc.)",
      ).check(Schema.isMinLength(1)),
    }).annotate({
      description: "A company and the alternate names it appears under",
    }),
  ).annotate({
    description:
      "Company name aliases; may be empty; no name appears twice across all groups, ignoring case",
  }),
  /** Job titles to ignore */
  ignoredTitles: describedList(
    Title,
    "Job titles that downstream processing should ignore; may be empty; no repeats, ignoring case",
    "A job title to ignore (e.g. Engineering Manager, .NET Developer)",
  ),
  /** Reasons offered when blacklisting a company */
  blacklistReasons: describedList(
    Reason,
    "One-click reasons the dashboard offers when blacklisting a company; the dashboard shows them in case-insensitive order; may be empty; no repeats, ignoring case",
    "A reason for blacklisting a company (e.g. Crypto)",
  ),
  /** Reasons offered when ignoring a title */
  ignoredTitleReasons: describedList(
    Reason,
    "One-click reasons the dashboard offers when ignoring a title; the dashboard shows them in case-insensitive order; may be empty; no repeats, ignoring case",
    "A reason for ignoring a title (e.g. Wrong discipline)",
  ),
  /** Topics that make a posting a Low match when they are a primary requirement */
  automaticLow: describedList(
    Topic,
    "Topics that make a posting automatically a Low match when any of them is a primary requirement of the role (not a secondary or nice-to-have one); may be empty; no repeats, ignoring case",
    "A topic to look for in the posting description (e.g. blockchain)",
  ),
  /** California cities that are too far away */
  inStateTooFar: describedList(
    City,
    "California cities that are in state but too far from Los Angeles; may be empty; no repeats, ignoring case",
    "A California city that is too far from Los Angeles (e.g. San Francisco)",
  ),
}).annotate({
  title: "Job Tracking Preferences",
  description: "The job-search preferences of the user",
});

/** The type of a decoded {@link Preferences} value */
type Preferences = typeof Preferences.Type;

export default Preferences;
