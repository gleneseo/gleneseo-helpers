import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, PlatformError } from "effect";
import loadPreferences from "../../../src/preferences/load-preferences.js";
import PreferencesFileReadError from "../../../src/preferences/preferences-file-read-error.js";
import PreferencesFileParseError from "../../../src/preferences/preferences-file-parse-error.js";
import PreferencesViolationsError from "../../../src/preferences/preferences-violations-error.js";
import FilePath from "../../../src/helpers/file-path.js";
import example from "../../../preferences.example.json" with { type: "json" };

const path = FilePath.make("/home/user/preferences.json");

/**
 * Provides a file system whose `readFileString` returns the given contents,
 * or fails with a `NotFound` system error when `contents` is omitted
 */
const provideFileSystem = (contents?: string) =>
  Effect.provide(
    FileSystem.layerNoop({
      readFileString: (filePath) =>
        contents === undefined
          ? Effect.fail(
              PlatformError.systemError({
                _tag: "NotFound",
                module: "FileSystem",
                method: "readFileString",
                pathOrDescriptor: filePath,
              }),
            )
          : Effect.succeed(contents),
    }),
  );

describe("loadPreferences", () => {
  it.effect(
    "should return the Preferences when the file follows every Preferences rule",
    () =>
      Effect.gen(function* () {
        const preferences = yield* loadPreferences(path).pipe(
          provideFileSystem(JSON.stringify(example)),
        );

        assert.deepStrictEqual<unknown>(preferences, example);
      }),
  );

  it.effect(
    "should fail with PreferencesFileReadError when the file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadPreferences(path).pipe(
          provideFileSystem(),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileReadError);
        expect(failure.path).toBe(path);
      }),
  );

  it.effect(
    "should fail with PreferencesFileParseError when the file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadPreferences(path).pipe(
          provideFileSystem("not json{"),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileParseError);
        expect(failure.path).toBe(path);
      }),
  );

  it.effect(
    "should fail with PreferencesViolationsError listing every violation when the file breaks the Preferences rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadPreferences(path).pipe(
          provideFileSystem(
            JSON.stringify({
              ...example,
              resume: undefined,
              blacklist: ["Acme", "ACME"],
            }),
          ),
          Effect.flip,
        );

        assert.instanceOf(failure, PreferencesViolationsError);
        expect(failure.path).toBe(path);
        assert.deepStrictEqual(
          failure.violations.map(({ path, message }) => [path, message]),
          [
            [["blacklist", 1], 'Repeats blacklist/0 ("Acme"), ignoring case'],
            [["resume"], "Missing key"],
          ],
        );
      }),
  );
});
