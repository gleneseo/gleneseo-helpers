import { Schema } from "effect";

/**
 * The check behind JSON Schema's `uri` format: an absolute URI, which starts
 * with a scheme and parses as a URL
 */
const isUri = Schema.makeFilter(
  (url: string) => /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(url) && URL.canParse(url),
  { expected: "an absolute URI" },
);

/**
 * The check behind JSON Schema's `date-time` format: an RFC 3339 date and
 * time with a time zone (e.g. `2026-12-02T16:04:14.000Z`)
 */
const isDateTime = Schema.isPattern(
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[Tt]([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?([Zz]|[+-]([01]\d|2[0-3]):[0-5]\d)$/u,
  { expected: "an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z)" },
);

/**
 * One posting taken from a Job posting email. It mirrors job-tracking's job
 * postings JSON schema, and its fields are declared in the order they are
 * printed.
 */
const ParsedPosting = Schema.Struct({
  /** The posting's title */
  title: Schema.String,
  /** The posting's URL exactly as it appeared in the email */
  url: Schema.String.check(isUri),
  /** The name of the company posting the job */
  company: Schema.String,
  /** The subject of the Job posting email */
  subject: Schema.String,
  /** When the Job posting email was received (UTC) */
  receivedAt: Schema.String.check(isDateTime),
  /** Whether the whole salary range falls below the minimum for its pay period */
  lowSalary: Schema.Boolean,
  /** Whether the posting is labeled hybrid */
  hybrid: Schema.Boolean,
  /** Whether the posting is labeled remote */
  remote: Schema.Boolean,
  /** Whether the posting is labeled in office */
  inOffice: Schema.Boolean,
  /** Whether the posting's location is in a US state other than California */
  outOfState: Schema.Boolean,
  /** Whether the posting is in a California city that is too far */
  inStateTooFar: Schema.Boolean,
  /** Whether the posting's title contains an ignored title */
  ignoredTitle: Schema.Boolean,
  /** The salary the email shows, left out when it shows none */
  salary: Schema.optionalKey(Schema.String),
  /** The posting's location, or `Unspecified` */
  location: Schema.String,
  /** Whether the posting's company is Blacklisted */
  blacklisted: Schema.Boolean,
});

/** The type of a {@link ParsedPosting} value */
type ParsedPosting = typeof ParsedPosting.Type;

export default ParsedPosting;
