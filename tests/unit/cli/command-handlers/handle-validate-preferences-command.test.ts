import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, PlatformError, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import handleValidatePreferencesCommand from "../../../../src/cli/command-handlers/handle-validate-preferences-command.js";
import PreferencesFileReadError from "../../../../src/preferences/preferences-file-read-error.js";
import PreferencesFileParseError from "../../../../src/preferences/preferences-file-parse-error.js";
import PreferencesViolationsError from "../../../../src/preferences/preferences-violations-error.js";
import FilePath from "../../../../src/helpers/file-path.js";
import example from "../../../../preferences.example.json" with { type: "json" };

const path = FilePath.make("./preferences.json");

/** A Preferences file that follows every rule */
const validContents = JSON.stringify(example);

/**
 * Valid JSON that breaks three rules: a missing key, an out-of-range value
 * and a repeat
 */
const invalidContents = JSON.stringify({
  ...example,
  resume: undefined,
  matchPercentages: { medium: 0, high: 80 },
  blacklist: ["Acme", "ACME"],
});

/** The error message, then one line per violation, written to standard error at once */
const violationErrorLines = [
  `❌ Preferences file [${path}] breaks the Preferences rules. Fix each value listed below and try again.`,
  `${path}: blacklist/1 Repeats blacklist/0 ("Acme"), ignoring case`,
  `${path}: matchPercentages/medium Expected a value between 1 and 100`,
  `${path}: resume Missing key`,
];

/**
 * Provides a file system whose `readFileString` returns the given contents,
 * or fails with a `NotFound` system error when `contents` is omitted, so a
 * missing or unreadable Preferences file can be simulated. Nothing else in it
 * exists, so a check of the resume file would fail.
 */
const provideTestDoubles = (contents?: string) =>
  Effect.provide(
    Layer.mergeAll(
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
      TestConsole.layer,
    ),
  );

describe("handleValidatePreferencesCommand", () => {
  it.effect(
    "should write the status message to standard error and nothing to standard out when the Preferences file is valid",
    () =>
      Effect.gen(function* () {
        yield* handleValidatePreferencesCommand(path, false).pipe(
          provideTestDoubles(validContents),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `✅ Preferences file [${path}] is valid.`,
        ]);
      }),
  );

  it.effect(
    "should print nothing when the Preferences file is valid and quiet is set",
    () =>
      Effect.gen(function* () {
        yield* handleValidatePreferencesCommand(path, true).pipe(
          provideTestDoubles(validContents),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          false,
        ).pipe(provideTestDoubles(), Effect.flip);

        expect(failure._tag).toBe("PreferencesFileReadError");
        expect(failure).toBeInstanceOf(PreferencesFileReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(70);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read Preferences file [${path}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Preferences file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          false,
        ).pipe(provideTestDoubles("not json{"), Effect.flip);

        expect(failure._tag).toBe("PreferencesFileParseError");
        expect(failure).toBeInstanceOf(PreferencesFileParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(71);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Preferences file [${path}] is not valid JSON. Fix the JSON and try again.`,
        ]);
      }),
  );

  it.effect(
    "should fail without writing the status message when quiet is set and the Preferences file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          true,
        ).pipe(provideTestDoubles("not json{"), Effect.flip);

        expect(failure).toBeInstanceOf(PreferencesFileParseError);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Preferences file [${path}] is not valid JSON. Fix the JSON and try again.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and list every violation when the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          false,
        ).pipe(provideTestDoubles(invalidContents), Effect.flip);

        expect(failure._tag).toBe("PreferencesViolationsError");
        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(72);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          violationErrorLines.join("\n"),
        ]);
      }),
  );

  it.effect(
    "should still list every violation when quiet is set and the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          true,
        ).pipe(provideTestDoubles(invalidContents), Effect.flip);

        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          violationErrorLines.join("\n"),
        ]);
      }),
  );

  it.effect("should never look for the resume file or the output home", () =>
    Effect.gen(function* () {
      yield* handleValidatePreferencesCommand(path, false).pipe(
        Effect.provide(
          Layer.mergeAll(
            FileSystem.layerNoop({
              readFileString: () => Effect.succeed(validContents),
              exists: () => Effect.die("exists was called"),
              stat: () => Effect.die("stat was called"),
              access: () => Effect.die("access was called"),
            }),
            TestConsole.layer,
          ),
        ),
      );

      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        `✅ Preferences file [${path}] is valid.`,
      ]);
    }),
  );
});
