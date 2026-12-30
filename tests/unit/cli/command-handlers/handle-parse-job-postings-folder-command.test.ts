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
import handleParseJobPostingsFolderCommand from "../../../../src/cli/command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../../../src/helpers/file-path.js";
import EmailsFolderNotFoundError from "../../../../src/job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../../../src/job-posting-emails/job-postings-csv-not-found-error.js";
import OutputDirectoryNotFoundError from "../../../../src/job-posting-emails/output-directory-not-found-error.js";
import PreferencesFileParseError from "../../../../src/preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../../../src/preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../../../src/preferences/preferences-violations-error.js";
import {
  invalidPreferencesContents,
  invalidPreferencesErrorLines,
  validPreferencesContents,
} from "../../../support/preferences-fixtures.js";

const outputDirectory = FilePath.make("./output");
const emailsFolder = FilePath.make("output/emails");
const preferencesFile = FilePath.make("./preferences.json");
const jobPostingsCsv = FilePath.make("./job-postings.csv");

/** The kind of entry at a path; `Unreadable` fails its stat with `PermissionDenied` */
type Kind = "File" | "Directory" | "Unreadable";

/** The paths of a run whose inputs are all valid, with their kinds */
const validPaths: Record<string, Kind> = {
  [emailsFolder]: "Directory",
  [outputDirectory]: "Directory",
  [jobPostingsCsv]: "File",
};

/** Fails a write as a defect, so a test fails if the handler writes anything */
const noWrites = () => Effect.die(new Error("the handler must not write"));

/** Fails a stat with a system error of the given tag */
const statFailure = (tag: "NotFound" | "PermissionDenied", path: string) =>
  Effect.fail(
    PlatformError.systemError({
      _tag: tag,
      module: "FileSystem",
      method: "stat",
      pathOrDescriptor: path,
    }),
  );

/**
 * Provides a test console and a file system in which only the given paths
 * exist, with the given kinds (an `Unreadable` path fails its stat with a
 * `PermissionDenied` system error), and which dies on any write, so the handler
 * is proven to create, write or remove nothing. Reading the Preferences file
 * returns the given contents, or fails with a `NotFound` system error when
 * they are `null`.
 */
const provideTestDoubles = (
  paths: Record<string, Kind> = validPaths,
  preferencesContents: string | null = validPreferencesContents,
) =>
  Effect.provide(
    Layer.mergeAll(
      FileSystem.layerNoop({
        readFileString: (path) =>
          path === preferencesFile && preferencesContents !== null
            ? Effect.succeed(preferencesContents)
            : Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "readFileString",
                  pathOrDescriptor: path,
                }),
              ),
        stat: (path) =>
          !(path in paths)
            ? statFailure("NotFound", path)
            : paths[path] === "Unreadable"
              ? statFailure("PermissionDenied", path)
              : // a test double needs only the type of the stat result
                Effect.succeed({ type: paths[path] } as FileSystem.File.Info),
        makeDirectory: noWrites,
        writeFile: noWrites,
        writeFileString: noWrites,
        remove: noWrites,
        rename: noWrites,
      }),
      TestConsole.layer,
      Path.layer,
    ),
  );

/** Runs the handler with the three paths and the quiet flag */
const run = (quiet = false) =>
  handleParseJobPostingsFolderCommand(
    outputDirectory,
    preferencesFile,
    jobPostingsCsv,
    quiet,
  );

const preferencesFileUnreadable = `❌ Could not read Preferences file [${preferencesFile}]. Make sure the file exists and is readable.`;

const preferencesFileNotJson = `❌ Preferences file [${preferencesFile}] is not valid JSON. Fix the JSON and try again.`;

/** The error message, then one line per violation, written to standard error at once */
const preferencesViolations =
  invalidPreferencesErrorLines(preferencesFile).join("\n");

const notImplemented =
  "⚠️ The parse-job-postings-folder Helper is not implemented yet, so it parsed nothing and wrote no file.";

