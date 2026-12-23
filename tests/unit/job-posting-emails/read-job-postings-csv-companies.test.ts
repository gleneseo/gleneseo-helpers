import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, PlatformError } from "effect";
import FilePath from "../../../src/helpers/file-path.js";
import DuplicateCompanyColumnsError from "../../../src/job-posting-emails/duplicate-company-columns-error.js";
import JobPostingsCsvParseError from "../../../src/job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../../src/job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../../src/job-posting-emails/missing-company-column-error.js";
import readJobPostingsCsvCompanies from "../../../src/job-posting-emails/read-job-postings-csv-companies.js";

const path = FilePath.make("/runs/job-postings.csv");

/**
 * Reads a Job postings CSV with the given contents, or one that cannot be read
 *
 * @param contents - The file's text, or undefined for a file that does not exist
 * @returns The effect, with a fake file system provided
 */
const read = (contents: string | undefined) =>
  readJobPostingsCsvCompanies(path).pipe(
    Effect.provide(
      FileSystem.layerNoop({
        readFileString: () =>
          contents === undefined
            ? Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "readFileString",
                  pathOrDescriptor: path,
                }),
              )
            : Effect.succeed(contents),
      }),
    ),
  );

describe("readJobPostingsCsvCompanies", () => {
  it.effect("should read the Company column of job-postings output", () =>
    Effect.gen(function* () {
      const result = yield* read(
        "Company,Applied,Rejected,Last Contact,Source,Notes\nAcme,12/1/2026\nInitech,,,,LinkedIn,note\n",
      );

      assert.deepStrictEqual(result, {
        companyNames: ["Acme", "Initech"],
        skippedRows: [],
      });
    }),
  );

  it.effect("should keep a quoted company name with a comma whole", () =>
    Effect.gen(function* () {
      const result = yield* read('Company\n"Acme, Inc."\n"Say ""Hi"" Co"\n');

      assert.deepStrictEqual(result.companyNames, [
        "Acme, Inc.",
        'Say "Hi" Co',
      ]);
    }),
  );

  it.effect(
    "should find Company by header when it is not the first column",
    () =>
      Effect.gen(function* () {
        const result = yield* read("Source,Company\nLinkedIn,Acme\nX\n");

        assert.deepStrictEqual(result, {
          companyNames: ["Acme"],
          skippedRows: [3],
        });
      }),
  );

  it.effect("should strip a leading byte order mark", () =>
    Effect.gen(function* () {
      const result = yield* read("\ufeffCompany,Notes\nAcme,x\n");

      assert.deepStrictEqual(result.companyNames, ["Acme"]);
    }),
  );

  it.effect("should accept rows longer than the header", () =>
    Effect.gen(function* () {
      const result = yield* read("Company\nAcme,a,b,c\n");

      assert.deepStrictEqual(result.companyNames, ["Acme"]);
    }),
  );

  it.effect("should pass company names on unchanged", () =>
    Effect.gen(function* () {
      const result = yield* read("Company\n  Acme  \n");

      assert.deepStrictEqual(result.companyNames, ["  Acme  "]);
    }),
  );

  it.effect("should give no companies for a header with no rows", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* read("Company,Notes"), {
        companyNames: [],
        skippedRows: [],
      });
    }),
  );

  it.effect(
    "should skip rows without a company and number them by the line they start on, counting blank lines and multi-line cells",
    () =>
      Effect.gen(function* () {
        const result = yield* read(
          'Notes,Company\n\n"two\nlines",Acme\n\n,\n  ,   \nx\n,,,,,\nlast,Zed\n',
        );

        assert.deepStrictEqual(result, {
          companyNames: ["Acme", "Zed"],
          skippedRows: [6, 7, 8, 9],
        });
      }),
  );

  it.effect(
    "should number a multi-line row without a company by its first line",
    () =>
      Effect.gen(function* () {
        const result = yield* read('Notes,Company\n"a\nb\nc",\nx,Acme');

        assert.deepStrictEqual(result.skippedRows, [2]);
      }),
  );

  it.effect.each([
    { name: "empty", contents: "" },
    { name: "blank lines only", contents: "\n\n\n" },
    { name: "without a Company cell", contents: "Name,Notes\nAcme,x\n" },
    { name: "with company in lowercase", contents: "company\nAcme\n" },
    { name: "with Company padded", contents: " Company\nAcme\n" },
  ])(
    "should fail with MissingCompanyColumnError for a file $name",
    ({ contents }) =>
      Effect.gen(function* () {
        const failure = yield* read(contents).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(MissingCompanyColumnError);
        expect(failure).toHaveProperty("path", path);
      }),
  );

  it.effect(
    "should fail with DuplicateCompanyColumnsError for two Company cells",
    () =>
      Effect.gen(function* () {
        const failure = yield* read("Company,Notes,Company\nAcme\n").pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(DuplicateCompanyColumnsError);
      }),
  );

  it.effect("should fail with JobPostingsCsvParseError for malformed CSV", () =>
    Effect.gen(function* () {
      const failure = yield* read('Company\n"Acme\n').pipe(Effect.flip);

      expect(failure).toBeInstanceOf(JobPostingsCsvParseError);
    }),
  );

  it.effect(
    "should fail with JobPostingsCsvReadError for an unreadable file",
    () =>
      Effect.gen(function* () {
        const failure = yield* read(undefined).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(JobPostingsCsvReadError);
      }),
  );
});
