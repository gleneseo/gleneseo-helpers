import { assert, describe, expect, it } from "@effect/vitest";
import {
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Path,
  PlatformError,
  Runtime,
} from "effect";
import { TestClock, TestConsole } from "effect/testing";
import handleParseJobPostingsFolderCommand from "../../../../src/cli/command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../../../src/helpers/file-path.js";
import EmailsFolderNotFoundError from "../../../../src/job-posting-emails/emails-folder-not-found-error.js";
import JobPostingsCsvNotFoundError from "../../../../src/job-posting-emails/job-postings-csv-not-found-error.js";
import OutputDirectoryNotFoundError from "../../../../src/job-posting-emails/output-directory-not-found-error.js";
import UnknownSenderError from "../../../../src/job-posting-emails/unknown-sender-error.js";
import JobPostingsFileWriteError from "../../../../src/job-postings-file/job-postings-file-write-error.js";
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
const jsonOutput = "output/json-output";
const preferencesFile = FilePath.make("./preferences.json");
const jobPostingsCsv = FilePath.make("./job-postings.csv");

/**
 * Builds a redacted LinkedIn Job posting email with one posting card per block
 *
 * @param subject - The email's `Subject` header
 * @param cards - The lines of each card, above its `View job:` line
 * @returns The email
 */
const linkedInEmail = (
  subject: string,
  cards: readonly (readonly string[])[],
) =>
  [
    "From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>",
    "To: Job Seeker <seeker@example.com>",
    `Subject: ${subject}`,
    "Received: 2026-12-02T16:04:14.000Z",
    "",
    "Your job alert for Software Engineer",
    ...cards.flatMap((card, index) => [
      ...card,
      `View job: https://www.linkedin.com/comm/jobs/view/${String(index)}/?trackingId=REDACTED`,
      "---------------------------------------------------------",
    ]),
  ].join("\n");

/**
 * The names of the emails, which sort differently by code point (`ｚ` is
 * U+FF5A, below U+1F600) than by UTF-16 units (U+1F600 starts with the
 * surrogate U+D83D, below U+FF5A)
 */
const emailA = "a.txt";
const emailZ = "\uFF5A.txt";
const emailSmile = "\u{1F600}.txt";

/** The emails in the Emails folder, keyed by name */
const emails: Record<string, string> = {
  [emailA]: linkedInEmail("Jobs A", [
    ["Software Engineer", "Société Générale", "Los Angeles, CA (Hybrid)"],
    ["Senior Engineer", "Initech", "Austin, TX (Remote)"],
    ["Staff Engineer", "Example Corp", "Remote"],
  ]),
  [emailZ]: linkedInEmail("Jobs B", [
    ["Engineering Manager", "Globex", "Remote"],
    ["Backend Engineer", "Hooli", "Remote", "$100K - $120K/yr"],
  ]),
  [emailSmile]: linkedInEmail("Jobs C", [
    ["Platform Engineer", "Umbrella", "Austin, TX"],
    ["Frontend Engineer", "Wayne", "San Francisco, CA (Remote)"],
  ]),
};

/** The Emails folder's entries, unsorted, with a subfolder among them */
const emailsFolderListing = [emailSmile, "archive", emailZ, emailA];

/** Blacklists Umbrella, and has a row without a company */
const jobPostingsCsvContents = "Company,Notes\nUmbrella,x\n,blank\n";

/**
 * The Parsed postings of the emails in code-point order of their names, each
 * as Python's `json.dumps(..., indent=2, ensure_ascii=False)` writes it inside
 * an array. Their Flags: 0 hybrid; 1 remote, out of state; 2 remote,
 * Blacklisted; 3 remote, ignored title; 4 remote, low salary; 5 out of state,
 * Blacklisted; 6 remote, in state too far.
 */
