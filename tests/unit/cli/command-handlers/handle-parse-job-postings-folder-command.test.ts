import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, PlatformError, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import handleParseJobPostingsFolderCommand from "../../../../src/cli/command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../../../src/helpers/file-path.js";
import EmailsFolderNotFoundError from "../../../../src/job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../../../src/job-posting-emails/job-postings-csv-not-found-error.js";
import OutputFolderNotFoundError from "../../../../src/job-posting-emails/output-folder-not-found-error.js";

const emailsFolder = FilePath.make("./emails");
const outputFolder = FilePath.make("./job-postings");
const preferencesFile = FilePath.make("./preferences.json");
const jobPostingsCsv = FilePath.make("./job-postings.csv");

type Kind = "File" | "Directory";

/** The paths of a run whose inputs are all valid, with their kinds */
const validPaths: Record<string, Kind> = {
  [emailsFolder]: "Directory",
  [outputFolder]: "Directory",
  [jobPostingsCsv]: "File",
};

/** Fails a write as a defect, so a test fails if the handler writes anything */
const noWrites = () => Effect.die("the handler must not write");

/**
 * Provides a test console and a file system in which only the given paths
 * exist, with the given kinds, and which dies on any write, so the handler
 * is proven to create, write or remove nothing
 */
const provideTestDoubles = (paths: Record<string, Kind> = validPaths) =>
  Effect.provide(
    Layer.mergeAll(
      FileSystem.layerNoop({
        stat: (path) =>
          path in paths
            ? // a test double needs only the type of the stat result
              Effect.succeed({ type: paths[path] } as FileSystem.File.Info)
            : Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "stat",
                  pathOrDescriptor: path,
                }),
              ),
        makeDirectory: noWrites,
        writeFile: noWrites,
        writeFileString: noWrites,
        remove: noWrites,
        rename: noWrites,
      }),
      TestConsole.layer,
    ),
  );

/** Runs the handler with the four paths and the quiet flag */
const run = (quiet = false) =>
  handleParseJobPostingsFolderCommand(
    emailsFolder,
    outputFolder,
    preferencesFile,
    jobPostingsCsv,
    quiet,
  );

const notImplemented =
  "⚠️ The parse-job-postings-folder Helper is not implemented yet, so it parsed nothing and wrote no file.";

const emailsFolderNotFound = `❌ Emails folder [${emailsFolder}] does not exist or is not a folder. Pass the folder the gmail Helper saved the Job posting emails into.`;

const outputFolderNotFound = `❌ Output folder [${outputFolder}] does not exist or is not a folder. Create the folder first; the Helper never creates it.`;

const jobPostingsCsvNotFound = `❌ Job postings CSV [${jobPostingsCsv}] does not exist or is not a file. Save the Job postings CSV printed by job-postings and pass its path.`;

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
    "should fail with EmailsFolderNotFoundError when the Emails folder does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            [outputFolder]: "Directory",
            [jobPostingsCsv]: "File",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(62);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the Emails folder path is a file",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [emailsFolder]: "File" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(62);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputFolderNotFoundError without creating it when the output folder does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            [emailsFolder]: "Directory",
            [jobPostingsCsv]: "File",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(63);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputFolderNotFoundError when the output folder path is a file",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ ...validPaths, [outputFolder]: "File" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(63);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputFolderNotFound,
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
            [outputFolder]: "Directory",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(64);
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
        expect(Runtime.getErrorExitCode(failure)).toBe(64);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          jobPostingsCsvNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with OutputFolderNotFoundError when both the output folder and the Job postings CSV are missing",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ [emailsFolder]: "Directory" }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          outputFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when every path is missing",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(provideTestDoubles({}), Effect.flip);

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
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
});
