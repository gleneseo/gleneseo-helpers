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

/**
 * Decodes UTF-8 and throws on an invalid byte sequence, as Python's
 * `read_text(encoding="utf-8")` raises. Like Effect's `readFileString`, it
 * drops a leading byte order mark.
 */
const strictUtf8 = new TextDecoder("utf-8", { fatal: true });

/** How {@link parseJobPostingEmailFile} reads the email file */
interface ReadOptions {
  /**
   * When true, an email file that is not valid UTF-8 fails with
   * {@link EmailFileReadError}, as in job-tracking; otherwise each invalid
   * byte sequence becomes U+FFFD
   */
  readonly strictUtf8?: boolean;
}

/**
 * Reads one Job posting email file and parses it into its Parsed postings,
 * checked against the Parsed posting schema. An unsupported file type fails
 * before the file is read, as job-tracking does.
 *
 * @param path - The path of the email file (`.txt` or `.html`)
 * @param rules - The parts of the Preferences file that set the flags
 * @param companyNames - The names in the `Company` column of the Job postings CSV
 * @param options - How the email file is read
 * @returns An effect that resolves to the Parsed postings, with the number of
 * Job links of an email that went to the Built In parser, or fails with
 * {@link UnsupportedEmailFileTypeError}, {@link EmailFileReadError},
 * {@link UnknownSenderError}, {@link MissingEmailHeaderError} or
 * {@link ParsedPostingSchemaError}
 */
const parseJobPostingEmailFile: (
  path: typeof FilePath.Type,
  rules: ParsingRules,
  companyNames: readonly string[],
  options?: ReadOptions,
) => Effect.Effect<
  ParsedEmail,
  | UnsupportedEmailFileTypeError
  | EmailFileReadError
  | UnknownSenderError
  | MissingEmailHeaderError
  | ParsedPostingSchemaError,
  FileSystem.FileSystem
> = Effect.fn("parse-job-posting-email-file")(function* (
  path,
  rules,
  companyNames,
  options = {},
) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* checkEmailFileType(path);
  const readFailed = (cause: unknown) =>
    new EmailFileReadError({ path, cause });
  const text = yield* options.strictUtf8 === true
    ? fileSystem.readFile(path).pipe(
        Effect.mapError(readFailed),
        Effect.flatMap((bytes) =>
          Effect.try({
            try: () => strictUtf8.decode(bytes),
            catch: readFailed,
          }),
        ),
      )
    : fileSystem.readFileString(path).pipe(Effect.mapError(readFailed));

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
});

export default parseJobPostingEmailFile;