const emailsFolderNotFound = `❌ Emails folder [${emailsFolder}] is not an existing folder, or cannot be read. Save the Job posting emails into the "emails" folder of the Output directory with the gmail Helper first.`;

const outputDirectoryNotFound = `❌ Output directory [${outputDirectory}] is not an existing folder, or cannot be read. Create the folder first; the Helper never creates it.`;

const jobPostingsCsvNotFound = `❌ Job postings CSV [${jobPostingsCsv}] is not an existing file, or cannot be read. Save the Job postings CSV printed by job-postings and pass its path.`;

describe("handleParseJobPostingsFolderCommand", () => {
  it.effect(
    "should write only the not-implemented status message to standard error and nothing to standard out",
    () =>
      Effect.gen(function* () {
        yield* run().pipe(provideTestDoubles());

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [notImplemented]);
      }),
  );

  it.effect("should print nothing when quiet is set", () =>
    Effect.gen(function* () {
      yield* run(true).pipe(provideTestDoubles());

      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the Output directory has no emails folder",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            [outputDirectory]: "Directory",
            [jobPostingsCsv]: "File",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(100);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the emails path in the Output directory is a file",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [emailsFolder]: "File" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(100);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the emails folder cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [emailsFolder]: "Unreadable" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(100);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryNotFoundError without creating it when the Output directory does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            [emailsFolder]: "Directory",
            [jobPostingsCsv]: "File",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(101);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputDirectoryNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryNotFoundError when the Output directory path is a file",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [outputDirectory]: "File" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(101);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputDirectoryNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the emails folder and the Job postings CSV are both missing",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ [outputDirectory]: "Directory" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with JobPostingsCsvNotFoundError when the Job postings CSV does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            [emailsFolder]: "Directory",
            [outputDirectory]: "Directory",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(102);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          jobPostingsCsvNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with JobPostingsCsvNotFoundError when the Job postings CSV path is a folder",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [jobPostingsCsv]: "Directory" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(102);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          jobPostingsCsvNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryNotFoundError when the Output directory and the Job postings CSV are both missing, even if the emails folder exists",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ [emailsFolder]: "Directory" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputDirectoryNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryNotFoundError when every path is missing",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(provideTestDoubles({}), Effect.flip);

        expect(failure).toBeInstanceOf(OutputDirectoryNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(101);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputDirectoryNotFound,
        ]);
      }),
  );

  it.effect("should still print the error message when quiet is set", () =>
    Effect.gen(function* () {
      const failure = yield* run(true).pipe(
        provideTestDoubles({ ...validPaths, [jobPostingsCsv]: "Directory" }),
        Effect.flip,
      );

      expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        jobPostingsCsvNotFound,
      ]);
    }),
  );

  it.effect(
    "should fail with PreferencesFileReadError when the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles(validPaths, null),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(70);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          preferencesFileUnreadable,
        ]);
      }),
  );

  it.effect(
    "should fail with PreferencesFileParseError when the Preferences file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles(validPaths, "not json{"),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(71);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          preferencesFileNotJson,
        ]);
      }),
  );

  it.effect(
    "should fail with PreferencesViolationsError and list every violation when the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles(validPaths, invalidPreferencesContents),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(72);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          preferencesViolations,
        ]);
      }),
  );

  it.effect(
    "should fail with JobPostingsCsvNotFoundError when both the Job postings CSV and the Preferences file are bad",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles(
            { ...validPaths, [jobPostingsCsv]: "Directory" },
            invalidPreferencesContents,
          ),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          jobPostingsCsvNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryNotFoundError when every path is missing and the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({}, null),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputDirectoryNotFound,
        ]);
      }),
  );

  it.effect(
    "should still list every violation when quiet is set and the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* run(true).pipe(
          provideTestDoubles(validPaths, invalidPreferencesContents),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          preferencesViolations,
        ]);
      }),
  );
});
