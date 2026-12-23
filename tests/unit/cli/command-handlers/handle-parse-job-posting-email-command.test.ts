import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, PlatformError, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import handleParseJobPostingEmailCommand from "../../../../src/cli/command-handlers/handle-parse-job-posting-email-command.js";
import FilePath from "../../../../src/helpers/file-path.js";
import DuplicateCompanyColumnsError from "../../../../src/job-posting-emails/duplicate-company-columns-error.js";
import EmailFileReadError from "../../../../src/job-posting-emails/email-file-read-error.js";
import JobPostingsCsvParseError from "../../../../src/job-posting-emails/job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "../../../../src/job-posting-emails/job-postings-csv-read-error.js";
import MissingCompanyColumnError from "../../../../src/job-posting-emails/missing-company-column-error.js";
import MissingEmailHeaderError from "../../../../src/job-posting-emails/missing-email-header-error.js";
import ParsedPostingSchemaError from "../../../../src/job-posting-emails/parsed-posting-schema-error.js";
import UnknownSenderError from "../../../../src/job-posting-emails/unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "../../../../src/job-posting-emails/unsupported-email-file-type-error.js";
import PreferencesFileParseError from "../../../../src/preferences/preferences-file-parse-error.js";
import PreferencesFileReadError from "../../../../src/preferences/preferences-file-read-error.js";
import PreferencesViolationsError from "../../../../src/preferences/preferences-violations-error.js";
import example from "../../../../preferences.example.json" with { type: "json" };

const emailPath = FilePath.make("/emails/19a1b2c3 - Job alert.txt");
const preferencesPath = FilePath.make("/config/preferences.json");
const jobPostingsCsvPath = FilePath.make("/runs/job-postings.csv");

/** A Preferences file that follows every rule */
const validPreferences = JSON.stringify(example);

/**
 * Builds a redacted LinkedIn Job posting email with one posting card per block
 *
 * @param cards - The lines of each card, above its `View job:` line
 * @param received - The email's `Received` header
 * @returns The email
 */
const linkedInEmail = (
  cards: readonly (readonly string[])[],
  received = "2026-12-02T16:04:14.000Z",
) =>
  [
    "From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>",
    "To: Job Seeker <seeker@example.com>",
    "Subject: Software Engineer at Société Générale",
    `Received: ${received}`,
    "",
    "Your job alert for Software Engineer",
    ...cards.flatMap((card, index) => [
      ...card,
      `View job: https://www.linkedin.com/comm/jobs/view/${String(index)}/?trackingId=REDACTED`,
      "---------------------------------------------------------",
    ]),
  ].join("\n");

const twoCardEmail = linkedInEmail([
  ["Software Engineer", "Société Générale", "Los Angeles, CA (Hybrid)"],
  ["Senior Engineer", "Acme", "Remote", "$150K - $200K/yr"],
]);

/** The stdout line for {@link twoCardEmail}, keys in the printed order */
const twoCardOutput =
  '[{"title":"Software Engineer","url":"https://www.linkedin.com/comm/jobs/view/0/?trackingId=REDACTED","company":"Société Générale","subject":"Software Engineer at Société Générale","receivedAt":"2026-12-02T16:04:14.000Z","lowSalary":false,"hybrid":true,"remote":false,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"location":"Los Angeles, CA (Hybrid)","blacklisted":false},' +
  '{"title":"Senior Engineer","url":"https://www.linkedin.com/comm/jobs/view/1/?trackingId=REDACTED","company":"Acme","subject":"Software Engineer at Société Générale","receivedAt":"2026-12-02T16:04:14.000Z","lowSalary":false,"hybrid":false,"remote":true,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"salary":"$150K - $200K/yr","location":"Remote","blacklisted":false}]';

const builtInPath = FilePath.make("/emails/19a1b2c3 - Jobs - - - today.html");

/**
 * Builds a Built In HTML email as the gmail Helper saves it
 *
 * @param body - The email's HTML
 * @param from - The email's `From` comment
 * @returns The email
 */
const builtInEmail = (body: string, from = "Built In <support@builtin.com>") =>
  `\ufeff<!-- From: ${from} -->\n` +
  "<!-- Subject: Jobs - - - today -->\n" +
  "<!-- Received: 2026-11-17T10:00:00.000Z -->\n" +
  `<html><body>${body}</body></html>`;

