import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, PlatformError, Struct } from "effect";
import loadJobPostings from "../../../src/job-postings-file/load-job-postings.js";
import JobPostingsFileReadError from "../../../src/job-postings-file/job-postings-file-read-error.js";
import JobPostingsFileParseError from "../../../src/job-postings-file/job-postings-file-parse-error.js";
import JobPostingsViolationsError from "../../../src/job-postings-file/job-postings-violations-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/job-postings.json");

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
  salary: "$180K - $220K",
  location: "Remote",
  blacklisted: false,
};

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

describe("loadJobPostings", () => {
  it.effect(
    "should return the Parsed postings when the file follows the Parsed posting schema",
    () =>
      Effect.gen(function* () {
        const postings = yield* loadJobPostings(path).pipe(
          provideFileSystem(JSON.stringify([posting, posting])),
        );

        assert.deepStrictEqual<unknown>(postings, [posting, posting]);
      }),
  );

  it.effect("should return no Parsed postings when the file holds []", () =>
    Effect.gen(function* () {
      const postings = yield* loadJobPostings(path).pipe(
        provideFileSystem("[]"),
      );

      assert.deepStrictEqual(postings, []);
    }),
  );

  it.effect(
    "should fail with JobPostingsFileReadError when the file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadJobPostings(path).pipe(
          provideFileSystem(),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsFileReadError);
        expect(failure.path).toBe(path);
      }),
  );

  it.effect(
    "should fail with JobPostingsFileParseError when the file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadJobPostings(path).pipe(
          provideFileSystem("not json{"),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsFileParseError);
        expect(failure.path).toBe(path);
      }),
  );

  it.effect(
    "should fail with JobPostingsViolationsError when the top level is not an array",
    () =>
      Effect.gen(function* () {
        const failure = yield* loadJobPostings(path).pipe(
          provideFileSystem(JSON.stringify(posting)),
          Effect.flip,
        );

        assert.instanceOf(failure, JobPostingsViolationsError);
        expect(failure.path).toBe(path);
        assert.deepStrictEqual(failure.violations, ["(root) Expected array"]);
      }),
  );

  it.effect(
    "should fail with JobPostingsViolationsError listing every violation when the Parsed postings break the schema",
    () =>
      Effect.gen(function* () {
        const untitled = Struct.omit(posting, ["title"]);
        const unflagged = Struct.omit(posting, ["blacklisted"]);
        const failure = yield* loadJobPostings(path).pipe(
          provideFileSystem(
            JSON.stringify([
              untitled,
              { ...posting, extra: true },
              { ...posting, url: "not a url" },
              { ...posting, receivedAt: "yesterday" },
              unflagged,
            ]),
          ),
          Effect.flip,
        );

        assert.instanceOf(failure, JobPostingsViolationsError);
        expect(failure.path).toBe(path);
        assert.deepStrictEqual(failure.violations, [
          "0/title Missing key",
          "1/extra Expected no excess property",
          "2/url Expected an absolute URI",
          "3/receivedAt Expected an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z)",
          "4/blacklisted Missing key",
        ]);
      }),
  );
});
