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

  describe("Wellfound", () => {
    const wellfoundPath = FilePath.make("abc - Wellfound.txt");

    const query = "?email_uid=1&utm_campaign=daily_subscription_digest";

    /**
     * A trimmed, redacted Wellfound Job posting email in the layout used
     * since 2026-12: the title sits above its link, the company line holds
     * the salary and location, and the job link follows `View job`
     */
    const viewJobEmail = `From: Wellfound <team@hi.wellfound.com>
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
      "should return one Parsed posting per company line, with the title above it and the next job link below it",
      () =>
        Effect.gen(function* () {
          const subject =
            "New job: Senior Software Engineer at Acme, and 1 more matches  - Wellfound";

          assert.deepStrictEqual(yield* parseWellfound(viewJobEmail), [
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

    it.effect("should take the job link below a Learn more line", () =>
      Effect.gen(function* () {
        const postings = yield* parseWellfound(
          viewJobEmail.replaceAll("View job", "Learn more"),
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
            viewJobEmail.replace(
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
      "should skip a company line with no job link below it or no title above it",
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
     * @param alert - The alert that found the posting
     * @returns The email
     */
    const learnMoreEmail = (location: string, alert = "Software Engineer") =>
      `From: Wellfound <team@hi.wellfound.com>
Subject: New jobs - Wellfound
Received: 2026-12-01T16:32:43.000Z

 Your job alerts for: ${alert}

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

    it.effect("should let a workplace label beat the Remote Only alert", () =>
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
            viewJobEmail.replace(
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