/** A Built In posting card that gives one Parsed posting */
const builtInCard =
  '<a href="https://builtin.com/job/engineer/1"><p>Globex</p><p>Engineer</p><p>$200K</p><p>Remote</p><p>Los Angeles, CA</p></a>';

/** The contents of each file; a path left out does not exist */
type Files = Partial<Record<string, string>>;

const defaultFiles: Files = {
  [emailPath]: twoCardEmail,
  [preferencesPath]: validPreferences,
  [jobPostingsCsvPath]: "Company,Notes\nInitech,x\n",
};

/**
 * Provides a file system whose `readFileString` returns each path's contents,
 * or fails with a `NotFound` system error for a path that has none, and a
 * test console
 *
 * @param overrides - The contents that replace the default files
 * @returns The layer, provided to the effect
 */
const provideTestDoubles = (overrides: Files = {}) => {
  const files: Files = { ...defaultFiles, ...overrides };

  return Effect.provide(
    Layer.mergeAll(
      FileSystem.layerNoop({
        readFileString: (path) => {
          const contents = files[path];
          return contents === undefined
            ? Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "readFileString",
                  pathOrDescriptor: path,
                }),
              )
            : Effect.succeed(contents);
        },
      }),
      TestConsole.layer,
    ),
  );
};

const run = (
  overrides: Files = {},
  quiet = false,
  email: typeof FilePath.Type = emailPath,
) =>
  handleParseJobPostingEmailCommand(
    email,
    preferencesPath,
    jobPostingsCsvPath,
    quiet,
  ).pipe(provideTestDoubles(overrides));

