import { assert, describe, expect, it } from "@effect/vitest";
import {
  Effect,
  FileSystem,
  Layer,
  Path,
  PlatformError,
  Record,
  Runtime,
} from "effect";
import { TestConsole } from "effect/testing";
import handleParseJobPostingsFolderCommand from "../../../../src/cli/command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../../../src/helpers/file-path.js";
import DuplicateCompanyColumnsError from "../../../../src/job-posting-emails/duplicate-company-columns-error.js";
import EmailsFolderNotFoundError from "../../../../src/job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../../../src/job-posting-emails/job-postings-csv-not-found-error.js";
import JobPostingsCsvParseError from "../../../../src/job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../../../src/job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../../../src/job-posting-emails/missing-company-column-error.js";
import OutputFolderNotFoundError from "../../../../src/job-posting-emails/output-folder-not-found-error.js";
import UnparsedEmailsError from "../../../../src/job-posting-emails/unparsed-emails-error.js";
import JobPostingsFileWriteError from "../../../../src/job-postings-file/job-postings-file-write-error.js";
import PreferencesFileParseError from "../../../../src/preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../../../src/preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../../../src/preferences/preferences-violations-error.js";
import {
  invalidPreferencesContents,
  invalidPreferencesErrorLines,
  validPreferencesContents,
} from "../../../support/preferences-fixtures.js";

const emailsFolder = FilePath.make("./emails");
const outputFolder = FilePath.make("./job-postings");
const preferencesFile = FilePath.make("./preferences.json");
const jobPostingsCsv = FilePath.make("./job-postings.csv");

/** The kind of entry at a path; `Unreadable` fails its stat with `PermissionDenied` */
type Kind = "File" | "Directory" | "Unreadable";

/** The paths of a run whose inputs are all valid, with their kinds */
const validPaths: Record<string, Kind> = {
  [emailsFolder]: "Directory",
  [outputFolder]: "Directory",
  [jobPostingsCsv]: "File",
};

/** The contents of each file, by path; a path left out can't be read */
type Files = Record<string, string>;

/** Fails a call as a defect, so a test fails if the handler makes it */
const notAllowed = () => Effect.die(new Error("the handler must not do this"));

/** Builds the system error a file system method fails with */
const systemError = (
  tag: "NotFound" | "PermissionDenied",
  method: string,
  path: string,
) =>
  PlatformError.systemError({
    _tag: tag,
    module: "FileSystem",
    method,
    pathOrDescriptor: path,
  });

/** What a run finds on the file system, and where it records its writes */
interface Doubles {
  /** The paths that exist, with their kinds */
  readonly paths?: Record<string, Kind>;
  /** The Preferences file's contents, or `null` when it can't be read */
  readonly preferences?: string | null;
  /** The Job postings CSV's contents, or `null` when it can't be read */
  readonly csv?: string | null;
  /** The entries of the Emails folder, or `null` when it can't be listed */
  readonly entries?: readonly string[] | null;
  /** The contents of the email files, by name */
  readonly emails?: Files;
  /** Receives the contents of each file written, by path */
  readonly written?: Files;
  /** The path whose write fails */
  readonly unwritable?: string;
}

/**
 * Provides a test console, a path service and a file system that holds only
 * what the test gives, with an empty Emails folder by default. Writes are
 * recorded in `written`, and are only allowed when it is given. Creating,
 * removing or renaming anything dies.
 */
const provideTestDoubles = ({
  paths = validPaths,
  preferences = validPreferencesContents,
  csv = "Company,Notes\nInitech,x\n",
  emails = {},
  entries = Record.keys(emails),
  written,
  unwritable,
}: Doubles = {}) => {
  const files: Files = {
    ...(preferences === null ? {} : { [preferencesFile]: preferences }),
    ...(csv === null ? {} : { [jobPostingsCsv]: csv }),
    ...Record.mapKeys(emails, (name) => `emails/${name}`),
  };

  return Effect.provide(
    Layer.mergeAll(
      FileSystem.layerNoop({
        readFileString: (path) =>
          Effect.fromNullishOr(files[path]).pipe(
            Effect.mapError(() =>
              systemError("NotFound", "readFileString", path),
            ),
          ),
        readDirectory: (path) =>
          path === emailsFolder && entries !== null
            ? Effect.succeed([...entries])
            : Effect.fail(
                systemError("PermissionDenied", "readDirectory", path),
              ),
        stat: (path) =>
          !(path in paths)
            ? Effect.fail(systemError("NotFound", "stat", path))
            : paths[path] === "Unreadable"
              ? Effect.fail(systemError("PermissionDenied", "stat", path))
              : // a test double needs only the type of the stat result
                Effect.succeed({ type: paths[path] } as FileSystem.File.Info),
        writeFileString: (path, contents) =>
          written === undefined
            ? notAllowed()
            : path === unwritable
              ? Effect.fail(
                  systemError("PermissionDenied", "writeFileString", path),
                )
              : Effect.sync(() => {
                  written[path] = contents;
                }),
        makeDirectory: notAllowed,
        writeFile: notAllowed,
        remove: notAllowed,
        rename: notAllowed,
      }),
      Path.layer,
      TestConsole.layer,
    ),
  );
};

