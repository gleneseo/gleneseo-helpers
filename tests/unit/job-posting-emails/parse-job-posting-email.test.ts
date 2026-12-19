import { assert, describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";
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

  describe("ZipRecruiter", () => {
    const zipPath = FilePath.make("abc - ZipRecruiter.txt");

    /** A trimmed, redacted ZipRecruiter email listing several jobs */
    const multiJob = `From: Phil @ ZipRecruiter <phil@ziprecruiter.com>
To:  <seeker@example.com>
Subject: Are you still interested in these jobs?
Received: 2026-11-20T17:35:33.000Z

 <https://www.ziprecruiter.com/km/REDACTED0?tsid=1>

 Hi Job Seeker,
 Here are some jobs you viewed but never applied to.

 Technician - Test - Level 3 - Day Shift (Must have RF experience, testing, ...  <https://www.ziprecruiter.com/km/REDACTED1?tsid=1&auth_token=REDACTED>

On Time Hire • Burbank, CA

 1-Click Apply  <https://www.ziprecruiter.com/km/REDACTED2?tsid=1>
 Senior Software Engineer  <https://www.ziprecruiter.com/km/REDACTED3?tsid=1&auth_token=REDACTED>

Bluebeam • Pasadena, CA • Remote

$133K - $176K/yr
Estimated Pay
 1-Click Apply  <https://www.ziprecruiter.com/km/REDACTED4?tsid=1>

 Show Me More →  <https://www.ziprecruiter.com/km/REDACTED5?tsid=1>

 Phil
 Your Career Advisor
`;

    const multiJobSubject = "Are you still interested in these jobs?";
    const multiJobReceivedAt = "2026-11-20T17:35:33.000Z";

    const parseZip = (text: string) => parse(text, zipPath);

    it.effect(
      "should return one Parsed posting per title and details line pair in an email listing several jobs",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseZip(multiJob), [
            {
              title:
                "Technician - Test - Level 3 - Day Shift (Must have RF experience, testing, ...",
              url: "https://www.ziprecruiter.com/km/REDACTED1?tsid=1&auth_token=REDACTED",
              company: "On Time Hire",
              subject: multiJobSubject,
              receivedAt: multiJobReceivedAt,
              lowSalary: false,
              hybrid: false,
              remote: false,
              inOffice: false,
              outOfState: false,
              inStateTooFar: false,
              ignoredTitle: false,
              location: "Burbank, CA",
              blacklisted: false,
            },
            {
              title: "Senior Software Engineer",
              url: "https://www.ziprecruiter.com/km/REDACTED3?tsid=1&auth_token=REDACTED",
              company: "Bluebeam",
              subject: multiJobSubject,
              receivedAt: multiJobReceivedAt,
              lowSalary: false,
              hybrid: false,
              remote: true,
              inOffice: false,
              outOfState: false,
              inStateTooFar: false,
              ignoredTitle: false,
              salary: "$133K - $176K/yr",
              location: "Pasadena, CA",
              blacklisted: false,
            },
          ]);
        }),
    );

    /** A trimmed, redacted ZipRecruiter email about a single job */
    const singleJob = `From: Phil @ ZipRecruiter <phil@ziprecruiter.com>
To:  <seeker@example.com>
Subject: Horizontal Talent is looking for candidates like you!
Received: 2026-12-02T09:59:43.000Z

 <https://www.ziprecruiter.com/km/REDACTED0?tsid=2>

 Hi Job Seeker,

 I recently found a Senior Associate, Full Stack Engineer job at Horizontal Talent for you! I think you'd be a great fit for it.

 Senior Associate, Full Stack Engineer
 <https://www.ziprecruiter.com/ekm/REDACTED1?tsid=2&auth_token=REDACTED>
 * Horizontal Talent
 * Los Angeles, CA • Hybrid
 *
$41 - $78/hr

 *
Full-time

 * New

 View Details  <https://www.ziprecruiter.com/ekm/REDACTED1?tsid=2&auth_token=REDACTED>

 View More Jobs  <https://www.ziprecruiter.com/km/REDACTED2?tsid=2>

 Phil
`;

    it.effect(
      "should return the Parsed posting of an email about a single job",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseZip(singleJob), [
            {
              title: "Senior Associate, Full Stack Engineer",
              url: "https://www.ziprecruiter.com/ekm/REDACTED1?tsid=2&auth_token=REDACTED",
              company: "Horizontal Talent",
              subject: "Horizontal Talent is looking for candidates like you!",
              receivedAt: "2026-12-02T09:59:43.000Z",
              lowSalary: false,
              hybrid: true,
              remote: false,
              inOffice: false,
              outOfState: false,
              inStateTooFar: false,
              ignoredTitle: false,
              salary: "$41 - $78/hr",
              location: "Los Angeles, CA",
              blacklisted: false,
            },
          ]);
        }),
    );

    /**
     * Builds a redacted ZipRecruiter email from its body lines
     *
     * @param lines - The lines of the email's body
     * @returns The email
     */
    const zipEmail = (...lines: readonly string[]) =>
      [
        "From: ZipRecruiter <alerts@ziprecruiter.com>",
        "Subject: Jobs for you",
        "Received: 2026-12-02T16:04:14.000Z",
        "",
        ...lines,
      ].join("\n");

    /** The fields the edge case tests check of each Parsed posting */
    const summary = (postings: Effect.Success<ReturnType<typeof parse>>) =>
      postings.map(({ title, company, location, hybrid, remote, salary }) => ({
        title,
        company,
        location,
        hybrid,
        remote,
        salary,
      }));

    it.effect(
      "should skip a title line whose next line is a bullet or has no details, and read the details without counts or missing parts",
      () =>
        Effect.gen(function* () {
          const postings = yield* parseZip(
            zipEmail(
              "Bulleted  <https://www.ziprecruiter.com/k/0>",
              "  * Acme • Austin, TX",
              "No details  <https://www.ziprecruiter.com/k/1>",
              "Acme",
              "With counts  <https://www.ziprecruiter.com/k/2>",
              "",
              "  Acme • Los Angeles, CA +2 • Hybrid +1 • Extra",
              "Company only  <https://www.ziprecruiter.com/k/3>",
              "Acme • ",
              "Empty location  <https://www.ziprecruiter.com/k/4>",
              "Acme •  • Remote",
              "Last line  <https://www.ziprecruiter.com/k/5>",
            ),
          );

          assert.deepStrictEqual(summary(postings), [
            {
              title: "With counts",
              company: "Acme",
              location: "Los Angeles, CA",
              hybrid: true,
              remote: false,
              salary: undefined,
            },
            {
              title: "Company only",
              company: "Acme •",
              location: "Unspecified",
              hybrid: false,
              remote: false,
              salary: undefined,
            },
            {
              title: "Empty location",
              company: "Acme",
              location: "Unspecified",
              hybrid: false,
              remote: true,
              salary: undefined,
            },
          ]);
        }),
    );

    it.effect(
      "should take the first salary line after the details and stop at the next title line",
      () =>
        Effect.gen(function* () {
          const postings = yield* parseZip(
            zipEmail(
              "First  <https://www.ziprecruiter.com/k/0>",
              "Acme • Austin, TX",
              "Estimated Pay",
              "  $120K - $150K/yr  ",
              "$1/hr",
              "Second  <https://www.ziprecruiter.com/k/1>",
              "Acme • Austin, TX",
              "1-Click Apply  <https://www.ziprecruiter.com/k/2>",
              "$90K/yr",
            ),
          );

          assert.deepStrictEqual(
            postings.map(({ salary }) => salary),
            ["$120K - $150K/yr", undefined],
          );
        }),
    );

    it.effect(
      "should read a single job's salary past later link lines, and keep counts and extra parts in its details",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseZip(
            zipEmail(
              "  Engineer  ",
              "<https://www.ziprecruiter.com/k/0>",
              "",
              "* Acme",
              "Austin, TX  • On-site +1 • Full-time",
              " <https://www.ziprecruiter.com/k/1>",
              "$60/hr",
            ),
          );

          assert.deepStrictEqual(
            summary(posting === undefined ? [] : [posting]),
            [
              {
                title: "Engineer",
                company: "Acme",
                location: "Austin, TX ",
                hybrid: false,
                remote: false,
                salary: "$60/hr",
              },
            ],
          );
          assert.isFalse(posting?.inOffice);
        }),
    );

    it.effect(
      "should skip a link line without a title above it, a company line or a details line, and say Unspecified for a single job without a location",
      () =>
        Effect.gen(function* () {
          const postings = yield* parseZip(
            zipEmail(
              "<https://www.ziprecruiter.com/k/0>",
              "* Acme",
              "* Austin, TX",
              "No company",
              "<https://www.ziprecruiter.com/k/1>",
              "  *Acme",
              "No location",
              "<https://www.ziprecruiter.com/k/2>",
              "*  Acme  ",
              "*",
              "No details",
              "<https://www.ziprecruiter.com/k/3>",
              "* Acme",
            ),
          );

          assert.deepStrictEqual(summary(postings), [
            {
              title: "No location",
              company: "Acme",
              location: "Unspecified",
              hybrid: false,
              remote: false,
              salary: undefined,
            },
          ]);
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
      "should fail with UnknownSenderError for an HTML email, whose headers are not read yet",
      () =>
        Effect.gen(function* () {
          const path = FilePath.make("/emails/abc - Built In.html");

          const failure = yield* parse(
            "<!-- From: Built In <support@builtin.com> -->",
            path,
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new UnknownSenderError({ path, sender: Option.none() }),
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