describe("handleParseJobPostingEmailCommand", () => {
  it.effect(
    "should print the Parsed postings as one line of compact JSON with keys in the printed order",
    () =>
      Effect.gen(function* () {
        yield* run();

        assert.deepStrictEqual(yield* TestConsole.logLines, [twoCardOutput]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `✅ Found 2 Parsed postings in email file [${emailPath}].`,
        ]);
      }),
  );

  it.effect(
    "should print the Parsed postings of a Built In HTML email saved by the gmail Helper, with no warning when it has as many Job links",
    () =>
      Effect.gen(function* () {
        yield* run(
          { [builtInPath]: builtInEmail(builtInCard) },
          false,
          builtInPath,
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, [
          '[{"title":"Engineer","url":"https://builtin.com/job/engineer/1","company":"Globex","subject":"Jobs --- today","receivedAt":"2026-11-17T10:00:00.000Z","lowSalary":false,"hybrid":false,"remote":true,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"salary":"$200K","location":"Los Angeles, CA","blacklisted":false}]',
        ]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `✅ Found 1 Parsed posting in email file [${builtInPath}].`,
        ]);
      }),
  );

  it.effect(
    "should print the Parsed postings and warn with both counts when a Built In email has more Job links than Parsed postings",
    () =>
      Effect.gen(function* () {
        yield* run(
          {
            [builtInPath]: builtInEmail(
              '<table><tr><td><a href="https://builtin.com/job/x/1"><div>Acme</div></td><div>Engineer</div><div>Remote</div><div>Austin, TX</div><div>$100K-$200K</div></a>',
            ),
          },
          false,
          builtInPath,
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, ["[]"]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `⚠️ Found 0 Parsed postings in email file [${builtInPath}], but it has 1 Job link. Some postings may have been dropped; report it as a bug.`,
        ]);
      }),
  );

  it.effect(
    "should count a Job link URL-encoded inside a click tracker that gives no Parsed posting",
    () =>
      Effect.gen(function* () {
        yield* run(
          {
            [builtInPath]: builtInEmail(
              builtInCard +
                '<a href="https://click.example.com/?u=https%3A%2F%2Fbuiltin.com%2Fjob%2Fstaff%2F2&amp;t=REDACTED"><p>Acme</p></a>',
            ),
          },
          false,
          builtInPath,
        );

        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `⚠️ Found 1 Parsed posting in email file [${builtInPath}], but it has 2 Job links. Some postings may have been dropped; report it as a bug.`,
        ]);
      }),
  );

  it.effect.each([
    {
      name: "a lowercase URL encoding",
      href: "https://click.example.com/?u=https%3a%2f%2fbuiltin.com%2fjob%2fstaff%2f2",
    },
    {
      name: "a double URL encoding",
      href: "https://click.example.com/?u=https%253A%252F%252Fbuiltin.com%252Fjob%252Fstaff%252F2",
    },
    {
      name: "a mixed-case host",
      href: "https://BuiltIn.com/job/staff/2",
    },
  ])("should count a Job link written with $name", ({ href }) =>
    Effect.gen(function* () {
      yield* run(
        {
          [builtInPath]: builtInEmail(
            `${builtInCard}<a href="${href}"><p>Acme</p><p>Staff Engineer</p></a>`,
          ),
        },
        false,
        builtInPath,
      );

      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        `⚠️ Found 1 Parsed posting in email file [${builtInPath}], but it has 2 Job links. Some postings may have been dropped; report it as a bug.`,
      ]);
    }),
  );

  it.effect(
    "should count each Job link once when misnested markup ends it early",
    () =>
      Effect.gen(function* () {
        yield* run(
          {
            [builtInPath]: builtInEmail(
              '<b><i><a href="https://builtin.com/job/engineer/1"><p>Globex</b><p>Engineer</i></a></p>',
            ),
          },
          false,
          builtInPath,
        );

        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `⚠️ Found 0 Parsed postings in email file [${builtInPath}], but it has 1 Job link. Some postings may have been dropped; report it as a bug.`,
        ]);
      }),
  );

  it.effect.each([
    { name: "a LinkedIn HTML email", from: "LinkedIn <jobs@linkedin.com>" },
  ])(
    "should not warn about Job links for $name, even with Built In links",
    ({ from }) =>
      Effect.gen(function* () {
        yield* run(
          {
            [builtInPath]: builtInEmail(
              '<a href="https://builtin.com/job/engineer/1"><p>Acme</p></a>',
              from,
            ),
          },
          false,
          builtInPath,
        );

        assert.deepStrictEqual(yield* TestConsole.logLines, ["[]"]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `⚠️ Found no Parsed postings in email file [${builtInPath}].`,
        ]);
      }),
  );

  it.effect(
    "should hide the Job links warning when quiet is set, still printing the Parsed postings",
    () =>
      Effect.gen(function* () {
        yield* run(
          {
            [builtInPath]: builtInEmail(
              builtInCard +
                '<a href="https://builtin.com/job/staff/2"><p>Acme</p></a>',
            ),
          },
          true,
          builtInPath,
        );

        assert.strictEqual((yield* TestConsole.logLines).length, 1);
        assert.include(
          (yield* TestConsole.logLines)[0],
          '"url":"https://builtin.com/job/engineer/1"',
        );
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      }),
  );

  it.effect("should name a single Parsed posting in the status message", () =>
    Effect.gen(function* () {
      yield* run({
        [emailPath]: linkedInEmail([["Engineer", "Acme", "Remote"]]),
      });

      assert.deepStrictEqual(yield* TestConsole.errorLines, [
        `✅ Found 1 Parsed posting in email file [${emailPath}].`,
      ]);
    }),
  );

  it.effect("should print the Parsed postings of a ZipRecruiter email", () =>
    Effect.gen(function* () {
      yield* run({
        [emailPath]: [
          "From: Phil @ ZipRecruiter <phil@ziprecruiter.com>",
          "To:  <seeker@example.com>",
          "Subject: Are you still interested in these jobs?",
          "Received: 2026-11-20T17:35:33.000Z",
          "",
          " Senior Software Engineer  <https://www.ziprecruiter.com/km/REDACTED?tsid=1> ",
          "",
          "Bluebeam • Pasadena, CA • Remote",
          "",
          "$190K - $220K/yr",
          "Estimated Pay ",
          " 1-Click Apply  <https://www.ziprecruiter.com/km/REDACTED?tsid=2> ",
        ].join("\n"),
      });

      assert.deepStrictEqual(yield* TestConsole.logLines, [
        '[{"title":"Senior Software Engineer","url":"https://www.ziprecruiter.com/km/REDACTED?tsid=1","company":"Bluebeam","subject":"Are you still interested in these jobs?","receivedAt":"2026-11-20T17:35:33.000Z","lowSalary":false,"hybrid":false,"remote":true,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"salary":"$190K - $220K/yr","location":"Pasadena, CA","blacklisted":false}]',
      ]);
    }),
  );

  it.effect(
    "should print an empty array and a status message when a known sender's email has no Parsed postings",
    () =>
      Effect.gen(function* () {
        yield* run({ [emailPath]: linkedInEmail([]) });

        assert.deepStrictEqual(yield* TestConsole.logLines, ["[]"]);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `⚠️ Found no Parsed postings in email file [${emailPath}].`,
        ]);
      }),
  );

  it.effect("should write no status message when quiet is set", () =>
    Effect.gen(function* () {
      yield* run({}, true);

      assert.deepStrictEqual(yield* TestConsole.logLines, [twoCardOutput]);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );

  it.effect(
    "should print the Parsed postings of a Wellfound email, splitting the workplace label off the location",
    () =>
      Effect.gen(function* () {
        yield* run({
          [emailPath]: [
            "From: Wellfound <team@hi.wellfound.com>",
            "Subject: New jobs - Wellfound",
            "Received: 2026-12-01T16:32:43.000Z",
            "",
            " Your job alerts for: Remote Only",
            "Software Engineer",
            "Globex / 51-200 Employees",
            " $245–285k | Hybrid, Los Angeles | years of exp",
            "Learn more",
            "<https://wellfound.com/jobs/REDACTED>",
          ].join("\n"),
        });

        assert.deepStrictEqual(yield* TestConsole.logLines, [
          '[{"title":"Software Engineer","url":"https://wellfound.com/jobs/REDACTED","company":"Globex","subject":"New jobs - Wellfound","receivedAt":"2026-12-01T16:32:43.000Z","lowSalary":false,"hybrid":true,"remote":false,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"salary":"$245–285k","location":"Los Angeles","blacklisted":false}]',
        ]);
      }),
  );

  it.effect.each([
    { name: "a header only", contents: "Company\n" },
    { name: "blank lines among rows", contents: "Source,Company\n\nX,Foo\n\n" },
  ])("should accept a Job postings CSV with $name", ({ contents }) =>
    Effect.gen(function* () {
      yield* run({ [jobPostingsCsvPath]: contents });

      assert.deepStrictEqual(yield* TestConsole.logLines, [twoCardOutput]);
      assert.deepStrictEqual(
        (yield* TestConsole.errorLines).filter((line) =>
          String(line).includes("has no company name"),
        ),
        [],
      );
    }),
  );

  it.effect(
    "should mark the Parsed postings whose company the Job postings CSV names as Blacklisted, ignoring case and spacing",
    () =>
      Effect.gen(function* () {
        yield* run({
          [jobPostingsCsvPath]: 'Notes,Company\nx,"  ACME "\ny,Initech\n',
        });

        assert.deepStrictEqual(yield* TestConsole.logLines, [
          twoCardOutput.replace(
            '"location":"Remote","blacklisted":false',
            '"location":"Remote","blacklisted":true',
          ),
        ]);
      }),
  );

  it.effect(
    "should warn once per row without a company with its line number, without changing standard out",
    () =>
      Effect.gen(function* () {
        const csv = 'Company,Notes\n\n"a\nb",c\n,x\nAcme,y\n,,,,,\n';
        yield* run({ [jobPostingsCsvPath]: csv });
        const warned = yield* TestConsole.errorLines;
        const warnings = warned.filter((line) =>
          String(line).includes("has no company name"),
        );

        assert.deepStrictEqual(warnings, [
          `⚠️ Row [5] of Job postings CSV [${jobPostingsCsvPath}] has no company name; skipping it.`,
          `⚠️ Row [7] of Job postings CSV [${jobPostingsCsvPath}] has no company name; skipping it.`,
        ]);
        assert.deepStrictEqual(
          warned.indexOf(warnings[0]) < warned.indexOf(warnings[1]),
          true,
        );
        assert.deepStrictEqual(yield* TestConsole.logLines, [
          twoCardOutput.replace(
            '"location":"Remote","blacklisted":false',
            '"location":"Remote","blacklisted":true',
          ),
        ]);
      }),
  );

  it.effect(
    "should hide the warnings for rows without a company with --quiet",
    () =>
      Effect.gen(function* () {
        yield* run({ [jobPostingsCsvPath]: "Company\n,\n" }, true);

        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
        assert.deepStrictEqual(yield* TestConsole.logLines, [twoCardOutput]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the email file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({ [emailPath]: undefined }).pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(EmailFileReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(80);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read email file [${emailPath}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Job postings CSV cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({ [jobPostingsCsvPath]: undefined }).pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(JobPostingsCsvReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(83);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read Job postings CSV [${jobPostingsCsvPath}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Job postings CSV is malformed",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({
          [jobPostingsCsvPath]: 'Company\n"Acme\n',
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(JobPostingsCsvParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(86);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        const lines = yield* TestConsole.errorLines;
        expect(String(lines[0])).toContain(
          `❌ Job postings CSV [${jobPostingsCsvPath}] is not valid CSV: `,
        );
      }),
  );

  it.effect.each([{ contents: "" }, { contents: "company\nAcme\n" }])(
    "should fail with a distinct exit code and log a message when the Job postings CSV has no Company column ($contents)",
    ({ contents }) =>
      Effect.gen(function* () {
        const failure = yield* run({ [jobPostingsCsvPath]: contents }).pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(MissingCompanyColumnError);
        expect(Runtime.getErrorExitCode(failure)).toBe(87);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Job postings CSV [${jobPostingsCsvPath}] is empty or has no Company column in its header row. Pass the CSV that the job-postings Helper prints.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Job postings CSV has two Company columns",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({
          [jobPostingsCsvPath]: "Company,Company\nAcme,Acme\n",
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(DuplicateCompanyColumnsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(88);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Job postings CSV [${jobPostingsCsvPath}] has more than one Company column in its header row. Keep one Company column.`,
        ]);
      }),
  );

  it.effect.each([
    { path: "/emails/abc - Job alert.eml", fileType: ".eml" },
    { path: "/emails/abc - Job alert", fileType: "(none)" },
  ])(
    "should fail with a distinct exit code and name the file type when the email file is $path",
    ({ path, fileType }) =>
      Effect.gen(function* () {
        const email = FilePath.make(path);

        const failure = yield* run(
          { [email]: twoCardEmail },
          false,
          email,
        ).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(UnsupportedEmailFileTypeError);
        expect(Runtime.getErrorExitCode(failure)).toBe(81);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Email file [${email}] has the unsupported file type ${fileType}. Pass a .txt or .html file saved by the gmail Helper.`,
        ]);
      }),
  );

  it.effect(
    "should fail with UnsupportedEmailFileTypeError when the email file has an unsupported type and cannot be read",
    () =>
      Effect.gen(function* () {
        const email = FilePath.make("/emails/abc - Software Engineer.eml");

        const failure = yield* run({}, false, email).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(UnsupportedEmailFileTypeError);
        expect(Runtime.getErrorExitCode(failure)).toBe(81);
      }),
  );

  it.effect.each(["Subject", "Received"])(
    "should fail with a distinct exit code and name the header when the email has no %s header",
    (header) =>
      Effect.gen(function* () {
        const failure = yield* run({
          [emailPath]: twoCardEmail.replace(
            new RegExp(`^${header}: .*\n`, "mu"),
            "",
          ),
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(MissingEmailHeaderError);
        expect(Runtime.getErrorExitCode(failure)).toBe(85);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Email file [${emailPath}] has no ${header} header. Pass a .txt file saved by the gmail Helper, which writes it.`,
        ]);
      }),
  );

  it.effect.each([
    {
      name: "a sender no parser handles",
      contents: twoCardEmail.replace(
        "jobalerts-noreply@linkedin.com",
        "alerts@example.com",
      ),
      sender: "LinkedIn Job Alerts <alerts@example.com>",
    },
    {
      name: "no From header",
      contents: "Subject: No sender\n\nBody",
      sender: "(missing)",
    },
  ])(
    "should fail with a distinct exit code and name the sender when the email has $name",
    ({ contents, sender }) =>
      Effect.gen(function* () {
        const failure = yield* run({ [emailPath]: contents }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(UnknownSenderError);
        expect(Runtime.getErrorExitCode(failure)).toBe(82);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ No parser handles the sender ${sender} of email file [${emailPath}]. Pass a Job posting email from a supported job site.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and list the violations when a Parsed posting fails the schema",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({
          [emailPath]: linkedInEmail(
            [["Engineer", "Acme", "Remote"]],
            "yesterday",
          ).replace(
            "https://www.linkedin.com/comm/jobs/view/0/?trackingId=REDACTED",
            "https://[bad",
          ),
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(ParsedPostingSchemaError);
        expect(Runtime.getErrorExitCode(failure)).toBe(84);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          [
            `❌ The Parsed postings of email file [${emailPath}] fail the Parsed posting schema. Report it as a bug.`,
            "0/url Expected an absolute URI",
            "0/receivedAt Expected an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z)",
          ].join("\n"),
        ]);
      }),
  );

  it.effect(
    "should list only the first ten violations when a Parsed posting fails the schema",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({
          [emailPath]: linkedInEmail(
            Array.from({ length: 12 }, () => ["Engineer", "Acme", "Remote"]),
            "yesterday",
          ),
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(ParsedPostingSchemaError);
        const [message] = yield* TestConsole.errorLines;
        const lines = String(message).split("\n");
        assert.strictEqual(lines.length, 12);
        assert.strictEqual(
          lines[10],
          "9/receivedAt Expected an RFC 3339 date-time (e.g. 2026-12-02T16:04:14.000Z)",
        );
        assert.strictEqual(lines[11], "... and 2 more");
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Preferences file cannot be read",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({ [preferencesPath]: undefined }).pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileReadError);
        expect(Runtime.getErrorExitCode(failure)).toBe(70);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not read Preferences file [${preferencesPath}]. Make sure the file exists and is readable.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and log a message when the Preferences file is not valid JSON",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({ [preferencesPath]: "not json{" }).pipe(
          Effect.flip,
        );

        expect(failure).toBeInstanceOf(PreferencesFileParseError);
        expect(Runtime.getErrorExitCode(failure)).toBe(71);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Preferences file [${preferencesPath}] is not valid JSON. Fix the JSON and try again.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code and list every violation when the Preferences file breaks the rules",
    () =>
      Effect.gen(function* () {
        const failure = yield* run({
          [preferencesPath]: JSON.stringify({ ...example, resume: undefined }),
        }).pipe(Effect.flip);

        expect(failure).toBeInstanceOf(PreferencesViolationsError);
        expect(Runtime.getErrorExitCode(failure)).toBe(72);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          [
            `❌ Preferences file [${preferencesPath}] breaks the Preferences rules. Fix each value listed below and try again.`,
            `${preferencesPath}: resume Missing key`,
          ].join("\n"),
        ]);
      }),
  );
  it.effect(
    "should print the Parsed postings of a YC Work at a Startup Job posting email",
    () =>
      Effect.gen(function* () {
        yield* run({
          [emailPath]: [
            "From: Y Combinator <workatastartup@ycombinator.com>",
            "To:  <seeker@example.com>",
            "Subject: YC startup jobs for you: Hooli (W22)",
            "Received: 2026-11-27T23:46:57.000Z",
            "",
            "Here are some job opportunities that match your profile on YC's Work at a Startup:",
            "",
            "Founding Engineer (remote)",
            "Hooli (W22)",
            "Software for offices",
            "TypeScript / Node.js",
            "$200K - $250K / 0.50% - 1.50%",
            "https://www.workatastartup.com/jobs/1",
          ].join("\n"),
        });

        assert.deepStrictEqual(yield* TestConsole.logLines, [
          '[{"title":"Founding Engineer (remote)","url":"https://www.workatastartup.com/jobs/1","company":"Hooli","subject":"YC startup jobs for you: Hooli (W22)","receivedAt":"2026-11-27T23:46:57.000Z","lowSalary":false,"hybrid":false,"remote":true,"inOffice":false,"outOfState":false,"inStateTooFar":false,"ignoredTitle":false,"salary":"$200K - $250K","location":"Remote","blacklisted":false}]',
        ]);
      }),
  );
});