const postingBlocks = [
  `  {
    "title": "Software Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/0/?trackingId=REDACTED",
    "company": "Société Générale",
    "subject": "Jobs A",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": true,
    "remote": false,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "location": "Los Angeles, CA (Hybrid)",
    "blacklisted": false
  }`,
  `  {
    "title": "Senior Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/1/?trackingId=REDACTED",
    "company": "Initech",
    "subject": "Jobs A",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": true,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "location": "Austin, TX (Remote)",
    "blacklisted": false
  }`,
  `  {
    "title": "Staff Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/2/?trackingId=REDACTED",
    "company": "Example Corp",
    "subject": "Jobs A",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "location": "Remote",
    "blacklisted": true
  }`,
  `  {
    "title": "Engineering Manager",
    "url": "https://www.linkedin.com/comm/jobs/view/0/?trackingId=REDACTED",
    "company": "Globex",
    "subject": "Jobs B",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": false,
    "ignoredTitle": true,
    "location": "Remote",
    "blacklisted": false
  }`,
  `  {
    "title": "Backend Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/1/?trackingId=REDACTED",
    "company": "Hooli",
    "subject": "Jobs B",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": true,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "salary": "$100K - $120K/yr",
    "location": "Remote",
    "blacklisted": false
  }`,
  `  {
    "title": "Platform Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/0/?trackingId=REDACTED",
    "company": "Umbrella",
    "subject": "Jobs C",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": false,
    "inOffice": false,
    "outOfState": true,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "location": "Austin, TX",
    "blacklisted": true
  }`,
  `  {
    "title": "Frontend Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/1/?trackingId=REDACTED",
    "company": "Wayne",
    "subject": "Jobs C",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": true,
    "ignoredTitle": false,
    "location": "San Francisco, CA (Remote)",
    "blacklisted": false
  }`,
];

/**
 * The bytes of a Job postings file holding the given Parsed postings, as
 * Python writes them
 *
 * @param indexes - The indexes of the Parsed postings in {@link postingBlocks}
 * @returns The file's contents
 */
const jobPostingsFile = (...indexes: number[]) =>
  indexes.length === 0
    ? "[]\n"
    : `[\n${indexes.map((index) => postingBlocks[index]).join(",\n")}\n]\n`;

/** The timestamp in the file names for the pinned clock in UTC */
const timestamp = "2026-03-04-05-06-07";

/**
 * The Job postings files, in the order they are written, with their contents
 *
 * @param ts - The timestamp in their names
 * @returns The path and contents of each file
 */
const expectedFiles = (ts = timestamp): [string, string][] => [
  [
    `${jsonOutput}/job-postings-${ts}.json`,
    jobPostingsFile(0, 1, 2, 3, 4, 5, 6),
  ],
  [`${jsonOutput}/job-postings-lowSalary-${ts}.json`, jobPostingsFile(4)],
  [`${jsonOutput}/job-postings-hybrid-${ts}.json`, jobPostingsFile(0)],
  [
    `${jsonOutput}/job-postings-remote-${ts}.json`,
    jobPostingsFile(1, 2, 3, 4, 6),
  ],
  [`${jsonOutput}/job-postings-inOffice-${ts}.json`, jobPostingsFile()],
  [`${jsonOutput}/job-postings-outOfState-${ts}.json`, jobPostingsFile(1, 5)],
  [`${jsonOutput}/job-postings-inStateTooFar-${ts}.json`, jobPostingsFile(6)],
  [`${jsonOutput}/job-postings-ignoredTitle-${ts}.json`, jobPostingsFile(3)],
  [`${jsonOutput}/job-postings-blacklisted-${ts}.json`, jobPostingsFile(2, 5)],
  [`${jsonOutput}/job-postings-eligible-${ts}.json`, jobPostingsFile(0, 1, 6)],
];

/** The kind of entry at a path; `Unreadable` fails its stat with `PermissionDenied` */
type Kind = "File" | "Directory" | "Unreadable";

/** The paths of a run whose inputs are all valid, with their kinds */
const validPaths: Record<string, Kind> = {
  [emailsFolder]: "Directory",
  [outputDirectory]: "Directory",
  [jobPostingsCsv]: "File",
  [`${emailsFolder}/archive`]: "Directory",
  ...Object.fromEntries(
    Object.keys(emails).map((name) => [`${emailsFolder}/${name}`, "File"]),
  ),
};

