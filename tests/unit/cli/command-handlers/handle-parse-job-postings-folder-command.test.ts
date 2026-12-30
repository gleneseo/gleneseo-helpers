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
import JobPostingsCsvParseError from "../../../../src/job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../../../src/job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../../../src/job-posting-emails/missing-company-column-error.js";
import OutputDirectoryNotFoundError from "../../../../src/job-posting-emails/output-directory-not-found-error.js";
import OutputDirectoryWriteError from "../../../../src/job-postings-file/output-directory-write-error.js";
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
  /** Email files added to the Emails folder that cannot be read */
  readonly unreadableEmails?: readonly string[];
  /** Email files added to the Emails folder, keyed by name, holding these raw bytes */
  readonly rawEmails?: Record<string, Uint8Array>;
  /** The Job postings CSV's contents, or `null` when it cannot be read */
  readonly csvContents?: string | null;
}

/**
 * Provides a test console, a time zone and a file system in which only the
 * given paths exist, with the given kinds (an `Unreadable` path fails its stat
 * with a `PermissionDenied` system error). It serves the emails as UTF-8 bytes
 * (or their raw bytes), and the Job postings CSV and the Preferences file as
 * text (or fails with a `NotFound` system error when their contents are
 * `null`), and records every folder created, file written and file removed in
 * `changes`.
 */
