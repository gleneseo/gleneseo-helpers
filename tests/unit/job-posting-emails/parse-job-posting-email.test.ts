import { assert, describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { TestClock } from "effect/testing";
import parseJobPostingEmail from "../../../src/job-posting-emails/parse-job-posting-email.js";
import type ParsingRules from "../../../src/job-posting-emails/parsing-rules.js";
import FilePath from "../../../src/helpers/file-path.js";
import MissingEmailHeaderError from "../../../src/job-posting-emails/missing-email-header-error.js";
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
    outOfState: true,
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
const similarTo = `From: LinkedIn <jobs-noreply@linkedin.com>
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
 * Builds a redacted LinkedIn email with one posting card per block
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
  parseJobPostingEmail(path, text, rules, []).pipe(
    Effect.map(({ postings }) => postings),
  );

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
 * Builds the Parsed posting of a Dice posting card that sets no flag besides
 * the workplace ones and `outOfState`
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
  outOfState = false,
}: {
  readonly title: string;
  readonly url: string;
  readonly company: string;
  readonly location: string;
  readonly remote?: boolean;
  readonly outOfState?: boolean;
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
  outOfState,
  inStateTooFar: false,
  ignoredTitle: false,
  location,
  blacklisted: false,
});

const parseDice = (text: string) => parse(text, dicePath);

const builtInPath = FilePath.make("/emails/abc123 - subject.html");

/** A redacted Built In email body with one posting card */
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
 * Builds the Built In email of one posting card from its HTML
 *
 * @param card - The posting card's HTML, links included
 * @returns The email
 */
const builtInCards = (card: string) =>
  htmlEmail(builtInHeaders, `<html><body>${card}</body></html>`);

/**
 * Builds the Parsed posting of a Built In posting card that sets no flag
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
    it.effect("should return one Parsed posting per posting card", () =>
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
        text: similarTo,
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
      "should return no Parsed postings when the email has no posting card",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parse(linkedInEmail()), []);
        }),
    );
  });

  describe("Blacklisted", () => {
    /**
     * Parses an email with one card per company and pairs each company with
     * its `blacklisted` flag
     *
     * @param companies - The company of each posting card
     * @param blacklisting - The blacklist, alias groups and Company names
     * @returns An effect that resolves to each company and its flag
     */
    const blacklistedOf = (
      companies: readonly string[],
      {
        blacklist = [],
        aliases = [],
        companyNames = [],
      }: Partial<Pick<ParsingRules, "blacklist" | "aliases">> & {
        readonly companyNames?: readonly string[];
      },
    ) =>
      parseJobPostingEmail(
        linkedInPath,
        linkedInEmail(...companies.map((company) => ["Engineer", company])),
        { ...rules, blacklist, aliases },
        companyNames,
      ).pipe(
        Effect.map(({ postings }) =>
          postings.map(({ company, blacklisted }) => ({
            company,
            blacklisted,
          })),
        ),
      );

    it.effect(
      "should blacklist a company named in the Company names file, ignoring case and spacing",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* blacklistedOf(["CVS Health", "Calendly"], {
              companyNames: ["cvs \u00a0 HEALTH"],
            }),
            [
              { company: "CVS Health", blacklisted: true },
              { company: "Calendly", blacklisted: false },
            ],
          );
        }),
    );

    it.effect("should match only whole names, never a substring", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* blacklistedOf(["Metabase", "Meta"], {
            companyNames: ["Meta Platforms"],
            blacklist: ["Meta"],
          }),
          [
            { company: "Metabase", blacklisted: false },
            { company: "Meta", blacklisted: true },
          ],
        );
      }),
    );

    it.effect(
      "should blacklist every name of an alias group that shares a name with the Company names file or blacklist, chaining overlapping groups",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* blacklistedOf(
              ["Initrode", "Example Corp, Inc.", "Hooli", "Umbrella"],
              {
                companyNames: ["Acme"],
                blacklist: ["Example Corp"],
                aliases: [
                  { name: "Initech", aliases: ["Initrode"] },
                  { name: "Globex", aliases: ["INITECH"] },
                  {
                    name: "Example Corp, Inc.",
                    aliases: ["Example  Corp", "Globex"],
                  },
                  { name: "Acme Inc.", aliases: ["acme", "Hooli"] },
                  { name: "Umbrella", aliases: ["Massive Dynamic"] },
                ],
              },
            ),
            [
              { company: "Initrode", blacklisted: true },
              { company: "Example Corp, Inc.", blacklisted: true },
              { company: "Hooli", blacklisted: true },
              { company: "Umbrella", blacklisted: false },
            ],
          );
        }),
    );

    it.effect(
      "should blacklist no company when the Company names file and blacklist are both empty, even with alias groups",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* blacklistedOf(["Initech", "Initrode"], {
              aliases: [{ name: "Initech", aliases: ["Initrode"] }],
            }),
            [
              { company: "Initech", blacklisted: false },
              { company: "Initrode", blacklisted: false },
            ],
          );
        }),
    );
  });

  describe("Dice", () => {
    it.effect(
      "should return one Parsed posting per posting URL with the title above it and the company and location below it",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseDice(diceEmail), [
            dicePosting({
              title: "Senior Software Engineer",
              url: "https://www.dice.com/job-detail/REDACTED-1",
              company: "Acme Corp",
              location: "Austin, TX",
              outOfState: true,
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
      "should skip a posting URL with no title above it or no company below it",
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
      {
        location: "Los Angeles, CA or Remote in the US",
        chosen: "Remote in the US",
        remote: true,
      },
      {
        location: "Remote, US or Remote, Canada",
        chosen: "Remote, US",
        remote: true,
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

    /** A trimmed, redacted ZipRecruiter email listing several postings */
    const multiPosting = `From: Phil @ ZipRecruiter <phil@ziprecruiter.com>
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

    const multiPostingSubject = "Are you still interested in these jobs?";
    const multiPostingReceivedAt = "2026-11-20T17:35:33.000Z";

    const parseZip = (text: string) => parse(text, zipPath);

    it.effect(
      "should return one Parsed posting per title and details line pair in an email listing several postings",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseZip(multiPosting), [
            {
              title:
                "Technician - Test - Level 3 - Day Shift (Must have RF experience, testing, ...",
              url: "https://www.ziprecruiter.com/km/REDACTED1?tsid=1&auth_token=REDACTED",
              company: "On Time Hire",
              subject: multiPostingSubject,
              receivedAt: multiPostingReceivedAt,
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
              subject: multiPostingSubject,
              receivedAt: multiPostingReceivedAt,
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

    /** A trimmed, redacted ZipRecruiter email about a single posting */
    const singlePosting = `From: Phil @ ZipRecruiter <phil@ziprecruiter.com>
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
      "should return the Parsed posting of an email about a single posting",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(yield* parseZip(singlePosting), [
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
      "should read a single posting's salary past later link lines, and keep counts and extra parts in its details",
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
      "should skip a link line without a title above it, a company line or a details line, and say Unspecified for a single posting without a location",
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

  describe("preference flags", () => {
    /**
     * Parses a LinkedIn email with one posting card under some parsing rules
     *
     * @param card - The lines of the card, above its `View job:` line
     * @param overrides - The parsing rules that differ from {@link rules}
     * @returns The card's Parsed posting
     */
    const parseCard = (
      card: readonly string[],
      overrides: Partial<ParsingRules> = {},
    ) =>
      parseJobPostingEmail(
        linkedInPath,
        linkedInEmail(card),
        { ...rules, ...overrides },
        [],
      ).pipe(Effect.map(({ postings: [posting] }) => posting));

    const minimumSalary = { hourly: 60, yearly: 180_000 };

    it.effect.each([
      { salary: "$150K - $170K/yr", lowSalary: true },
      { salary: "$150K - $180K/yr", lowSalary: false },
      { salary: "$150K - $200K/yr", lowSalary: false },
      { salary: "$179,999", lowSalary: true },
      { salary: "$232-292k", lowSalary: false },
      { salary: "$150-170k", lowSalary: true },
      { salary: "$0.1M", lowSalary: true },
      { salary: "$1M", lowSalary: false },
      { salary: "$59.50/hr", lowSalary: true },
      { salary: "$55 - $60/hr", lowSalary: false },
      { salary: "$100/yr", lowSalary: true },
    ])(
      "should set lowSalary to $lowSalary for $salary",
      ({ salary, lowSalary }) =>
        Effect.gen(function* () {
          const posting = yield* parseCard(
            ["Engineer", "Acme", "Austin, TX", salary],
            { minimumSalary },
          );

          assert.strictEqual(posting?.lowSalary, lowSalary);
        }),
    );

    it.effect("should not set lowSalary without a salary", () =>
      Effect.gen(function* () {
        const posting = yield* parseCard(["Engineer", "Acme", "Austin, TX"], {
          minimumSalary,
        });

        assert.isFalse(posting?.lowSalary);
      }),
    );

    it.effect.each([
      { location: "Austin, TX", outOfState: true },
      { location: "Portland, or", outOfState: true },
      { location: "Hartford, Connecticut", outOfState: true },
      { location: "Austin, TX (Hybrid)", outOfState: true },
      { location: "Washington, DC", outOfState: true },
      { location: "Los Angeles, CA", outOfState: false },
      { location: "Los Angeles, CA (Remote)", outOfState: false },
      { location: "Burbank, California, United States", outOfState: false },
      { location: "Austin, TX, CA", outOfState: false },
      { location: "United States", outOfState: false },
      { location: "Remote", outOfState: false },
    ])(
      "should set outOfState to $outOfState for $location",
      ({ location, outOfState }) =>
        Effect.gen(function* () {
          const posting = yield* parseCard(["Engineer", "Acme", location]);

          assert.strictEqual(posting?.outOfState, outOfState);
        }),
    );

    it.effect("should not set outOfState without a location", () =>
      Effect.gen(function* () {
        const posting = yield* parseCard(["Engineer", "Acme"]);

        assert.isFalse(posting?.outOfState);
      }),
    );

    const inStateTooFar = [" San Diego ", "SACRAMENTO", " ", ""];

    it.effect.each([
      { location: "San Diego, CA", tooFar: true },
      { location: "sacramento, California (Hybrid)", tooFar: true },
      { location: "San Diego", tooFar: true },
      { location: "San Diego, Somewhere", tooFar: true },
      { location: "San Diego, TX", tooFar: false },
      { location: "Los Angeles, CA", tooFar: false },
      { location: "North San Diego, CA", tooFar: false },
    ])(
      "should set inStateTooFar to $tooFar for $location",
      ({ location, tooFar }) =>
        Effect.gen(function* () {
          const posting = yield* parseCard(["Engineer", "Acme", location], {
            inStateTooFar,
          });

          assert.strictEqual(posting?.inStateTooFar, tooFar);
        }),
    );

    it.effect(
      "should not set inStateTooFar without a location, even when a blank city is too far",
      () =>
        Effect.gen(function* () {
          const posting = yield* parseCard(["Engineer", "Acme"], {
            inStateTooFar,
          });

          assert.isFalse(posting?.inStateTooFar);
        }),
    );

    it.effect.each([
      { title: "Engineering Manager", ignored: true },
      { title: "Principal ENGINEER", ignored: true },
      { title: "Staff Software Engineer", ignored: false },
    ])("should set ignoredTitle to $ignored for $title", ({ title, ignored }) =>
      Effect.gen(function* () {
        const posting = yield* parseCard([title, "Acme", "Austin, TX"], {
          ignoredTitles: [" manager ", "Principal", " ", ""],
        });

        assert.strictEqual(posting?.ignoredTitle, ignored);
      }),
    );
  });

  describe("Wellfound", () => {
    const wellfoundPath = FilePath.make("abc - Wellfound.txt");

    const query = "?email_uid=1&utm_campaign=daily_subscription_digest";

    /**
     * A trimmed, redacted Wellfound Job posting email in the layout used
     * since 2026-12: the title sits above its link, the company line holds
     * the salary and location, and the posting link follows `View job`
     */
    const viewLinkEmail = `From: Wellfound <team@hi.wellfound.com>
To:  <seeker@example.com>
Subject: New job: Senior Software Engineer at Acme, and 1 more matches  - Wellfound
Received: 2026-12-04T16:32:43.000Z

Hi! I've found 2 new jobs matching your alert preferences.
 Your job alerts for: Remote Only
Unsubscribe from this alert
<https://wellfound.com/subscriptions/unsubscribe/REDACTED${query}>


<https://wellfound.com/company/acme/jobs${query}>
Senior Software Engineer, CAD Interoperability
<https://wellfound.com/jobs/REDACTED-1${query}&utm_content=job-title>
 Acme  / 11-50 Employees  $145k – $210k • No equity  |  Los Angeles, United
States, United Kingdom, Sydney  |  5 years of exp
 Actively Hiring  B2B  Early Stage
 Our take  Acme develops CAD software.
View job
<https://wellfound.com/jobs/REDACTED-1${query}&utm_content=view-job>


<https://wellfound.com/company/globex/jobs${query}>
Founding Forward Deployed Engineer
<https://wellfound.com/job_ads/email_clicks/REDACTED-2${query}&utm_content=job-title>
 Globex  / 1-10 Employees  $150k – $180k • 0.75% – 1.0%  |  Atlanta  |  5
years of exp
 B2B  Early Stage
 Our take  Globex is hiring a founding engineer.

 Promoted View job
<https://wellfound.com/job_ads/email_clicks/REDACTED-2${query}&utm_content=view-job>
 How often do you want to receive these alerts? Never
<https://wellfound.com/subscriptions/unsubscribe/REDACTED${query}>
`;

    const parseWellfound = (text: string) => parse(text, wellfoundPath);

    it.effect(
      "should return one Parsed posting per company line, with the title above it and the next posting link below it",
      () =>
        Effect.gen(function* () {
          const subject =
            "New job: Senior Software Engineer at Acme, and 1 more matches  - Wellfound";

          assert.deepStrictEqual(yield* parseWellfound(viewLinkEmail), [
            {
              title: "Senior Software Engineer, CAD Interoperability",
              url: `https://wellfound.com/jobs/REDACTED-1${query}&utm_content=view-job`,
              company: "Acme",
              subject,
              receivedAt: "2026-12-04T16:32:43.000Z",
              lowSalary: false,
              hybrid: false,
              remote: true,
              inOffice: false,
              outOfState: false,
              inStateTooFar: false,
              ignoredTitle: false,
              salary: "$145k – $210k • No equity",
              location: "Los Angeles, United States, United Kingdom, Sydney",
              blacklisted: false,
            },
            {
              title: "Founding Forward Deployed Engineer",
              url: `https://wellfound.com/job_ads/email_clicks/REDACTED-2${query}&utm_content=view-job`,
              company: "Globex",
              subject,
              receivedAt: "2026-12-04T16:32:43.000Z",
              lowSalary: false,
              hybrid: false,
              remote: false,
              inOffice: false,
              outOfState: false,
              inStateTooFar: false,
              ignoredTitle: false,
              salary: "$150k – $180k • 0.75% – 1.0%",
              location: "Atlanta",
              blacklisted: false,
            },
          ]);
        }),
    );

    it.effect("should take the posting link below a Learn more line", () =>
      Effect.gen(function* () {
        const postings = yield* parseWellfound(
          viewLinkEmail.replaceAll("View job", "Learn more"),
        );

        assert.deepStrictEqual(
          postings.map(({ company, url }) => ({ company, url })),
          [
            {
              company: "Acme",
              url: `https://wellfound.com/jobs/REDACTED-1${query}&utm_content=view-job`,
            },
            {
              company: "Globex",
              url: `https://wellfound.com/job_ads/email_clicks/REDACTED-2${query}&utm_content=view-job`,
            },
          ],
        );
      }),
    );

    it.effect(
      "should read the title before the company when the company line holds both",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseWellfound(
            viewLinkEmail.replace(
              " Acme  / 11-50",
              " Staff Engineer   Acme Labs  / 11-50",
            ),
          );

          assert.deepStrictEqual(
            posting && { title: posting.title, company: posting.company },
            { title: "Staff Engineer", company: "Acme Labs" },
          );
        }),
    );

    it.effect(
      "should skip a company line with no posting link below it or no title above it",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseWellfound(
              learnMoreEmail("Austin")
                .replace("Staff Software Engineer, AI Infrastructure\n", "")
                .replace(" Your job alerts for: Software Engineer\n", "")
                .concat("Globex / 1-10 Employees\nLearn more\nNo link\n"),
            ),
            [],
          );
        }),
    );

    it.effect(
      "should give no salary and an unspecified location when the company line has neither",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseWellfound(
            learnMoreEmail("Austin").replace(
              " $245–285k | Austin | years of exp | Full-time\n",
              "",
            ),
          );

          assert.deepStrictEqual(
            posting && { salary: posting.salary, location: posting.location },
            { salary: undefined, location: "Unspecified" },
          );
        }),
    );

    /**
     * Builds a redacted Wellfound Job posting email in the older `Learn more`
     * layout, with one posting whose company sits on its own line
     *
     * @param location - The posting's location
     * @param search - The search that found the posting
     * @returns The email
     */
    const learnMoreEmail = (location: string, search = "Software Engineer") =>
      `From: Wellfound <team@hi.wellfound.com>
Subject: New jobs - Wellfound
Received: 2026-12-01T16:32:43.000Z

 Your job alerts for: ${search}

Staff Software Engineer, AI Infrastructure

Acme / 51-200 Employees

 $245–285k | ${location} | years of exp | Full-time
Learn more
<https://wellfound.com/jobs/REDACTED${query}>
`;

    /**
     * The location and workplace flags of the only Parsed posting of a
     * Wellfound Job posting email
     *
     * @param text - The email
     * @returns The location and workplace flags
     */
    const parseWorkplace = (text: string) =>
      parseWellfound(text).pipe(
        Effect.map((postings) =>
          postings.map(({ location, inOffice, hybrid, remote }) => ({
            location,
            inOffice,
            hybrid,
            remote,
          })),
        ),
      );

    const noFlags = { inOffice: false, hybrid: false, remote: false };

    it.effect(
      "should read the company on its own line, with the title above it and the salary below it",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseWellfound(learnMoreEmail("Austin"));

          assert.deepStrictEqual(
            posting && {
              title: posting.title,
              company: posting.company,
              salary: posting.salary,
              location: posting.location,
              remote: posting.remote,
            },
            {
              title: "Staff Software Engineer, AI Infrastructure",
              company: "Acme",
              salary: "$245–285k",
              location: "Austin",
              remote: false,
            },
          );
        }),
    );

    it.effect("should let a workplace label beat the Remote Only search", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parseWorkplace(
            learnMoreEmail("In office, Los Angeles", "Remote Only"),
          ),
          [{ location: "Los Angeles", ...noFlags, inOffice: true }],
        );
      }),
    );

    it.effect.each([
      {
        location: "In office, Los Angeles",
        flag: "inOffice",
        city: "Los Angeles",
      },
      {
        location: "Onsite, Los Angeles",
        flag: "inOffice",
        city: "Los Angeles",
      },
      {
        location: "On-site, Los Angeles",
        flag: "inOffice",
        city: "Los Angeles",
      },
      { location: "Hybrid, Los Angeles", flag: "hybrid", city: "Los Angeles" },
      { location: "Remote, Los Angeles", flag: "remote", city: "Los Angeles" },
      {
        location: "Remote only, Los Angeles",
        flag: "remote",
        city: "Los Angeles",
      },
      {
        location: "Onsite or remote, New York",
        flag: "remote",
        city: "New York",
      },
    ])(
      "should set $flag and keep $city for the location $location",
      ({ location, flag, city }) =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseWorkplace(learnMoreEmail(location)),
            [{ location: city, ...noFlags, [flag]: true }],
          );
        }),
    );

    it.effect.each([
      { location: "Remote", flag: "remote" },
      { location: "Remote only", flag: "remote" },
      { location: "In office", flag: "inOffice" },
    ])(
      "should keep the text of the location $location, which is only a workplace label, and set $flag",
      ({ location, flag }) =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parseWorkplace(learnMoreEmail(location, "Remote Only")),
            [{ location, ...noFlags, [flag]: true }],
          );
        }),
    );

    it.effect(
      "should split a workplace label off a location that continues on the next line",
      () =>
        Effect.gen(function* () {
          const [acme] = yield* parseWorkplace(
            viewLinkEmail.replace(
              "|  Los Angeles, United",
              "|  In office, Los Angeles, United",
            ),
          );

          assert.deepStrictEqual(acme, {
            location: "Los Angeles, United States, United Kingdom, Sydney",
            ...noFlags,
            inOffice: true,
          });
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
      "should read the company, title, salary, workplace and location of each posting link",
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

    it.effect.each([
      {
        name: "hybrid in Los Angeles over in office there",
        workplaces: "On-site and Hybrid",
        location: "Los Angeles, CA",
        flag: "hybrid",
      },
      {
        name: "in office in Los Angeles over an unknown workplace",
        workplaces: "Contract and On-site",
        location: "Los Angeles, CA",
        flag: "inOffice",
      },
      {
        name: "the first workplace listed when the location isn't Los Angeles",
        workplaces: "On-site and Hybrid",
        location: "Austin",
        flag: "inOffice",
      },
      ...["los angeles, CA", "Downtown Los Angeles", "LOS ANGELES"].map(
        (location) => ({
          name: `hybrid in ${location}, which is Los Angeles in any case`,
          workplaces: "On-site and Hybrid",
          location,
          flag: "hybrid",
        }),
      ),
      ...["East Los Angeles2", "XLos Angeles", "Los Angelesé"].map(
        (location) => ({
          name: `the first workplace listed in ${location}, where Los Angeles is part of a longer word`,
          workplaces: "On-site and Hybrid",
          location,
          flag: "inOffice",
        }),
      ),
    ])("should choose $name", ({ workplaces, location, flag }) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parseHtml(
            builtInCards(
              `<a href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Engineer</p><p>${workplaces}</p><p>${location}</p></a>`,
            ),
          ),
          [builtInPosting({ location, [flag]: true })],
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
      "should give an unspecified location to a posting link with only a company and a title",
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

    it.effect(
      "should decode legacy entities without a semicolon in a posting link's href",
      () =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(
            builtInCards(
              '<a href="https://builtin.com/job/engineer/1?a=1&not=2&copy=3"><p>Acme</p><p>Engineer</p></a>',
            ),
          );

          assert.strictEqual(
            posting?.url,
            "https://builtin.com/job/engineer/1?a=1\u00ac=2\u00a9=3",
          );
        }),
    );

    it.effect("should read the last href of a link that has two", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* parseHtml(
            builtInCards(
              '<a href="https://example.com/" href="https://builtin.com/job/engineer/1"><p>Acme</p><p>Engineer</p></a>',
            ),
          ),
          [builtInPosting({ location: "Unspecified" })],
        );
      }),
    );

    it.effect.each(["style", "xmp"])(
      "should leave entities in the text of a %s element undecoded",
      (element) =>
        Effect.gen(function* () {
          const [posting] = yield* parseHtml(
            builtInCards(
              `<a href="https://builtin.com/job/engineer/1"><${element}>p&amp;q</${element}><p>Engineer</p></a>`,
            ),
          );

          assert.strictEqual(posting?.company, "p&amp;q");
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
      "should skip a posting link with fewer than two text pieces or that never ends",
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
      "should start over at a posting link inside another and end the posting link at any closing link tag",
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

    it.effect.each([
      { header: "Subject", line: `Subject: ${subject}\n` },
      { header: "Received", line: "Received: 2026-12-02T16:04:14.000Z\n" },
    ])(
      "should fail with MissingEmailHeaderError naming $header when a .txt email with postings has no $header header",
      ({ header, line }) =>
        Effect.gen(function* () {
          const failure = yield* parse(withoutCountLine.replace(line, "")).pipe(
            Effect.flip,
          );

          assert.deepStrictEqual(
            failure,
            new MissingEmailHeaderError({ path: linkedInPath, header }),
          );
        }),
    );

    it.effect(
      "should name the Subject header first when a .txt email with postings has neither Subject nor Received",
      () =>
        Effect.gen(function* () {
          const failure = yield* parse(
            withoutCountLine
              .replace(`Subject: ${subject}\n`, "")
              .replace("Received: 2026-12-02T16:04:14.000Z\n", ""),
          ).pipe(Effect.flip);

          assert.deepStrictEqual(
            failure,
            new MissingEmailHeaderError({
              path: linkedInPath,
              header: "Subject",
            }),
          );
        }),
    );

    it.effect(
      "should return no Parsed postings for a .txt email without postings or Subject and Received headers",
      () =>
        Effect.gen(function* () {
          assert.deepStrictEqual(
            yield* parse("From: jobs-noreply@linkedin.com\n\nNo postings"),
            [],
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

  describe("YC Work at a Startup", () => {
    const workAtAStartupPath = FilePath.make("abc - YC startup jobs.txt");

    /** A trimmed, redacted YC Work at a Startup Job posting email */
    const workAtAStartupEmail = `From: Y Combinator <workatastartup@ycombinator.com>
To:  <seeker@example.com>
Subject: YC startup jobs for you: RevenueCat (S18), FluxCap (P26), and 8 more
Received: 2026-11-27T23:46:57.000Z

Hi, Job Seeker,

Read the story: https://www.workatastartup.com/blog/REDACTED

Here are some job opportunities that match your profile on YC's Work at a Startup:

Senior Data Scientist, Product
RevenueCat (S18)
Build and grow your app business
$220K / 
https://www.workatastartup.com/jobs/119213

Forward Deployed Engineer
FirstWork (S24)
Applied AI for workforce operations
 / 
https://www.workatastartup.com/jobs/122385

Founding Engineer
e2e (W26)
the software verification layer for the agentic coding era
LLMs / Android / iOS
$80K - $150K / 0.50% - 1.50%
https://www.workatastartup.com/jobs/121124


478 new jobs have been posted on Work at a Startup since your last visit.
View all jobs: https://www.workatastartup.com/jobs
`;

    const parseWorkAtAStartup = (text: string) =>
      parse(text, workAtAStartupPath);

    /**
     * Builds a redacted YC Work at a Startup email with one posting card
     *
     * @param card - The lines of the card, above its posting URL line
     * @returns The email
     */
    const workAtAStartupCard = (...card: readonly string[]) =>
      [
        "From: Y Combinator <workatastartup@ycombinator.com>",
        "Subject: YC startup jobs for you",
        "Received: 2026-11-27T23:46:57.000Z",
        "",
        ...card,
        "https://www.workatastartup.com/jobs/1",
      ].join("\n");

    it.effect(
      "should read the title, the company without its batch and the salary above each posting URL",
      () =>
        Effect.gen(function* () {
          const postings = yield* parseWorkAtAStartup(workAtAStartupEmail);

          const shared = {
            subject:
              "YC startup jobs for you: RevenueCat (S18), FluxCap (P26), and 8 more",
            receivedAt: "2026-11-27T23:46:57.000Z",
            lowSalary: false,
            hybrid: false,
            remote: false,
            inOffice: false,
            outOfState: false,
            inStateTooFar: false,
            ignoredTitle: false,
          };

          assert.deepStrictEqual(postings, [
            {
              title: "Senior Data Scientist, Product",
              url: "https://www.workatastartup.com/jobs/119213",
              company: "RevenueCat",
              ...shared,
              salary: "$220K",
              location: "Unspecified",
              blacklisted: false,
            },
            {
              title: "Forward Deployed Engineer",
              url: "https://www.workatastartup.com/jobs/122385",
              company: "FirstWork",
              ...shared,
              location: "Unspecified",
              blacklisted: false,
            },
            {
              title: "Founding Engineer",
              url: "https://www.workatastartup.com/jobs/121124",
              company: "e2e",
              ...shared,
              salary: "$80K - $150K",
              location: "Unspecified",
              blacklisted: false,
            },
          ]);
        }),
    );

    it.effect.each([
      { title: "Founding Engineer (remote)" },
      { title: "Founding Engineer (Remote) " },
    ])(
      "should make the posting remote, located Remote, for the title $title",
      ({ title }) =>
        Effect.gen(function* () {
          const [posting] = yield* parseWorkAtAStartup(
            workAtAStartupCard(title, "Acme (W22)", "$150K - $200K /"),
          );

          assert.deepStrictEqual(
            posting && {
              title: posting.title,
              remote: posting.remote,
              location: posting.location,
            },
            { title: title.trim(), remote: true, location: "Remote" },
          );
        }),
    );

    it.effect.each([
      { line: "$220 - $285 / 0.10%", salary: "$220 - $285/hr" },
      { line: "$85 /", salary: "$85/hr" },
      { line: "$999.50 /", salary: "$999.50/hr" },
      { line: "$1,000 /", salary: "$1,000" },
      { line: "$ /", salary: "$" },
      { line: "$500k /", salary: "$500k" },
      { line: "$900 - $1.5M /", salary: "$900 - $1.5M" },
      { line: "$150K - $200K / monthlyish", salary: "$150K - $200K" },
      { line: "$150K - $200K / 1.00% - 5.00%", salary: "$150K - $200K" },
    ])(
      "should read the salary $salary from the pay line $line",
      ({ line, salary }) =>
        Effect.gen(function* () {
          const [posting] = yield* parseWorkAtAStartup(
            workAtAStartupCard("Engineer", "Acme", "Tagline", line),
          );

          assert.strictEqual(posting?.salary, salary);
        }),
    );

    it.effect.each([
      { line: "$12K / monthly", reason: "monthly pay" },
      {
        line: "$12K / monthly-ish",
        reason: "pay followed by the word monthly",
      },
      { line: "€50K - €80K /", reason: "pay in another currency" },
      { line: "/", reason: "no pay" },
      { line: "$150K", reason: "a last line without a slash" },
      { line: "Rust/Go / TypeScript", reason: "a skills line" },
    ])("should give no salary for $reason", ({ line }) =>
      Effect.gen(function* () {
        const [posting] = yield* parseWorkAtAStartup(
          workAtAStartupCard("Engineer", "Acme", "Tagline", line),
        );

        assert.isDefined(posting);
        assert.notProperty(posting, "salary");
      }),
    );

    it.effect(
      "should skip a posting URL with fewer than two lines above it and keep a batch other than S, W, F or X",
      () =>
        Effect.gen(function* () {
          const postings = yield* parseWorkAtAStartup(
            workAtAStartupCard(
              "Lonely title",
              "https://www.workatastartup.com/jobs/2",
              "",
              "Engineer",
              "FluxCap (P26)",
            ),
          );

          assert.deepStrictEqual(
            postings.map(({ title, company, url }) => ({
              title,
              company,
              url,
            })),
            [
              {
                title: "Engineer",
                company: "FluxCap (P26)",
                url: "https://www.workatastartup.com/jobs/1",
              },
            ],
          );
        }),
    );
  });
});