/** Fails a call with a system error of the given tag */
const systemFailure = (
  tag: "NotFound" | "PermissionDenied",
  method: string,
  path: string,
) =>
  Effect.fail(
    PlatformError.systemError({
      _tag: tag,
      module: "FileSystem",
      method,
      pathOrDescriptor: path,
    }),
  );

/** What the handler did to the file system, in order */
type Change =
  | { readonly makeDirectory: string }
  | { readonly writeFile: string; readonly contents: string }
  | { readonly remove: string };

/** How a test changes the file system the handler sees */
interface FileSystemOptions {
  /** The paths that exist, with their kinds */
  readonly paths?: Record<string, Kind>;
  /** The Preferences file's contents, or `null` when it cannot be read */
  readonly preferencesContents?: string | null;
  /** Whether reading the Emails folder fails */
  readonly unreadableEmailsFolder?: boolean;
  /** A path whose creation or writing fails */
  readonly unwritable?: string;
  /** Emails added to the Emails folder, keyed by name */
  readonly extraEmails?: Record<string, string>;
}

/**
 * Provides a test console, a time zone and a file system in which only the
 * given paths exist, with the given kinds (an `Unreadable` path fails its stat
 * with a `PermissionDenied` system error). It serves the emails, the Job
 * postings CSV and the Preferences file (or fails with a `NotFound` system
 * error when its contents are `null`), and records every folder created, file
 * written and file removed in `changes`.
 */
const provideTestDoubles = (
  {
    paths = validPaths,
    preferencesContents = validPreferencesContents,
    unreadableEmailsFolder = false,
    unwritable,
    extraEmails = {},
  }: FileSystemOptions = {},
  changes: Change[] = [],
  timeZoneOffset = 0,
) => {
  const extraPaths = Object.fromEntries(
    Object.keys(extraEmails).map((name) => [`${emailsFolder}/${name}`, "File"]),
  );
  const files: Record<string, string> = {
    [jobPostingsCsv]: jobPostingsCsvContents,
    ...Object.fromEntries(
      Object.entries({ ...emails, ...extraEmails }).map(([name, text]) => [
        `${emailsFolder}/${name}`,
        text,
      ]),
    ),
    ...(preferencesContents === null
      ? {}
      : { [preferencesFile]: preferencesContents }),
  };
  const change = (path: string, recorded: Change) =>
    path === unwritable
      ? systemFailure("PermissionDenied", "write", path)
      : Effect.sync(() => {
          changes.push(recorded);
        });

  return Effect.provide(
    Layer.mergeAll(
      FileSystem.layerNoop({
        readFileString: (path) =>
          path in files
            ? Effect.succeed(files[path] ?? "")
            : systemFailure("NotFound", "readFileString", path),
        readDirectory: (path) =>
          path === emailsFolder && !unreadableEmailsFolder
            ? Effect.succeed([
                ...emailsFolderListing,
                ...Object.keys(extraEmails),
              ])
            : systemFailure("PermissionDenied", "readDirectory", path),
        stat: (path) =>
          !(path in paths) && !(path in extraPaths)
            ? systemFailure("NotFound", "stat", path)
            : paths[path] === "Unreadable"
              ? systemFailure("PermissionDenied", "stat", path)
              : // a test double needs only the type of the stat result
                Effect.succeed({
                  type: paths[path] ?? extraPaths[path],
                } as FileSystem.File.Info),
        makeDirectory: (path) => change(path, { makeDirectory: path }),
        writeFileString: (path, contents) =>
          change(path, { writeFile: path, contents }),
        remove: (path) => change(path, { remove: path }),
      }),
      TestConsole.layer,
      Path.layer,
      DateTime.layerCurrentZoneOffset(timeZoneOffset * 60 * 60 * 1000),
    ),
  );
};

/** Runs the handler with the three paths and the quiet flag, at the pinned time */
const run = (quiet = false) =>
  TestClock.setTime(Date.parse("2026-03-04T05:06:07Z")).pipe(
    Effect.andThen(
      handleParseJobPostingsFolderCommand(
        outputDirectory,
        preferencesFile,
        jobPostingsCsv,
        quiet,
      ),
    ),
  );

