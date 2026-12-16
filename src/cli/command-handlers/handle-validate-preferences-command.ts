import { Array, Effect, FileSystem, Schema } from "effect";
import printBanner from "../print-banner.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import FilePath from "../../helpers/file-path.js";
import PreferencesFileReadError from "../../preferences/preferences-file-read-error.js";
import PreferencesFileParseError from "../../preferences/preferences-file-parse-error.js";
import PreferencesViolationsError from "../../preferences/preferences-violations-error.js";
import findPreferencesViolations from "../../preferences/find-preferences-violations.js";
import formatPreferencesViolation from "../../preferences/format-preferences-violation.js";

/**
 * The domain errors that can end a {@link handleValidatePreferencesCommand}
 * run. Each carries a distinct `Runtime.errorExitCode` so the process exits
 * with a code specific to the failure that occurred.
 */
type ValidatePreferencesError =
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError;

/**
 * Reads the Preferences file at the given path and checks that it contains
 * valid JSON that follows every Preferences rule, printing the banner and a
 * status message when it does, and, for a domain error, a human-readable
 * message (followed by one line per violation) before failing with it. Only
 * the format of the values is checked: the resume file, the output home and
 * the processed Label are never looked for.
 *
 * @param path - Path to the Preferences file to validate
 * @param quiet - When true, suppresses the banner and the status message;
 * errors and violations are still printed
 * @returns An effect that resolves once the Preferences file has been
 * validated, or fails with the {@link ValidatePreferencesError} that stopped
 * it, after logging why
 */
const handleValidatePreferencesCommand: (
  path: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void, ValidatePreferencesError, FileSystem.FileSystem> = (
  path,
  quiet,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;

    const logStatus = makeLogStatus(quiet);

    yield* printBanner(quiet);

    const text = yield* fileSystem
      .readFileString(path)
      .pipe(
        Effect.mapError(
          (cause) => new PreferencesFileReadError({ path, cause }),
        ),
      );

    const json = yield* Schema.decodeUnknownEffect(
      Schema.fromJsonString(Schema.Unknown),
    )(text).pipe(
      Effect.mapError(
        (cause) => new PreferencesFileParseError({ path, cause }),
      ),
    );

    const violations = findPreferencesViolations(json);

    if (Array.isReadonlyArrayNonEmpty(violations)) {
      return yield* new PreferencesViolationsError({ path, violations });
    }

    yield* logStatus(`✅ Preferences file [${path}] is valid.`);
  }).pipe(
    Effect.withSpan("validate-preferences-command"),
    Effect.catchTags({
      PreferencesFileReadError: logAndFail(
        (e) =>
          `❌ Could not read Preferences file [${e.path}]. Make sure the file exists and is readable.`,
      ),
      PreferencesFileParseError: logAndFail(
        (e) =>
          `❌ Preferences file [${e.path}] is not valid JSON. Fix the JSON and try again.`,
      ),
      PreferencesViolationsError: logAndFail((e) =>
        [
          `❌ Preferences file [${e.path}] breaks the Preferences rules. Fix each value listed below and try again.`,
          ...e.violations.map(formatPreferencesViolation(e.path)),
        ].join("\n"),
      ),
    }),
  );

export default handleValidatePreferencesCommand;
