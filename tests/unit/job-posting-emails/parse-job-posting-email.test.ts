import { assert, describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { TestClock } from "effect/testing";
import parseJobPostingEmail from "../../../src/job-posting-emails/parse-job-posting-email.js";
import type ParsingRules from "../../../src/job-posting-emails/parsing-rules.js";
import FilePath from "../../../src/helpers/file-path.js";
import UnknownSenderError from "../../../src/job-posting-emails/unknown-sender-error.js";
import UnsupportedEmailFileTypeError from "../../../src/job-posting-emails/unsupported-email-file-type-error.js";

/** Parsing rules that set no flag */
const rules: ParsingRules = {
  minimumSalary: { hourly: 0, yearly: 0 },
  inStateTooFar: [],
  ignoredTitles: [],
  blacklist: [],
  aliases: [],
};

const linkedInPath = FilePath.make("abc - LinkedIn.txt");

/** A trimmed, redacted LinkedIn Job posting email, before 2026-11 */
const withoutCountLine = `From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>
To: Job Seeker <seeker@example.com>
Subject: You may be a fit for CVS Health’s Senior Software Development Engineer role - Actively recruiting
Received: 2026-12-02T16:04:14.000Z

Your job alert for Senior Software Engineer TypeScript Node.js in United States
Senior Software Development Engineer
CVS Health
Austin, TX

This company is actively hiring
View job: https://www.linkedin.com/comm/jobs/view/4496559310/?trackingId=REDACTED

---------------------------------------------------------


Senior Full Stack Engineer
Calendly
Los Angeles, CA (Remote)
View job: https://www.linkedin.com/comm/jobs/view/4472758210/?trackingId=REDACTED

---------------------------------------------------------

See all jobs on LinkedIn:  https://www.linkedin.com/comm/jobs/search-results/?REDACTED
`;

const subject =
  "You may be a fit for CVS Health’s Senior Software Development Engineer role - Actively recruiting";

/** The Parsed postings of {@link withoutCountLine} */
const withoutCountLinePostings = [
  {
    title: "Senior Software Development Engineer",
    url: "https://www.linkedin.com/comm/jobs/view/4496559310/?trackingId=REDACTED",
    company: "CVS Health",
    subject,
    receivedAt: "2026-12-02T16:04:14.000Z",
    lowSalary: false,
    hybrid: false,
    remote: false,
    inOffice: false,
    outOfState: false,
    inStateTooFar: false,
    ignoredTitle: false,
    location: "Austin, TX",
    blacklisted: false,
  },
  {
    title: "Senior Full Stack Engineer",
    url: "https://www.linkedin.com/comm/jobs/view/4472758210/?trackingId=REDACTED",
    company: "Calendly",
    subject,
    receivedAt: "2026-12-02T16:04:14.000Z",
    lowSalary: false,
    hybrid: false,
    remote: true,
    inOffice: false,
    outOfState: false,
    inStateTooFar: false,
    ignoredTitle: false,
    location: "Los Angeles, CA (Remote)",
    blacklisted: false,
  },
];

/**
 * The same email since 2026-11, with a count line under the
 * `Your job alert for` header
 *
 * @param count - The count line
 * @returns The email
 */
const withCountLine = (count: string) =>
  withoutCountLine.replace(
    "in United States\n",
    `in United States\n${count}\n\n`,
  );

/** A trimmed, redacted newer LinkedIn email with greeting and "is hiring" intro lines */
const isHiring = `From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>
To: Job Seeker <job.seeker@example.com>
Subject: Prudentia Sciences Staff Software Engineer (Full Stack): starting at $200K/year
Received: 2026-12-15T16:04:13.000Z

Hi Job Seeker,
Prudentia Sciences is hiring for a Staff Software Engineer (Full Stack) role. This is based on your alert for “Staff Software Engineer Typescript Node.js”.            
Staff Software Engineer (Full Stack)
Prudentia Sciences
United States
View job: https://www.linkedin.com/comm/jobs/view/4499595136/

---------------------------------------------------------
  
            
Staff Software Development Engineer
CVS Health
Hartford, CT

This company is actively hiring
View job: https://www.linkedin.com/comm/jobs/view/4502219468/

---------------------------------------------------------
`;

/** A trimmed, redacted "You may be a fit" LinkedIn email */
const youMayBeAFit = `From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>
To: Job Seeker <job.seeker@example.com>
Subject: You may be a fit for Divergent’s Full Stack Software Engineer role - Actively recruiting
Received: 2026-12-15T18:04:15.000Z

Hi Job Seeker,
Divergent is hiring for a Full Stack Software Engineer role. This is based on your alert for “Staff Software Engineer, Senior Software Engineer, Senior Full…”.            
Full Stack Software Engineer
Divergent
Los Angeles, CA

This company is actively hiring
Apply with resume & profile
View job: https://www.linkedin.com/comm/jobs/view/4499501534/

---------------------------------------------------------
  
            
Staff Full Stack Software Engineer
Divergent
Los Angeles, CA

This company is actively hiring
Apply with resume & profile
View job: https://www.linkedin.com/comm/jobs/view/4499508213/

---------------------------------------------------------
`;

/** A trimmed, redacted "Jobs similar to" LinkedIn email */
const jobsSimilarTo = `From: LinkedIn <jobs-noreply@linkedin.com>
To: Job Seeker <job.seeker@example.com>
Subject: New jobs similar to Staff Full Stack Software Engineer at Divergent
Received: 2026-12-16T00:04:14.000Z

Jobs similar to Staff Full Stack Software Engineer at Divergent https://www.linkedin.com/comm/jobs/view/4499508213
  
            
Staff Software Engineer, Fullstack
Oscar Health
Los Angeles
View job: https://www.linkedin.com/comm/jobs/view/4486276887/

---------------------------------------------------------
  
            
Staff Software Engineer, Fullstack
Thrive Market
Los Angeles
View job: https://www.linkedin.com/comm/jobs/view/4475864006/

---------------------------------------------------------
`;

/**
 * Builds a redacted LinkedIn email with one job card per block
 *
 * @param cards - The lines of each card, above its `View job:` line
 * @returns The email
 */
const linkedInEmail = (...cards: readonly (readonly string[])[]) =>
  [
    "From: LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>",
    "Subject: Job alert",
    "Received: 2026-12-02T16:04:14.000Z",
    "",
    "Your job alert for Software Engineer",
    ...cards.flatMap((card, index) => [
      ...card,
      `View job: https://www.linkedin.com/comm/jobs/view/${String(index)}/`,
      "---------------------------------------------------------",
    ]),
  ].join("\n");

const parse = (text: string, path = linkedInPath) =>
  parseJobPostingEmail(path, text, rules, []);

const dicePath = FilePath.make("abc - Dice.txt");

const diceSubject = "New jobs for Software Engineer";

/**
 * Builds a synthetic, redacted Dice Job posting email
 *
 * @param body - The email's body
 * @returns The email
 */
const diceEmailWith = (body: string) => `From: Dice <alerts@dice.com>
To: Job Seeker <seeker@example.com>
Subject: ${diceSubject}
Received: 2026-12-10T15:00:00.000Z

${body}`;

/** A synthetic Dice Job posting email, with a title that wraps */
const diceEmail = diceEmailWith(`Your Dice job alert

Senior Software Engineer
<https://www.dice.com/job-detail/REDACTED-1>
Acme Corp
Austin, TX

Staff Engineer,
TypeScript and Node.js
  <https://www.dice.com/job-detail/REDACTED-2>

Globex

Los Angeles, CA

Unsubscribe: <https://www.dice.com/unsubscribe/REDACTED>
`);

/**
 * Builds the Parsed posting of a Dice job card that sets no flag besides
 * the workplace ones
 *
 * @param card - The posting's own fields and flags
 * @returns The Parsed posting
 */
const dicePosting = ({
  title,
  url,
  company,
  location,
  remote = false,
}: {
  readonly title: string;
  readonly url: string;
  readonly company: string;
  readonly location: string;
  readonly remote?: boolean;
}) => ({
  title,
  url,
  company,
  subject: diceSubject,
  receivedAt: "2026-12-10T15:00:00.000Z",
  lowSalary: false,
  hybrid: false,
  remote,
  inOffice: false,
  outOfState: false,
  inStateTooFar: false,
  ignoredTitle: false,
  location,
  blacklisted: false,
});

const parseDice = (text: string) => parse(text, dicePath);

const builtInPath = FilePath.make("/emails/abc123 - subject.html");

/** A redacted Built In email body with one job card */
const builtInBody =
  '<html><body><a href="https://builtin.com/job/engineer/1">' +
  "<p>Acme</p><p>Engineer</p><p>Remote</p><p>Los Angeles, CA</p></a></body></html>";

/** The headers of a Built In email, as the gmail Helper writes them */
const builtInHeaders = {
  From: "Built In <jobs@builtin.com>",
  Received: "2026-11-17T10:00:00.000Z",
};

/**
 * Builds an HTML Job posting email the way the gmail Helper writes it: a
 * byte order mark, then each header as a comment
 *
 * @param headers - Each header's value, with any hyphen separation already
 * applied
 * @param body - The email's own HTML
 * @returns The email
 */
const htmlEmail = (
  headers: Readonly<Record<string, string>>,
  body = builtInBody,
) =>
  "\ufeff" +
  Object.entries(headers)
    .map(([name, value]) => `<!-- ${name}: ${value} -->\n`)
    .join("") +
  body;

const parseHtml = (text: string, path = builtInPath) => parse(text, path);

/**
 * Builds the Built In email of one job card from its HTML
 *
 * @param card - The job card's HTML, links included
 * @returns The email
 */
const builtInCards = (card: string) =>
  htmlEmail(builtInHeaders, `<html><body>${card}</body></html>`);

/**
 * Builds the Parsed posting of a Built In job card that sets no flag
 * besides the workplace ones
 *
 * @param card - The posting's own fields and flags
 * @returns The Parsed posting
 */
const builtInPosting = ({
  title = "Engineer",
  url = "https://builtin.com/job/engineer/1",
  company = "Acme",
  location = "Los Angeles, CA",
  salary,
  hybrid = false,
  remote = false,
  inOffice = false,
}: {
  readonly title?: string;
  readonly url?: string;
  readonly company?: string;
  readonly location?: string;
  readonly salary?: string;
  readonly hybrid?: boolean;
  readonly remote?: boolean;
  readonly inOffice?: boolean;
}) => ({
  title,
  url,
  company,
  subject: "subject",
  receivedAt: "2026-11-17T10:00:00.000Z",
  lowSalary: false,
  hybrid,
  remote,
  inOffice,
  outOfState: false,
  inStateTooFar: false,
  ignoredTitle: false,
  ...(salary === undefined ? {} : { salary }),
  location,
  blacklisted: false,
});

describe("parseJobPostingEmail", () => {
  describe("LinkedIn", () => {
    it.effect("should return one Parsed posting per job card", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parse(withoutCountLine),
          withoutCountLinePostings,
        );
      }),
    );

    it.effect(
      "should read an email with Windows or old Mac line endings like one with Unix line endings",
      () =>
        Effect.gen(function* () {
          for (const lineEnding of ["\r\n", "\r"]) {
            assert.deepStrictEqual(
              yield* parse(withoutCountLine.replaceAll("\n", lineEnding)),
              withoutCountLinePostings,
            );
          }
        }),
    );

    it.effect.each([
      "30+ new jobs match your preferences.",
      "1 new job matches your preferences.",
      "5 new jobs match your preferences",
    ])("should not shift the first card when the count line is %s", (count) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parse(withCountLine(count)),
          withoutCountLinePostings,
        );
      }),
    );

    it.effect(
      "should keep a card line that mentions preferences when it is not the count line",
      () =>
        Effect.gen(function* () {
          const title = "Engineer, User Preferences Platform";

          const [first] = yield* parse(
            withoutCountLine.replace(
              "Senior Software Development Engineer\n",
              `${title}\n`,
            ),
          );

          assert.strictEqual(first?.title, title);
          assert.strictEqual(first?.company, "CVS Health");
        }),
    );

    it.effect.each([
      {
        name: "is hiring",
        text: isHiring,
        title: "Staff Software Engineer (Full Stack)",
        company: "Prudentia Sciences",
        location: "United States",
      },
      {
        name: "you may be a fit",
        text: youMayBeAFit,
        title: "Full Stack Software Engineer",
        company: "Divergent",
        location: "Los Angeles, CA",
      },
      {
        name: "jobs similar to",
        text: jobsSimilarTo,
        title: "Staff Software Engineer, Fullstack",
        company: "Oscar Health",
        location: "Los Angeles",
      },
    ])(
      "should not shift the first card for the intro lines of a $name email",
      ({ text, title, company, location }) =>
        Effect.gen(function* () {
          const postings = yield* parse(text);

          assert.strictEqual(postings.length, 2);
          assert.deepStrictEqual(
            postings.map(({ title, company, location }) => ({
              title,
              company,
              location,
            }))[0],
            { title, company, location },
          );
          for (const posting of postings) {
            assert.isFalse(posting.title.startsWith("Hi "));
            assert.isFalse(posting.title.startsWith("Jobs similar to"));
            assert.notInclude(posting.company, " is hiring for a ");
          }
        }),
    );

    it.effect.each([
      { label: "(Hybrid)", flags: [true, false, false] },
      { label: "(Remote)", flags: [false, true, false] },
      { label: "(On-site)", flags: [false, false, true] },
      { label: "(onsite)", flags: [false, false, true] },
      { label: "(On site)", flags: [false, false, true] },
    ])(
      "should set the workplace flags from a $label label",
      ({ label, flags }) =>
        Effect.gen(function* () {
          const [posting] = yield* parse(
            linkedInEmail(["Engineer", "Acme", `Austin, TX ${label}`]),
          );

          assert.deepStrictEqual(
            [posting?.hybrid, posting?.remote, posting?.inOffice],
            flags,
          );
        }),
    );

    it.effect(
      "should set remote when the location says remote without a label",
      () =>
        Effect.gen(function* () {
          const [remote, unflagged] = yield* parse(
            linkedInEmail(
              ["Engineer", "Acme", "Remote, United States"],
              ["Engineer", "Acme", "Remoteville, TX"],
            ),
          );

          assert.isTrue(remote?.remote);
          assert.isFalse(unflagged?.remote);
        }),
    );

    it.effect(
      "should take the first salary line after the location and leave salary out without one",
      () =>
        Effect.gen(function* () {
          const [withSalary, withoutSalary] = yield* parse(
            linkedInEmail(
              [
                "Engineer",
                "Acme",
                "Austin, TX",
                "This company is actively hiring",
                "$150K - $200K/yr",
                "$1/hr",
              ],
              ["Engineer", "Acme", "Austin, TX"],
            ),
          );

          assert.strictEqual(withSalary?.salary, "$150K - $200K/yr");
          assert.deepStrictEqual(Object.keys(withSalary ?? {}), [
            "title",
            "url",
            "company",
            "subject",
            "receivedAt",
            "lowSalary",
            "hybrid",
            "remote",
            "inOffice",
            "outOfState",
            "inStateTooFar",
            "ignoredTitle",
            "salary",
            "location",
            "blacklisted",
          ]);
          assert.notProperty(withoutSalary, "salary");
        }),
    );

    it.effect(
      "should say Unspecified for a card without a location and skip a card without a company",
      () =>
        Effect.gen(function* () {
          const postings = yield* parse(
            linkedInEmail(["Engineer", "Acme"], ["Lonely title"]),
          );

          assert.deepStrictEqual(
            postings.map(({ title, location }) => ({ title, location })),
            [{ title: "Engineer", location: "Unspecified" }],
          );
        }),
    );

    it.effect(
      "should return no Parsed postings when the email has no job card",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parse(linkedInEmail()), []);
        }),
    );
  });

  describe("Dice", () => {
    it.effect(
      "should return one Parsed posting per job URL with the title above it and the company and location below it",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseDice(diceEmail), [
            dicePosting({
              title: "Senior Software Engineer",
              url: "https://www.dice.com/job-detail/REDACTED-1",
              company: "Acme Corp",
              location: "Austin, TX",
            }),
            dicePosting({
              title: "Staff Engineer, TypeScript and Node.js",
              url: "https://www.dice.com/job-detail/REDACTED-2",
              company: "Globex",
              location: "Los Angeles, CA",
            }),
          ]);
        }),
    );

    it.effect(
      "should give a location starting with Posted as an unspecified location",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseDice(
            diceEmailWith(
              "Engineer\n<https://www.dice.com/job-detail/REDACTED>\nAcme\nPosted 2 days ago\n",
            ),
          );

          assert.strictEqual(posting?.location, "Unspecified");
        }),
    );

    it.effect(
      "should give an unspecified location when no line follows the company",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseDice(
            diceEmailWith(
              "Engineer\n<https://www.dice.com/job-detail/REDACTED>\nAcme\n\n",
            ),
          );

          assert.strictEqual(posting?.location, "Unspecified");
        }),
    );

    it.effect(
      "should skip a job URL with no title above it or no company below it",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseDice(
              diceEmailWith(
                "<https://www.dice.com/job-detail/REDACTED-1>\nAcme\nAustin, TX\n\nEngineer\n<https://www.dice.com/job-detail/REDACTED-2>\n  \n",
              ),
            ),
            [],
          );
        }),
    );

    it.effect.each([
      {
        location: "Remote or Washington, USA",
        chosen: "Remote",
        remote: true,
      },
      {
        location: "Austin, TX and Remote",
        chosen: "Remote",
        remote: true,
      },
      {
        location: "Seattle, WA OR Austin, TX",
        chosen: "Seattle, WA",
        remote: false,
      },
      {
        location: "Austin, TX or Los Angeles, CA",
        chosen: "Austin, TX",
        remote: false,
      },
    ])(
      "should choose $chosen among the options listed in $location",
      ({ location, chosen, remote }) =>
        Effect.gen(function* () {
          const [posting] = yield* parseDice(
            diceEmailWith(
              `Engineer\n<https://www.dice.com/job-detail/REDACTED>\nAcme\n${location}\n`,
            ),
          );

          assert.strictEqual(posting?.location, chosen);
          assert.strictEqual(posting?.remote, remote);
        }),
    );
  });

  describe("HTML headers", () => {
    it.effect(
      "should read the subject and received time from the leading comments rather than the file name",
      () =>
        Effect.gen(function* () {
          const subject = "Jobs for you: " + "x".repeat(200);

          const [posting] = yield* parseHtml(
            htmlEmail({ ...builtInHeaders, Subject: subject }),
            FilePath.make("/emails/abc123 - Jobs for you_ xxx.html"),
          );

          assert.strictEqual(posting?.subject, subject);
          assert.strictEqual(posting?.receivedAt, "2026-11-17T10:00:00.000Z");
        }),
    );

    it.effect.each([
      { written: "Senior - - Staff roles", subject: "Senior -- Staff roles" },
      { written: "Jobs - - - today", subject: "Jobs --- today" },
      { written: "Re: - ->bad<!- -", subject: "Re: -->bad<!--" },
    ])(
      "should undo the hyphen separation in $written",
      ({ written, subject }) =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(
            htmlEmail({ ...builtInHeaders, Subject: written }),
          );

          assert.strictEqual(posting?.subject, subject);
        }),
    );

    it.effect(
      "should take the subject from the file name without its gmail message ID when there is no Subject comment",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(
            htmlEmail(builtInHeaders),
            FilePath.make("/emails/18f3a9c0de12b4a7 - New jobs at Acme.html"),
          );

          assert.strictEqual(posting?.subject, "New jobs at Acme");
        }),
    );

    it.effect(
      "should take the received time from the clock when there is no Received comment",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-18T09:30:15.123Z"));

          const [posting] = yield* parseHtml(
            htmlEmail({ From: builtInHeaders.From }),
          );

          assert.strictEqual(posting?.receivedAt, "2026-12-18T09:30:15.123Z");
        }),
    );

    it.effect("should ignore header comments inside the email's own HTML", () =>
      Effect.gen(function* () {
        const [posting] = yield* parseHtml(
          htmlEmail(
            {},
            `<html><!-- Subject: injected --><!-- Received: 2020-01-01T00:00:00.000Z -->${builtInBody}`,
          ),
          FilePath.make("/emails/abc123 - Real subject.html"),
        );

        assert.strictEqual(posting?.subject, "Real subject");
        assert.strictEqual(posting?.receivedAt, "1970-01-01T00:00:00.000Z");
      }),
    );

    it.effect("should read the first of repeated header comments", () =>
      Effect.gen(function* () {
        const [posting] = yield* parseHtml(
          "\ufeff<!-- Subject: First -->\n<!-- Subject: Second -->\n" +
            builtInBody,
        );

        assert.strictEqual(posting?.subject, "First");
      }),
    );
  });

  describe("Built In", () => {
    it.effect("should recognize a Built In email by its sender", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parseHtml(htmlEmail({ From: builtInHeaders.From })),
          [
            {
              ...builtInPosting({ remote: true }),
              receivedAt: "1970-01-01T00:00:00.000Z",
            },
          ],
        );
      }),
    );

    it.effect(
      "should read the company, title, salary, workplace and location of each job link",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Senior Engineer</p><p>$150K-$200K</p><p>Hybrid</p><p>Los Angeles, CA</p></a>' +
                  '<a href="https://builtin.com/company/globex">Globex</a>' +
                  '<a href="https://click.example.com/?u=https%3A%2F%2Fbuiltin.com%2Fjob%2Fstaff%2F2&amp;t=REDACTED"><p>Globex</p><p>Staff Engineer</p><p>In-Office</p><p>San Diego, CA</p></a>',
              ),
            ),
            [
              builtInPosting({
                title: "Senior Engineer",
                salary: "$150K-$200K",
                hybrid: true,
              }),
              builtInPosting({
                title: "Staff Engineer",
                url: "https://click.example.com/?u=https%3A%2F%2Fbuiltin.com%2Fjob%2Fstaff%2F2&t=REDACTED",
                company: "Globex",
                location: "San Diego, CA",
                inOffice: true,
              }),
            ],
          );
        }),
    );

    it.effect(
      "should choose among the workplaces listed in Hybrid and Remote",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Engineer</p><p>Hybrid and Remote</p><p>Los Angeles, CA</p></a>',
              ),
            ),
            [builtInPosting({ remote: true })],
          );
        }),
    );

    it.effect(
      "should drop every text piece equal to the salary before reading the workplace and location",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Engineer</p><p>$150K</p><p>Remote</p><p>$150K</p><p>Los Angeles, CA</p></a>',
              ),
            ),
            [builtInPosting({ salary: "$150K", remote: true })],
          );
        }),
    );

    it.effect(
      "should give an unspecified location to a job link with only a company and a title",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Engineer</p></a>',
              ),
            ),
            [builtInPosting({ location: "Unspecified" })],
          );
        }),
    );

    it.effect(
      "should decode entities and collapse whitespace in each text piece",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(
            builtInCards(
              '<a href="https://builtin.com/job/engineer/1"><p>Smith &amp; Sons</p><p>&nbsp; Senior\n   Engineer&#8217;s&nbsp;</p><p> \n </p></a>',
            ),
          );

          assert.strictEqual(posting?.company, "Smith & Sons");
          assert.strictEqual(posting?.title, "Senior Engineer\u2019s");
          assert.strictEqual(posting?.location, "Unspecified");
        }),
    );

    it.effect("should split a text piece at a comment inside it", () =>
      Effect.gen(function* () {
        const [posting] = yield* parseHtml(
          builtInCards(
            '<a href="https://builtin.com/job/engineer/1">Acme<!-- break -->Engineer</a>',
          ),
        );

        assert.strictEqual(posting?.company, "Acme");
        assert.strictEqual(posting?.title, "Engineer");
      }),
    );

    it.effect(
      "should skip a job link with fewer than two text pieces or that never ends",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/engineer/1"><p>Acme</p></a>' +
                  '<a href="https://builtin.com/job/engineer/2"><p>Acme</p><p>Engineer</p>',
              ),
            ),
            [],
          );
        }),
    );

    it.effect(
      "should start over at a job link inside another and end the job link at any closing link tag",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseHtml(
              builtInCards(
                '<a href="https://builtin.com/job/old/1"><p>Old</p>' +
                  '<a href="https://builtin.com/job/engineer/1"><p>Acme</p><a href="https://example.com/">Engineer</a><p>Remote</p></a>',
              ),
            ),
            [builtInPosting({ location: "Unspecified" })],
          );
        }),
    );
  });

  describe("routing", () => {
    it.effect.each([
      { path: "/emails/abc - LinkedIn.eml", extension: ".eml" },
      { path: "/emails/abc - LinkedIn", extension: "" },
      { path: "/emails/.txt", extension: "" },
      { path: "/emails/abc.", extension: "" },
    ])(
      "should fail with UnsupportedEmailFileTypeError naming the extension of $path",
      ({ path, extension }) =>
        Effect.gen(function* () {
          const failure = yield* parse(
            withoutCountLine,
            FilePath.make(path),
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new UnsupportedEmailFileTypeError({
              path: FilePath.make(path),
              extension,
            }),
          );
        }),
    );

    it.effect(
      "should fail with UnknownSenderError naming the sender when no parser handles it",
      () =>
        Effect.gen(function* () {
          const failure = yield* parse(
            withoutCountLine.replace(
              "jobalerts-noreply@linkedin.com",
              "alerts@example.com",
            ),
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new UnknownSenderError({
              path: linkedInPath,
              sender: Option.some("LinkedIn Job Alerts <alerts@example.com>"),
            }),
          );
        }),
    );

    it.effect(
      "should fail with UnknownSenderError without a sender when the email has no From header",
      () =>
        Effect.gen(function* () {
          const failure = yield* parse(
            "Subject: No sender\n\nView job: https://www.linkedin.com/",
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new UnknownSenderError({
              path: linkedInPath,
              sender: Option.none(),
            }),
          );
        }),
    );

    it.effect(
      "should fail with UnknownSenderError naming the From comment of an HTML email even when it has Built In links",
      () =>
        Effect.gen(function* () {
          const failure = yield* parseHtml(
            htmlEmail({ From: "Spam <deals@example.com>" }),
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new UnknownSenderError({
              path: builtInPath,
              sender: Option.some("Spam <deals@example.com>"),
            }),
          );
        }),
    );

    it.effect.each([
      { case: "no From comment", headers: {} },
      { case: "an empty From comment", headers: { From: "" } },
    ])(
      "should parse an HTML email with $case as Built In when it has Built In links",
      ({ headers }) =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(htmlEmail(headers));

          assert.strictEqual(posting?.company, "Acme");
        }),
    );

    it.effect(
      "should fail with UnknownSenderError without a sender for an HTML email with no From comment and no Built In links",
      () =>
        Effect.gen(function* () {
          const failure = yield* parseHtml(htmlEmail({}, "<p>hello</p>")).pipe(
            Effect.flip,
          );

          assert.deepStrictEqual(
            failure,
            new UnknownSenderError({
              path: builtInPath,
              sender: Option.none(),
            }),
          );
        }),
    );

    it.effect("should match the sender's domain ignoring case", () =>
      Effect.gen(function* () {
        const postings = yield* parse(
          withoutCountLine.replace(
            "jobalerts-noreply@linkedin.com",
            "JOBALERTS-NOREPLY@LINKEDIN.COM",
          ),
        );

        assert.strictEqual(postings.length, 2);
      }),
    );

    it.effect(
      "should read the last of repeated headers, skip a line without a colon and accept an email with no body",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parse(
              "From: someone@example.com\nNot a header\nFrom: jobs-noreply@linkedin.com",
            ),
            [],
          );
        }),
    );
  });
});
