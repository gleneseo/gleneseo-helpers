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

  describe("Blacklisted", () => {
    /**
     * Parses an email with one card per company and pairs each company with
     * its `blacklisted` flag
     *
     * @param companies - The company of each job card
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
        Effect.map((postings) =>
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
      "should return one Parsed posting per job URL with the title above it and the company and location below it",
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

  describe("preference flags", () => {
    /**
     * Parses a LinkedIn email with one job card under some parsing rules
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
      ).pipe(Effect.map(([posting]) => posting));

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
      parseJobPostingEmail(workAtAStartupPath, text, rules, []);

    /**
     * Builds a redacted YC Work at a Startup email with one job card
     *
     * @param card - The lines of the card, above its job URL line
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
      "should read the title, the company without its batch and the salary above each job URL",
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
      "should skip a job URL with fewer than two lines above it and keep a batch other than S, W, F or X",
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
