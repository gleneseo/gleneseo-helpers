import { assert, describe, expect, it } from "@effect/vitest";
import {
  Effect,
  FileSystem,
  Layer,
  Path,
  PlatformError,
  Runtime,
} from "effect";
import { TestConsole } from "effect/testing";
import handleValidatePreferencesCommand from "../../../../src/cli/command-handlers/handle-validate-preferences-command.js";
import PreferencesFileReadError from "../../../../src/preferences/preferences-file-read-error.js";
import PreferencesFileParseError from "../../../../src/preferences/preferences-file-parse-error.js";
import PreferencesViolationsError from "../../../../src/preferences/preferences-violations-error.js";
import FilePath from "../../../../src/helpers/file-path.js";
import WellKnownFileLocator from "../../../../src/config/well-known-file-locator.js";

const path = FilePath.make("/config/preferences.json");

/** A Preferences file that follows every rule */
const valid = {
  resume: "/path/to/resume.json",
  matchPercentages: { medium: 60, high: 80 },
  matchLimits: { medium: 4, high: 2 },
  domains: ["@linkedin.com"],
  minimumSalary: { hourly: 85, yearly: 180000 },
};
const validContents = JSON.stringify(valid);

/** Valid JSON that breaks two rules: a missing key and an out-of-range value */
const invalidContents = JSON.stringify({
  ...valid,
  resume: undefined,
  matchPercentages: { medium: 0, high: 80 },
});

const violationErrorLines = [
  `❌ Preferences file [${path}] is invalid. Fix each field listed below and try again:`,
  "resume Missing key",
  "matchPercentages/medium Expected a value between 1 and 100",
];

/** A `NotFound` system error for the given file system method and path */
const notFound = (method: string, pathOrDescriptor: string) =>
  PlatformError.systemError({
    _tag: "NotFound",
    module: "FileSystem",
    method,
    pathOrDescriptor,
  });

/**
 * Provides a file system whose `readFileString` returns the given contents,
 * or fails with a `NotFound` system error when `contents` is omitted, so a
 * missing or unreadable Preferences file can be simulated. Only the valid
 * Preferences file's resume exists in it as a regular file.
 */
const provideTestDoubles = (contents?: string) =>
  Effect.provide(
    WellKnownFileLocator.layerWith(() => FilePath.make("/home/test")).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          FileSystem.layerNoop({
            readFileString: (filePath) =>
              contents === undefined
                ? Effect.fail(notFound("readFileString", filePath))
                : Effect.succeed(contents),
            stat: (filePath) =>
              filePath === valid.resume
                ? Effect.succeed({ type: "File" } as FileSystem.File.Info)
                : Effect.fail(notFound("stat", filePath)),
          }),
          Path.layer,
          TestConsole.layer,
        ),
      ),
    ),
  );

describe("handleValidatePreferencesCommand", () => {
  it.effect(
    "should print a success message to standard out when the Preferences file is valid JSON",
    () =>
      Effect.gen(function* () {
        yield* handleValidatePreferencesCommand(path, false).pipe(
          provideTestDoubles(validContents),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, [
          `✅ Preferences file [${path}] is valid.`,
        ]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      }),
  );

  it.effect(
    "should print nothing when the Preferences file is valid JSON and quiet is set",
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
    "should fail without printing the success message when quiet is set and the Preferences file is not valid JSON",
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
        assert.deepStrictEqual(
          yield* TestConsole.errorLines,
          violationErrorLines,
        );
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
        assert.deepStrictEqual(
          yield* TestConsole.errorLines,
          violationErrorLines,
        );
      }),
  );

  it.effect(
    "should list a missing resume file as a violation when the Preferences file follows the schema",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidatePreferencesCommand(
          path,
          false,
        ).pipe(
          provideTestDoubles(
            JSON.stringify({ ...valid, resume: "resume.json" }),
          ),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Preferences file [${path}] is invalid. Fix each field listed below and try again:`,
          "resume No resume file found at /config/resume.json",
        ]);
      }),
  );
});
