import { assert, describe, expect, it } from "@effect/vitest";
import {
  Effect,
  FileSystem,
  Layer,
  PlatformError,
  Runtime,
  Struct,
} from "effect";
import { TestConsole } from "effect/testing";
import handleValidateJobPostingsCommand from "../../../../src/cli/command-handlers/handle-validate-job-postings-command.js";
import JobPostingsFileReadError from "../../../../src/job-postings-file/job-postings-file-read-error.js";
import JobPostingsFileParseError from "../../../../src/job-postings-file/job-postings-file-parse-error.js";
import JobPostingsViolationsError from "../../../../src/job-postings-file/job-postings-violations-error.js";
import FilePath from "../../../../src/helpers/file-path.js";

const path = FilePath.make("./job-postings.json");

/** A Parsed posting that follows the Parsed posting schema */
const posting = {
  title: "Senior Software Engineer",
  url: "https://example.com/jobs/1",
  company: "Example Corp",
  subject: "New jobs for you",
  receivedAt: "2026-12-02T16:04:14.000Z",
  lowSalary: false,
  hybrid: false,
  remote: true,
  inOffice: false,
  outOfState: false,
  inStateTooFar: false,
  ignoredTitle: false,
  location: "Remote",
  blacklisted: false,
};

const untitled = Struct.omit(posting, ["title"]);
const unflagged = Struct.omit(posting, ["blacklisted"]);

/**
 * A Job postings file whose Parsed postings break the schema four ways: a
 * missing title, an extra key, a URL that is not a URI and a missing
 * blacklisted flag
 */
const invalidContents = JSON.stringify([
  untitled,
  { ...posting, extra: true },
  { ...posting, url: "not a url" },
  unflagged,
]);

/** The error message, then one line per violation, written to standard error at once */
const violationErrorLines = [
  `❌ Job postings file [${path}] breaks the Parsed posting schema. Fix each value listed below and try again.`,
  `${path}: 0/title Missing key`,
  `${path}: 1/extra Expected no excess property`,
  `${path}: 2/url Expected an absolute URI`,
  `${path}: 3/blacklisted Missing key`,
].join("\n");

/**
 * Provides a file system whose `readFileString` returns the given contents,
 * or fails with a `NotFound` system error when `contents` is omitted, so a
 * missing or unreadable Job postings file can be simulated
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

describe("handleValidateJobPostingsCommand", () => {
  it.effect(
    "should write the status message to standard error and nothing to standard out when the Job postings file is valid",
    () =>
      Effect.gen(function* () {
        yield* handleValidateJobPostingsCommand(path, false).pipe(
          provideTestDoubles(JSON.stringify([posting])),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `✅ Job postings file [${path}] is valid.`,
        ]);
      }),
  );

  it.effect("should accept a Job postings file that holds []", () =>
    Effect.gen(function* () {
      yield* handleValidateJobPostingsCommand(path, false).pipe(
        provideTestDoubles("[]"),
      );

      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        `✅ Job postings file [${path}] is valid.`,
      ]);
    }),
  );

  it.effect(
    "should print nothing when the Job postings file is valid and quiet is set",
    () =>
      Effect.gen(function* () {
        yield* handleValidateJobPostingsCommand(path, true).pipe(
          provideTestDoubles(JSON.stringify([posting])),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Job postings file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidateJobPostingsCommand(
          path,
          false,
        ).pipe(provideTestDoubles(), Effect.flip);

        expect(failure._tag).toBe("JobPostingsFileReadError");
        expect(failure).toBeInstanceOf(JobPostingsFileReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(90);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read Job postings file [${path}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Job postings file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidateJobPostingsCommand(
          path,
          false,
        ).pipe(provideTestDoubles("not json{"), Effect.flip);

        expect(failure._tag).toBe("JobPostingsFileParseError");
        expect(failure).toBeInstanceOf(JobPostingsFileParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(91);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Job postings file [${path}] is not valid JSON. Fix the JSON and try again.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code when the Job postings file holds an object rather than an array",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidateJobPostingsCommand(
          path,
          false,
        ).pipe(provideTestDoubles(JSON.stringify(posting)), Effect.flip);

        expect(failure).toBeInstanceOf(JobPostingsViolationsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(92);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          [
            `❌ Job postings file [${path}] breaks the Parsed posting schema. Fix each value listed below and try again.`,
            `${path}: (root) Expected array`,
          ].join("\n"),
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and list every violation when the Parsed postings break the schema",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidateJobPostingsCommand(
          path,
          false,
        ).pipe(provideTestDoubles(invalidContents), Effect.flip);

        expect(failure._tag).toBe("JobPostingsViolationsError");
        expect(failure).toBeInstanceOf(JobPostingsViolationsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(92);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          violationErrorLines,
        ]);
      }),
  );

  it.effect("should list more than ten violations in full", () =>
    Effect.gen(function* () {
      yield* handleValidateJobPostingsCommand(path, true).pipe(
        provideTestDoubles(
          JSON.stringify(Array.from({ length: 12 }, () => untitled)),
        ),
        Effect.flip,
      );

      const [message = ""] = yield* TestConsole.errorLines;
      const lines = String(message).split("\n");

      expect(lines).toHaveLength(13);
      expect(lines.at(-1)).toBe(`${path}: 11/title Missing key`);
    }),
  );

  it.effect(
    "should still list every violation when quiet is set and the Parsed postings break the schema",
    () =>
      Effect.gen(function* () {
        const failure = yield* handleValidateJobPostingsCommand(
          path,
          true,
        ).pipe(provideTestDoubles(invalidContents), Effect.flip);

        expect(failure).toBeInstanceOf(JobPostingsViolationsError);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          violationErrorLines,
        ]);
      }),
  );
});