/** The changes of a successful run that creates `json-output` */
const expectedChanges = (ts = timestamp): Change[] => [
  { makeDirectory: jsonOutput },
  ...expectedFiles(ts).map(([writeFile, contents]) => ({
    writeFile,
    contents,
  })),
];

/** The contents written to the file whose name ends with the suffix */
const writtenFile = (changes: readonly Change[], suffix: string) =>
  changes.find(
    (change) => "writeFile" in change && change.writeFile.endsWith(suffix),
  );

const statusMessages = [
  `⚠️ Row [3] of Job postings CSV [${jobPostingsCsv}] has no company name; skipping it.`,
  `✅ Found 3 Parsed postings in email file [${emailsFolder}/${emailA}].`,
  `✅ Found 2 Parsed postings in email file [${emailsFolder}/${emailZ}].`,
  `✅ Found 2 Parsed postings in email file [${emailsFolder}/${emailSmile}].`,
  ...expectedFiles().map(([path], index) => {
    const count = [7, 1, 1, 5, 0, 2, 1, 1, 2, 3][index] ?? 0;
    return `✅ Wrote ${String(count)} Parsed ${count === 1 ? "posting" : "postings"} to Job postings file [${path}].`;
  }),
];

const preferencesFileUnreadable = `❌ Could not read Preferences file [${preferencesFile}]. Make sure the file exists and is readable.`;

const preferencesFileNotJson = `❌ Preferences file [${preferencesFile}] is not valid JSON. Fix the JSON and try again.`;

/** The error message, then one line per violation, written to standard error at once */
const preferencesViolations =
  invalidPreferencesErrorLines(preferencesFile).join("\n");

const emailsFolderNotFound = `❌ Emails folder [${emailsFolder}] is not an existing folder, or cannot be read. Save the Job posting emails into the "emails" folder of the Output directory with the gmail Helper first.`;

const outputDirectoryNotFound = `❌ Output directory [${outputDirectory}] is not an existing folder, or cannot be read. Create the folder first; the Helper never creates it.`;

const jobPostingsCsvNotFound = `❌ Job postings CSV [${jobPostingsCsv}] is not an existing file, or cannot be read. Save the Job postings CSV printed by job-postings and pass its path.`;

