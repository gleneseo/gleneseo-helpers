import { Effect, FileSystem } from "effect";
import type FilePath from "../helpers/file-path.js";
import EmailFileReadError from "./email-file-read-error.js";
import type MissingEmailHeaderError from "./missing-email-header-error.js";
import parseJobPostingEmail, {
  checkEmailFileType,
  type ParsedEmail,
} from "./parse-job-posting-email.js";
import type ParsedPostingSchemaError from "./parsed-posting-schema-error.js";
import type ParsingRules from "./parsing-rules.js";
import type UnknownSenderError from "./unknown-sender-error.js";
import type UnsupportedEmailFileTypeError from "./unsupported-email-file-type-error.js";
import validateParsedPostings from "./validate-parsed-postings.js";

/** The domain errors that can stop one Job posting email file from being parsed */
type JobPostingEmailFileError =
  | EmailFileReadError
  | UnsupportedEmailFileTypeError
  | UnknownSenderError
  | MissingEmailHeaderError
  | ParsedPostingSchemaError;

/**
 * Reads one Job posting email file, parses it and checks its Parsed postings
 * against the Parsed posting schema. It does no logging.
 *
 * @param path - Path to the Job posting email file (`.txt` or `.html`)
 * @param rules - The parts of the Preferences file that set the flags
 * @param companyNames - The names in the `Company` column of the Job postings CSV
 * @returns An effect that resolves to the Parsed postings, with the number of
 * Job links of an email that went to the Built In parser, or fails with the
 * {@link JobPostingEmailFileError} that stopped it
 */
const parseJobPostingEmailFile: (
  path: typeof FilePath.Type,
  rules: ParsingRules,
  companyNames: readonly string[],
) => Effect.Effect<
  ParsedEmail,
  JobPostingEmailFileError,
  FileSystem.FileSystem
> = Effect.fn("parse-job-posting-email-file")(
  function* (path, rules, companyNames) {
    const fileSystem = yield* FileSystem.FileSystem;

    // An unsupported file type fails before the file is read, as job-tracking
    // does
    yield* checkEmailFileType(path);
    const text = yield* fileSystem
      .readFileString(path)
      .pipe(
        Effect.mapError((cause) => new EmailFileReadError({ path, cause })),
      );

    const { postings, jobLinks } = yield* parseJobPostingEmail(
      path,
      text,
      rules,
      companyNames,
    );

    return {
      postings: yield* validateParsedPostings(path, postings),
      jobLinks,
    };
  },
);

export type { JobPostingEmailFileError };
export default parseJobPostingEmailFile;