/**
 * Builds a redacted LinkedIn Job posting email with one posting per company
 *
 * @param companies - The company of each posting
 * @returns The email
 */
const linkedInEmail = (...companies: readonly string[]) =>
  [
    "From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>",
    "To: Job Seeker <seeker@example.com>",
    "Subject: Software Engineer",
    "Received: 2026-12-02T16:04:14.000Z",
    "",
    "Your job alert for Software Engineer",
    ...companies.flatMap((company) => [
      "Engineer",
      company,
      "Remote",
      "View job: https://www.linkedin.com/comm/jobs/view/1/",
      "---------------------------------------------------------",
    ]),
  ].join("\n");

/** The Job postings file line for one posting of {@link linkedInEmail} */
const posting = (company: string, blacklisted = false) =>
  `{"title":"Engineer","url":"https://www.linkedin.com/comm/jobs/view/1/","company":"${company}","subject":"Software Engineer","receivedAt":"2026-12-02T16:04:14.000Z","lowSalary":false,"hybrid":false,"remote":true,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"location":"Remote","blacklisted":${String(blacklisted)}}`;

/** An email from a sender no parser handles */
const unknownSenderEmail =
  "From: News <news@example.com>\nSubject: Hi\nReceived: 2026-12-02T16:04:14.000Z\n\nHello";

/** A Built In email with a Job link that gives no Parsed posting */
const droppedPostingEmail =
  "<!-- From: Built In <support@builtin.com> -->\n<!-- Subject: Jobs -->\n<!-- Received: 2026-11-17T10:00:00.000Z -->\n" +
  '<a href="https://builtin.com/job/engineer/1"><p>Acme</p></a>';

/** Runs the handler with the four paths and the quiet flag */
const run = (quiet = false) =>
  handleParseJobPostingsFolderCommand(
    emailsFolder,
    outputFolder,
    preferencesFile,
    jobPostingsCsv,
    quiet,
  );

const preferencesFileUnreadable = `❌ Could not read Preferences file [${preferencesFile}]. Make sure the file exists and is readable.`;

const preferencesFileNotJson = `❌ Preferences file [${preferencesFile}] is not valid JSON. Fix the JSON and try again.`;

/** The error message, then one line per violation, written to standard error at once */
const preferencesViolations =
  invalidPreferencesErrorLines(preferencesFile).join("\n");

const noEmails = `⚠️ Found no Job posting emails (.txt or .html files) in Emails folder [${emailsFolder}], so no file was written.`;

const unknownSender = (name: string) =>
  `❌ No parser handles the sender News <news@example.com> of email file [emails/${name}]. Pass a Job posting email from a supported job site.`;

const unparsed = (count: number, total: string) =>
  `❌ Could not parse ${String(count)} of ${total} in Emails folder [${emailsFolder}]. Fix or remove each email file named in the error messages above, then run the Helper again.`;

const emailsFolderNotFound = `❌ Emails folder [${emailsFolder}] is not an existing folder, or cannot be read. Pass the folder the gmail Helper saved the Job posting emails into.`;

const outputFolderNotFound = `❌ Output folder [${outputFolder}] is not an existing folder, or cannot be read. Create the folder first; the Helper never creates it.`;

const jobPostingsCsvNotFound = `❌ Job postings CSV [${jobPostingsCsv}] is not an existing file, or cannot be read. Save the Job postings CSV printed by job-postings and pass its path.`;