describe("handleParseJobPostingsFolderCommand", () => {
  it.effect(
    "should create json-output and write the 10 Job postings files with Python's exact bytes, in order",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(provideTestDoubles({}, changes));

        assert.deepStrictEqual(changes, expectedChanges());
      }),
  );

  it.effect(
    "should keep a remote posting that is out of state or in state too far Eligible, but not a remote Blacklisted, ignored-title or low-salary one",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(provideTestDoubles({}, changes));

        assert.deepStrictEqual(
          writtenFile(changes, `eligible-${timestamp}.json`),
          {
            writeFile: `${jsonOutput}/job-postings-eligible-${timestamp}.json`,
            contents: jobPostingsFile(0, 1, 6),
          },
        );
      }),
  );

  it.effect(
    "should write a Flag file no Parsed posting belongs to as an empty array",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(provideTestDoubles({}, changes));

        assert.deepStrictEqual(
          writtenFile(changes, `inOffice-${timestamp}.json`),
          {
            writeFile: `${jsonOutput}/job-postings-inOffice-${timestamp}.json`,
            contents: "[]\n",
          },
        );
      }),
  );

  it.effect(
    "should read the emails in code-point order of their names and ignore subfolders",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(provideTestDoubles({}, changes));

        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).slice(1, 4),
          statusMessages.slice(1, 4),
        );
        assert.deepStrictEqual(
          writtenFile(changes, `postings-${timestamp}.json`),
          {
            writeFile: `${jsonOutput}/job-postings-${timestamp}.json`,
            contents: jobPostingsFile(0, 1, 2, 3, 4, 5, 6),
          },
        );
      }),
  );

  it.effect("should not create json-output when it already exists", () =>
    Effect.gen(function* () {
      const changes: Change[] = [];
      yield* run().pipe(
        provideTestDoubles(
          { paths: { ...validPaths, [jsonOutput]: "Directory" } },
          changes,
        ),
      );

      assert.deepStrictEqual(changes, expectedChanges().slice(1));
    }),
  );

  it.effect(
    "should name the files with the local time of the current time zone",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(provideTestDoubles({}, changes, -8));

        assert.deepStrictEqual(changes, expectedChanges("2026-03-03-21-06-07"));
      }),
  );

  it.effect(
    "should write a Status message per email and per file written to standard error, and nothing to standard out",
    () =>
      Effect.gen(function* () {
        yield* run().pipe(provideTestDoubles());

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, statusMessages);
      }),
  );

  it.effect(
    "should print nothing but still write the files when quiet is set",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run(true).pipe(provideTestDoubles({}, changes));

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
        assert.deepStrictEqual(changes, expectedChanges());
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError and write nothing when the Emails folder cannot be listed",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles({ unreadableEmailsFolder: true }, changes),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailsFolderNotFoundError);
        expect(Runtime.getErrorExitCode(failure)).toBe(100);
        assert.deepStrictEqual(changes, []);
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          emailsFolderNotFound,
        );
      }),
  );

  it.effect(
    "should fail with UnknownSenderError and write nothing when an email has no parser",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles(
            {
              extraEmails: {
                "b.txt":
                  "From: Someone <someone@example.com>\nSubject: Hi\n\nHello",
              },
            },
            changes,
          ),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(UnknownSenderError);
        assert.deepStrictEqual(changes, []);
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ No parser handles the sender Someone <someone@example.com> of email file [${emailsFolder}/b.txt]. Pass a Job posting email from a supported job site.`,
        );
      }),
  );

  it.effect(
    "should fail with JobPostingsFileWriteError when json-output cannot be created",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles({ unwritable: jsonOutput }, changes),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsFileWriteError);
        expect(Runtime.getErrorExitCode(failure)).toBe(93);
        assert.deepStrictEqual(changes, []);
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ Could not write [${jsonOutput}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
        );
      }),
  );

  it.effect(
    "should fail with JobPostingsFileWriteError when a Job postings file cannot be written",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const unwritable = `${jsonOutput}/job-postings-remote-${timestamp}.json`;
        const failure = yield* run().pipe(
          provideTestDoubles({ unwritable }, changes),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsFileWriteError);
        assert.deepStrictEqual(changes, expectedChanges().slice(0, 4));
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ Could not write [${unwritable}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
        );
      }),
  );

  it.effect(
    "should fail with EmailsFolderNotFoundError when the Output directory has no emails folder",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            paths: {
              [outputDirectory]: "Directory",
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
    "should fail with EmailsFolderNotFoundError when the emails path in the Output directory is a file",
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
    "should fail with EmailsFolderNotFoundError when the emails folder cannot be read",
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
    "should fail with OutputDirectoryNotFoundError without creating it when the Output directory does not exist",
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
          provideTestDoubles({
            paths: { ...validPaths, [outputDirectory]: "File" },
          }),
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
          provideTestDoubles({ paths: { [outputDirectory]: "Directory" } }),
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
            paths: {
              [emailsFolder]: "Directory",
              [outputDirectory]: "Directory",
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
    "should fail with OutputDirectoryNotFoundError when the Output directory and the Job postings CSV are both missing, even if the emails folder exists",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: { [emailsFolder]: "Directory" } }),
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
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: {} }),
          Effect.flip,
        );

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
          provideTestDoubles({ preferencesContents: null }),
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
          provideTestDoubles({ preferencesContents: "not json{" }),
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
          provideTestDoubles({
            preferencesContents: invalidPreferencesContents,
          }),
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
            preferencesContents: invalidPreferencesContents,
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
    "should fail with OutputDirectoryNotFoundError when every path is missing and the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({ paths: {}, preferencesContents: null }),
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
          provideTestDoubles({
            preferencesContents: invalidPreferencesContents,
          }),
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
