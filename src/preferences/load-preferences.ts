import { Array, Effect, FileSystem, Schema } from "effect";
import type FilePath from "../helpers/file-path.js";
import findPreferencesViolations from "./find-preferences-violations.js";
import Preferences from "./preferences.js";
import PreferencesFileParseError from "./preferences-file-parse-error.js";
import PreferencesFileReadError from "./preferences-file-read-error.js";
import PreferencesViolationsError from "./preferences-violations-error.js";

/**
 * Reads the Preferences file at the given path, parses its JSON and checks it
 * against every Preferences rule. Only the format of the values is checked:
 * the resume file, the output home and the processed Label are never looked
 * for.
 *
 * @param path - Path to the Preferences file
 * @returns An effect that resolves to the decoded Preferences, or fails with
 * {@link PreferencesFileReadError} when the file cannot be read,
 * {@link PreferencesFileParseError} when it is not valid JSON, or
 * {@link PreferencesViolationsError} when it breaks one or more rules
 */
const loadPreferences: (
  path: typeof FilePath.Type,
) => Effect.Effect<
  Preferences,
  | PreferencesFileReadError
  | PreferencesFileParseError
  | PreferencesViolationsError,
  FileSystem.FileSystem
> = Effect.fn("load-preferences")(function* (path) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem
    .readFileString(path)
    .pipe(
      Effect.mapError((cause) => new PreferencesFileReadError({ path, cause })),
    );

  const json = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Unknown),
  )(text).pipe(
    Effect.mapError((cause) => new PreferencesFileParseError({ path, cause })),
  );

  const violations = findPreferencesViolations(json);

  if (Array.isReadonlyArrayNonEmpty(violations)) {
    return yield* new PreferencesViolationsError({ path, violations });
  }

  // With no violations the input matches the schema, so decoding cannot fail
  return yield* Schema.decodeUnknownEffect(Preferences)(json).pipe(
    Effect.orDie,
  );
});

export default loadPreferences;