const provideTestDoubles = (
  {
    paths = validPaths,
    preferencesContents = validPreferencesContents,
    unreadableEmailsFolder = false,
    unwritable,
    extraEmails = {},
    unreadableEmails = [],
    rawEmails = {},
    csvContents = jobPostingsCsvContents,
  }: FileSystemOptions = {},
  changes: Change[] = [],
  timeZoneOffset = 0,
) => {
  const extraNames = [
    ...Object.keys(extraEmails),
    ...Object.keys(rawEmails),
    ...unreadableEmails,
  ];
  const extraPaths = Object.fromEntries(
    extraNames.map((name) => [`${emailsFolder}/${name}`, "File"]),
  );
  const files: Record<string, string> = {
    ...(csvContents === null ? {} : { [jobPostingsCsv]: csvContents }),
    ...(preferencesContents === null
      ? {}
      : { [preferencesFile]: preferencesContents }),
  };
  const emailBytes = Object.fromEntries(
    [
      ...Object.entries({ ...emails, ...extraEmails }).map(
        ([name, text]): [string, Uint8Array] => [
          name,
          new TextEncoder().encode(text),
        ],
      ),
      ...Object.entries(rawEmails),
    ].map(([name, bytes]) => [`${emailsFolder}/${name}`, bytes]),
  );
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
        readFile: (path) =>
          path in emailBytes
            ? Effect.succeed(emailBytes[path] ?? new Uint8Array())
            : systemFailure("NotFound", "readFile", path),
        readDirectory: (path) =>
          path === emailsFolder && !unreadableEmailsFolder
            ? Effect.succeed([...emailsFolderListing, ...extraNames])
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

const parserOutput = "output/parser-output";
const issuesFile = `${parserOutput}/issues.md`;

/**
 * The changes of a successful run that creates `json-output` and
 * `parser-output` and writes the Parser issues report
 *
 * @param issuesContents - The bytes of `issues.md`
 * @returns The changes, in order
 */
const expectedChangesWithIssues = (issuesContents: string): Change[] => [
  { makeDirectory: jsonOutput },
  { makeDirectory: parserOutput },
  { writeFile: issuesFile, contents: issuesContents },
  ...expectedChanges().slice(1),
];

/** The contents written to the file whose name ends with the suffix */
const writtenFile = (changes: readonly Change[], suffix: string) =>
  changes.find(
    (change) => "writeFile" in change && change.writeFile.endsWith(suffix),
  );

/** The warning about the Job postings CSV's row without a company */
const skippedRowWarning = `⚠️ Row [3] of Job postings CSV [${jobPostingsCsv}] has no company name; skipping it.`;

const statusMessages = [
  skippedRowWarning,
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
    "should skip an email of an unsupported file type, with or without an extension, and record it as an unrecognized email format",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            { extraEmails: { "b.eml": "From: x", README: "From: x" } },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. unrecognized email format: README: unsupported file type (none)\n2. unrecognized email format: b.eml: unsupported file type .eml\n",
          ),
        );
      }),
  );

  it.effect.each<[string, string, string]>([
    [
      "single quotes",
      "Someone <someone@example.com>",
      "'Someone <someone@example.com>'",
    ],
    [
      "double quotes when it holds only a single quote",
      "O'Brien Jobs <ob@example.com>",
      `"O'Brien Jobs <ob@example.com>"`,
    ],
    [
      "Python's escapes",
      `Both ' and " \\ a\tb\u00a0c\u200bd\u{E0001}e`,
      `'Both \\' and " \\\\ a\\tb\\xa0c\\u200bd\\U000e0001e'`,
    ],
  ])(
    "should record an email whose sender no parser handles as an unrecognized email format, with the sender in %s",
    ([, sender, repr]) =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              extraEmails: {
                "b.txt": `From: ${sender}\nSubject: Hi\n\nHello`,
              },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            `# Parser issues\n\n1. unrecognized email format: b.txt: no parser for sender ${repr}\n`,
          ),
        );
      }),
  );

  it.effect(
    "should record an email without a From header as an unrecognized email format with the sender '(missing)'",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            { extraEmails: { "b.txt": "Subject: Hi\n\nHello" } },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. unrecognized email format: b.txt: no parser for sender '(missing)'\n",
          ),
        );
      }),
  );

  it.effect(
    "should record an email that cannot be read, is not valid UTF-8 or lacks a required header as a parser error",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              extraEmails: {
                "b.txt": linkedInEmail("Jobs D", [
                  ["Data Engineer", "Acme", "Remote"],
                ]).replace("Received: 2026-12-02T16:04:14.000Z\n", ""),
              },
              unreadableEmails: ["c.txt"],
              // A lone continuation byte, which Python's UTF-8 decoding rejects
              rawEmails: {
                "d.txt": new Uint8Array([
                  ...new TextEncoder().encode(linkedInEmail("Jobs E", [])),
                  0x80,
                ]),
              },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. parser error: b.txt: the email has Parsed postings but no Received header\n2. parser error: c.txt: could not read the email file as UTF-8 text\n3. parser error: d.txt: could not read the email file as UTF-8 text\n",
          ),
        );
      }),
  );

  it.effect(
    "should record an email whose Parsed postings fail the Parsed posting schema as postings fail the schema",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              extraEmails: {
                "b.txt": linkedInEmail("Jobs D", [
                  ["Data Engineer", "Acme", "Remote"],
                  ["ML Engineer", "Acme", "Remote"],
                ]).replace("2026-12-02T16:04:14.000Z", "yesterday"),
              },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. postings fail the schema: b.txt: 0/receivedAt Expected an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z); 1/receivedAt Expected an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z)\n",
          ),
        );
      }),
  );

  it.effect(
    "should record an email from a recognized sender with no Parsed postings as no postings found, and still count it",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            { extraEmails: { "b.txt": linkedInEmail("Jobs D", []) } },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. no postings found: b.txt: recognized sender, but nothing was parsed\n",
          ),
        );
        assert.deepStrictEqual((yield* TestConsole.errorLines).slice(2, 4), [
          `⚠️ Recorded a Parser issue for email file [${emailsFolder}/b.txt]: no postings found: b.txt: recognized sender, but nothing was parsed`,
          `⚠️ Found no Parsed postings in email file [${emailsFolder}/b.txt].`,
        ]);
      }),
  );

  it.effect(
    "should report each Parser issue and the issues report as Status messages, and nothing to standard out",
    () =>
      Effect.gen(function* () {
        const options = { extraEmails: { "b.eml": "From: x" } };
        yield* run().pipe(provideTestDoubles(options));

        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          ...statusMessages.slice(0, 2),
          `⚠️ Recorded a Parser issue for email file [${emailsFolder}/b.eml]: unrecognized email format: b.eml: unsupported file type .eml`,
          ...statusMessages.slice(2, 4),
          `⚠️ Wrote 1 Parser issue to [${issuesFile}].`,
          ...statusMessages.slice(4),
        ]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect(
    "should print no Parser issue but still write the issues report when quiet is set",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run(true).pipe(
          provideTestDoubles({ extraEmails: { "b.eml": "From: x" } }, changes),
        );

        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. unrecognized email format: b.eml: unsupported file type .eml\n",
          ),
        );
      }),
  );

  it.effect(
    "should remove the issues report of an earlier run and create no parser-output when there are no Parser issues",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              paths: {
                ...validPaths,
                [parserOutput]: "Directory",
                [issuesFile]: "File",
              },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(changes, [
          { makeDirectory: jsonOutput },
          { remove: issuesFile },
          ...expectedChanges().slice(1),
        ]);
      }),
  );

  it.effect(
    "should replace the issues report of an earlier run without creating parser-output again",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              paths: {
                ...validPaths,
                [parserOutput]: "Directory",
                [issuesFile]: "File",
              },
              extraEmails: { "b.eml": "From: x" },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(changes, [
          { makeDirectory: jsonOutput },
          { remove: issuesFile },
          {
            writeFile: issuesFile,
            contents:
              "# Parser issues\n\n1. unrecognized email format: b.eml: unsupported file type .eml\n",
          },
          ...expectedChanges().slice(1),
        ]);
      }),
  );

  it.effect(
    "should fail with OutputDirectoryWriteError when json-output cannot be created",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles({ unwritable: jsonOutput }, changes),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryWriteError);
        expect(Runtime.getErrorExitCode(failure)).toBe(93);
        assert.deepStrictEqual(changes, []);
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ Could not create [${jsonOutput}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
        );
      }),
  );

  it.effect(
    "should fail with OutputDirectoryWriteError when a Job postings file cannot be written",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const unwritable = `${jsonOutput}/job-postings-remote-${timestamp}.json`;
        const failure = yield* run().pipe(
          provideTestDoubles({ unwritable }, changes),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryWriteError);
        assert.deepStrictEqual(changes, expectedChanges().slice(0, 4));
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ Could not write [${unwritable}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
        );
      }),
  );

  it.effect.each<[string, string, Record<string, Kind>, Change[]]>([
    [
      "remove",
      issuesFile,
      { [parserOutput]: "Directory", [issuesFile]: "File" },
      [{ makeDirectory: jsonOutput }],
    ],
    ["create", parserOutput, {}, [{ makeDirectory: jsonOutput }]],
    [
      "write",
      issuesFile,
      {},
      [{ makeDirectory: jsonOutput }, { makeDirectory: parserOutput }],
    ],
  ])(
    "should fail with OutputDirectoryWriteError and write no Job postings files when it cannot %s %s",
    ([action, unwritable, extraPaths, expected]) =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles(
            {
              paths: { ...validPaths, ...extraPaths },
              extraEmails: { "b.eml": "From: x" },
              unwritable,
            },
            changes,
          ),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(OutputDirectoryWriteError);
        expect(Runtime.getErrorExitCode(failure)).toBe(93);
        assert.deepStrictEqual(changes, expected);
        assert.deepStrictEqual(
          (yield* TestConsole.errorLines).at(-1),
          `❌ Could not ${action} [${unwritable}]. Make sure the Output directory [${outputDirectory}] is writable and try again.`,
        );
      }),
  );

  it.effect(
    "should keep the Parser issues in email order when an email with no Parsed postings comes before one that is skipped",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        yield* run().pipe(
          provideTestDoubles(
            {
              extraEmails: {
                "b.txt": linkedInEmail("Jobs D", []),
                "c.eml": "From: x",
              },
            },
            changes,
          ),
        );

        assert.deepStrictEqual(
          changes,
          expectedChangesWithIssues(
            "# Parser issues\n\n1. no postings found: b.txt: recognized sender, but nothing was parsed\n2. unrecognized email format: c.eml: unsupported file type .eml\n",
          ),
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
          skippedRowWarning,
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
          skippedRowWarning,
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
          skippedRowWarning,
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
    "should fail with JobPostingsCsvReadError before loading the Preferences file when the Job postings CSV cannot be read",
    () =>
      Effect.gen(function* () {
        const changes: Change[] = [];
        const failure = yield* run().pipe(
          provideTestDoubles(
            {
              csvContents: null,
              preferencesContents: invalidPreferencesContents,
            },
            changes,
          ),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(83);
        assert.deepStrictEqual(changes, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read Job postings CSV [${jobPostingsCsv}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with JobPostingsCsvParseError before loading the Preferences file when the Job postings CSV is malformed",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            csvContents: 'Company\n"Umbrella\n',
            preferencesContents: null,
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(86);
        const errorLines = yield* TestConsole.errorLines;
        expect(errorLines).toHaveLength(1);
        expect(errorLines[0]).toMatch(
          /^❌ Job postings CSV \[\.\/job-postings\.csv\] is not valid CSV: /u,
        );
      }),
  );

  it.effect(
    "should fail with MissingCompanyColumnError before loading the Preferences file when the Job postings CSV has no Company column",
    () =>
      Effect.gen(function* () {
        const failure = yield* run().pipe(
          provideTestDoubles({
            csvContents: "Name\nUmbrella\n",
            preferencesContents: "not json{",
          }),
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(MissingCompanyColumnError);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Job postings CSV [${jobPostingsCsv}] is empty or has no Company column in its header row. Pass the CSV that the job-postings Helper prints.`,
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