describe("handleParseJobPostingsFolderCommand", () => {
  it.effect(
    "should write one Job postings file per email, in name order, and nothing to standard out",
    () =>
      Effect.gen(function* () {
        const written: Files = {};
        yield* run().pipe(
          provideTestDoubles({
            emails: {
              "2b - Two.txt": linkedInEmail("Globex", "Initech"),
              "1a - One.v2.txt": linkedInEmail("Acme"),
            },
            written,
          }),
        );

        assert.deepStrictEqual(written, {
          "job-postings/1a - One.v2.json": `[${posting("Acme")}]\n`,
          "job-postings/2b - Two.json": `[${posting("Globex")},${posting("Initech", true)}]\n`,
        });
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "✅ Found 1 Parsed posting in email file [emails/1a - One.v2.txt].",
          "✅ Found 2 Parsed postings in email file [emails/2b - Two.txt].",
          `✅ Wrote 2 Job postings files to output folder [${outputFolder}].`,
        ]);
      }),
  );

  it.effect("should replace the Job postings file of an earlier run", () =>
    Effect.gen(function* () {
      const written: Files = { "job-postings/1a.json": "old" };
      yield* run().pipe(
        provideTestDoubles({
          emails: { "1a.txt": linkedInEmail("Acme") },
          written,
        }),
      );

      assert.deepStrictEqual(written, {
        "job-postings/1a.json": `[${posting("Acme")}]\n`,
      });
    }),
  );

  it.effect(
    "should write an empty array for an email with no Parsed postings",
    () =>
      Effect.gen(function* () {
        const written: Files = {};
        yield* run().pipe(
          provideTestDoubles({
            emails: { "1a.txt": linkedInEmail() },
            written,
          }),
        );

        assert.deepStrictEqual(written, { "job-postings/1a.json": "[]\n" });
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "⚠️ Found no Parsed postings in email file [emails/1a.txt].",
          `✅ Wrote 1 Job postings file to output folder [${outputFolder}].`,
        ]);
      }),
  );

  it.effect(
    "should warn when a Built In email has more Job links than Parsed postings",
    () =>
      Effect.gen(function* () {
        const written: Files = {};
        yield* run().pipe(
          provideTestDoubles({
            emails: { "1a.html": droppedPostingEmail },
            written,
          }),
        );

        assert.deepStrictEqual(written, { "job-postings/1a.json": "[]\n" });
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "⚠️ Found 0 Parsed postings in email file [emails/1a.html], but it has 1 Job link. Some postings may have been dropped; report it as a bug.",
          `✅ Wrote 1 Job postings file to output folder [${outputFolder}].`,
        ]);
      }),
  );

  it.effect(
    "should write no file and warn when the Emails folder holds only entries that are not .txt or .html files",
    () =>
      Effect.gen(function* () {
        yield* run().pipe(
          provideTestDoubles({ entries: [".DS_Store", "1a.json", "older"] }),
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [noEmails]);
      }),
  );

  it.effect("should warn about each CSV row without a company", () =>
    Effect.gen(function* () {
      yield* run().pipe(provideTestDoubles({ csv: "Company,Notes\n,x\n" }));

      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        `⚠️ Row [2] of Job postings CSV [${jobPostingsCsv}] has no company name; skipping it.`,
        noEmails,
      ]);
    }),
  );

  it.effect("should print nothing but still write when quiet is set", () =>
    Effect.gen(function* () {
      const written: Files = {};
      yield* run(true).pipe(
        provideTestDoubles({
          emails: { "1a.txt": linkedInEmail("Acme") },
          written,
        }),
      );

      assert.deepStrictEqual(Record.keys(written), ["job-postings/1a.json"]);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );

  it.effect(
    "should fail with UnparsedEmailsError after writing the files of every other email",
    () =>
      Effect.gen(function* () {
        const written: Files = {};
        const failure = yield* run().pipe(
          provideTestDoubles({
            // 3c.txt is listed but can't be read
            entries: ["1a.txt", "2b.txt", "3c.txt"],
            emails: {
              "1a.txt": unknownSenderEmail,
              "2b.txt": linkedInEmail("Acme"),
            },
            written,
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(UnparsedEmailsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(89);
        assert.deepStrictEqual(Record.keys(written), ["job-postings/2b.json"]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          unknownSender("1a.txt"),
          "✅ Found 1 Parsed posting in email file [emails/2b.txt].",
          "❌ Could not read email file [emails/3c.txt]. Make sure the file exists and is readable.",
          `⚠️ Wrote 1 Job postings file to output folder [${outputFolder}].`,
          unparsed(2, "3 Job posting emails"),
        ]);
      }),
  );

  it.effect(
    "should still print the error message of each email when quiet is set",
    () =>
      Effect.gen(function* () {
        const failure = yield* run(true).pipe(
          provideTestDoubles({ emails: { "1a.txt": unknownSenderEmail } }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(UnparsedEmailsError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          unknownSender("1a.txt"),
          unparsed(1, "1 Job posting email"),
        ]);
      }),
  );

  it.effect(
    "should fail with JobPostingsFileWriteError and stop when a Job postings file cannot be written",
    () =>
      Effect.gen(function* () {
        const written: Files = {};
        const failure = yield* run().pipe(
          provideTestDoubles({
            emails: {
              "1a.txt": linkedInEmail("Acme"),
              "2b.txt": linkedInEmail("Globex"),
            },
            written,
            unwritable: "job-postings/1a.json",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsFileWriteError);
        expect(Runtime.getErrorExitCode(failure)).toBe(93);
        assert.deepStrictEqual(written, {});
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "❌ Could not write Job postings file [job-postings/1a.json]. Make sure the output folder is writable and has free space, then run the Helper again.",
        ]);
      }),
  );

  it.effect.each([
    { csv: null, error: JobPostingsCsvReadError, exitCode: 83 },
    { csv: 'Company\n"Acme', error: JobPostingsCsvParseError, exitCode: 86 },
    { csv: "Notes\nx\n", error: MissingCompanyColumnError, exitCode: 87 },
    {
      csv: "Company,Company\n",
      error: DuplicateCompanyColumnsError,
      exitCode: 88,
    },
  ])(
    "should fail with exit code $exitCode before parsing any email when the Job postings CSV is $csv",
    ({ csv, error, exitCode }) =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            csv,
            emails: { "1a.txt": linkedInEmail("Acme") },
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(error);
        expect(Runtime.getErrorExitCode(failure)).toBe(exitCode);
        assert.strictEqual((yield* TestConsole.errorLines).length, 1);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the Emails folder cannot be listed",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ entries: null }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the Emails folder does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            paths: {
              [outputFolder]: "Directory",
              [jobPostingsCsv]: "File",
            },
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
    "should fail with EmailsFolderNotFoundError when the Emails folder path is a file",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            paths: { ...validPaths, [emailsFolder]: "File" },
          }),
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
    "should fail with EmailsFolderNotFoundError when the Emails folder cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            paths: { ...validPaths, [emailsFolder]: "Unreadable" },
          }),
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
    "should fail with OutputFolderNotFoundError without creating it when the output folder does not exist",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            paths: {
              [emailsFolder]: "Directory",
              [jobPostingsCsv]: "File",
            },
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(101);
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
          provideTestDoubles({
            paths: { ...validPaths, [outputFolder]: "File" },
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(101);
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
            paths: {
              [emailsFolder]: "Directory",
              [outputFolder]: "Directory",
            },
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
          provideTestDoubles({
            paths: { ...validPaths, [jobPostingsCsv]: "Directory" },
          }),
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
    "should fail with OutputFolderNotFoundError when both the output folder and the Job postings CSV are missing",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: { [emailsFolder]: "Directory" } }),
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
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: {} }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect("should still print the error message when quiet is set", () =>
    Effect.gen(function* () {
      const failure = yield* run(true).pipe(
        provideTestDoubles({
          paths: { ...validPaths, [jobPostingsCsv]: "Directory" },
        }),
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
          provideTestDoubles({ preferences: null }),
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
          provideTestDoubles({ preferences: "not json{" }),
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
          provideTestDoubles({ preferences: invalidPreferencesContents }),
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
          provideTestDoubles({
            paths: { ...validPaths, [jobPostingsCsv]: "Directory" },
            preferences: invalidPreferencesContents,
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          jobPostingsCsvNotFound,
        ]);
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when every path is missing and the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: {}, preferences: null }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          emailsFolderNotFound,
        ]);
      }),
  );

  it.effect(
    "should still list every violation when quiet is set and the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* run(true).pipe(
          provideTestDoubles({ preferences: invalidPreferencesContents }),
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
