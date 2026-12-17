import { assert, describe, it } from "@effect/vitest";
import { Record } from "effect";
import findSchemaViolations from "../../../src/preferences/find-schema-violations.js";
import example from "../../../preferences.example.json" with { type: "json" };
import { violationLines } from "../../support/preferences-violation-lines.js";

/** A Preferences file that follows every rule */
const valid = example;

/** Finds the schema violations in the given input, as `<location> <message>` lines */
const linesFor = (input: unknown) =>
  violationLines(findSchemaViolations(input));

/** Finds the schema violations in the valid file with one value replaced */
const linesWith = (key: string, value: unknown) =>
  linesFor({ ...valid, [key]: value });

const trimmed =
  "Expected a trimmed string: no leading or trailing whitespace, and words separated by single whitespace characters";

describe("findSchemaViolations", () => {
  it("should find no violations in the example Preferences file", () => {
    assert.deepStrictEqual(linesFor(valid), []);
  });

  it("should find no violations when the optional keys are missing", () => {
    assert.deepStrictEqual(
      linesFor(
        Record.remove(Record.remove(valid, "outputHome"), "processedLabel"),
      ),
      [],
    );
  });

  it.each([
    "resume",
    "profile",
    "matchPercentages",
    "matchLimits",
    "senders",
    "minimumSalary",
    "blacklist",
    "aliases",
    "ignoredTitles",
    "blacklistReasons",
    "ignoredTitleReasons",
    "automaticLow",
    "inStateTooFar",
  ] as const)("should report a missing required %s key", (key) => {
    assert.deepStrictEqual(linesFor(Record.remove(valid, key)), [
      `${key} Missing key`,
    ]);
  });

  it("should reject the former domains key", () => {
    assert.deepStrictEqual(
      linesFor({
        ...Record.remove(valid, "senders"),
        domains: ["linkedin.com"],
      }),
      ["senders Missing key", "domains Expected no excess property"],
    );
  });

  it.each<[string, unknown, string]>([
    ["profile", {}, "profile/personalFacts"],
    ["matchPercentages", { high: 80 }, "matchPercentages/medium"],
    ["matchPercentages", { medium: 60 }, "matchPercentages/high"],
    ["matchLimits", { high: 2 }, "matchLimits/medium"],
    ["matchLimits", { medium: 4 }, "matchLimits/high"],
    ["minimumSalary", { yearly: 180000 }, "minimumSalary/hourly"],
    ["minimumSalary", { hourly: 85 }, "minimumSalary/yearly"],
    ["aliases", [{ aliases: ["Acme Inc."] }], "aliases/0/name"],
    ["aliases", [{ name: "Acme" }], "aliases/0/aliases"],
  ] as const)(
    "should report a missing nested key in %s",
    (key, value, location) => {
      assert.deepStrictEqual(linesWith(key, value), [
        `${location} Missing key`,
      ]);
    },
  );

  it.each<[string, unknown, string]>([
    ["(root)", { ...valid, colour: "blue" }, "colour"],
    [
      "profile",
      { ...valid, profile: { personalFacts: [], age: 40 } },
      "profile/age",
    ],
    [
      "matchPercentages",
      { ...valid, matchPercentages: { medium: 60, high: 80, low: 1 } },
      "matchPercentages/low",
    ],
    [
      "matchLimits",
      { ...valid, matchLimits: { medium: 4, high: 2, low: 9 } },
      "matchLimits/low",
    ],
    [
      "minimumSalary",
      { ...valid, minimumSalary: { hourly: 85, yearly: 180000, monthly: 1 } },
      "minimumSalary/monthly",
    ],
    [
      "aliases",
      { ...valid, aliases: [{ name: "Acme", aliases: ["A"], note: "x" }] },
      "aliases/0/note",
    ],
  ])("should report an unknown key in %s", (_, input, location) => {
    assert.deepStrictEqual(linesFor(input), [
      `${location} Expected no excess property`,
    ]);
  });

  it("should report a Preferences file that is not an object at the root", () => {
    assert.deepStrictEqual(linesFor([]), ["(root) Expected object"]);
  });

  it("should report a value of the wrong type", () => {
    assert.deepStrictEqual(linesWith("resume", 42), ["resume Expected string"]);
  });

  describe("trimmed strings", () => {
    it.each([
      "",
      " ",
      " Crypto",
      "Crypto ",
      "Data  engineering",
      "Data\n\tengineering",
    ])("should report the string %j", (reason) => {
      assert.deepStrictEqual(linesWith("blacklistReasons", [reason]), [
        `blacklistReasons/0 ${trimmed}`,
      ]);
    });

    it("should accept words separated by single whitespace characters", () => {
      assert.deepStrictEqual(
        linesWith("blacklistReasons", ["Data engineering", "AI\tcompany"]),
        [],
      );
    });

    it("should report an untrimmed string of every kind", () => {
      const lines = linesFor({
        ...valid,
        resume: " r.json",
        outputHome: "~/a ",
        processedLabel: " Jobs",
        profile: { personalFacts: ["US  citizen"] },
        senders: [" linkedin.com"],
        blacklist: ["Acme "],
        aliases: [{ name: "Acme  Corp", aliases: ["Acme "] }],
        ignoredTitles: ["Lead "],
        blacklistReasons: [" Crypto"],
        ignoredTitleReasons: [" Wrong"],
        automaticLow: ["web3 "],
        inStateTooFar: ["San  Jose"],
      });
      assert.deepStrictEqual(
        [
          "resume",
          "outputHome",
          "processedLabel",
          "profile/personalFacts/0",
          "senders/0",
          "blacklist/0",
          "aliases/0/name",
          "aliases/0/aliases/0",
          "ignoredTitles/0",
          "blacklistReasons/0",
          "ignoredTitleReasons/0",
          "automaticLow/0",
          "inStateTooFar/0",
        ].filter((location) => !lines.includes(`${location} ${trimmed}`)),
        [],
      );
    });
  });

  describe("string patterns", () => {
    it.each<[string, unknown, string, string]>([
      ["resume", "/a/resume.txt", "resume", "Expected a path ending in .json"],
      [
        "outputHome",
        "job-tracking",
        "outputHome",
        "Expected a path starting with / or ~/, or exactly ~",
      ],
      [
        "outputHome",
        "~job-tracking",
        "outputHome",
        "Expected a path starting with / or ~/, or exactly ~",
      ],
      [
        "senders",
        ["LinkedIn.com"],
        "senders/0",
        "Expected a lowercase domain or email address (e.g. linkedin.com or alerts@ziprecruiter.com)",
      ],
      [
        "senders",
        ["@linkedin.com"],
        "senders/0",
        "Expected a lowercase domain or email address (e.g. linkedin.com or alerts@ziprecruiter.com)",
      ],
      [
        "blacklist",
        ["Acme!"],
        "blacklist/0",
        "Expected a company name: a letter or digit, then letters, digits, spaces or & + , . ' ( ) -",
      ],
      [
        "aliases",
        [{ name: "-Acme", aliases: ["Acme"] }],
        "aliases/0/name",
        "Expected a company name: a letter or digit, then letters, digits, spaces or & + , . ' ( ) -",
      ],
      [
        "aliases",
        [{ name: "Acme", aliases: ["Acme_Inc"] }],
        "aliases/0/aliases/0",
        "Expected a company name: a letter or digit, then letters, digits, spaces or & + , . ' ( ) -",
      ],
      [
        "ignoredTitles",
        ["Engineering, Manager"],
        "ignoredTitles/0",
        "Expected a title: a letter, digit or ., then letters, digits, spaces or + # . -",
      ],
      [
        "automaticLow",
        ["web3!"],
        "automaticLow/0",
        "Expected a topic: a letter, digit or ., then letters, digits, spaces or + # . / -",
      ],
      [
        "inStateTooFar",
        ["San Francisco, CA"],
        "inStateTooFar/0",
        "Expected a city: a letter, then letters, spaces or . ' -",
      ],
    ])(
      "should report the %s value %j that breaks its pattern",
      (key, value, location, message) => {
        assert.deepStrictEqual(linesWith(key, value), [
          `${location} ${message}`,
        ]);
      },
    );

    it.each<[string, unknown]>([
      ["resume", "resume.json"],
      ["outputHome", "/srv/job-tracking"],
      ["outputHome", "~"],
      ["outputHome", "~/job-tracking"],
      ["senders", ["linkedin.com", "jobs-alerts+1@mail.example.co.uk"]],
      ["blacklist", ["AT&T", "Procter & Gamble (P&G)", "O'Reilly, Inc.", "3M"]],
      ["ignoredTitles", [".NET Developer", "C# Lead", "C++ Engineer"]],
      ["automaticLow", ["CI/CD", ".NET", "C#"]],
      ["inStateTooFar", ["St. Helena", "Coeur d'Alene", "Yorba-Linda"]],
    ])("should accept the %s value %j", (key, value) => {
      assert.deepStrictEqual(linesWith(key, value), []);
    });
  });

  describe("string maximum lengths", () => {
    /**
     * Each case: the key, how its value is built around a string, where that
     * string is reported, its maximum length, and how many characters the
     * builder adds to the string
     */
    it.each<[string, (text: string) => unknown, string, number, number]>([
      ["resume", (text) => `${text}.json`, "resume", 255, 5],
      ["outputHome", (text) => `/${text}`, "outputHome", 255, 1],
      ["processedLabel", (text) => text, "processedLabel", 225, 0],
      [
        "profile",
        (text) => ({ personalFacts: [text] }),
        "profile/personalFacts/0",
        200,
        0,
      ],
      ["senders", (text) => [`${text}.com`], "senders/0", 100, 4],
      ["blacklist", (text) => [text], "blacklist/0", 80, 0],
      [
        "aliases",
        (text) => [{ name: text, aliases: ["Acme"] }],
        "aliases/0/name",
        80,
        0,
      ],
      [
        "aliases",
        (text) => [{ name: "Acme", aliases: [text] }],
        "aliases/0/aliases/0",
        80,
        0,
      ],
      ["ignoredTitles", (text) => [text], "ignoredTitles/0", 60, 0],
      ["blacklistReasons", (text) => [text], "blacklistReasons/0", 30, 0],
      ["ignoredTitleReasons", (text) => [text], "ignoredTitleReasons/0", 30, 0],
      ["automaticLow", (text) => [text], "automaticLow/0", 40, 0],
      ["inStateTooFar", (text) => [text], "inStateTooFar/0", 30, 0],
    ])(
      "should limit %s to %i characters at %s",
      (key, build, location, maximum, added) => {
        const ofLength = (length: number) => build("a".repeat(length - added));

        assert.deepStrictEqual(linesWith(key, ofLength(maximum)), []);
        assert.deepStrictEqual(linesWith(key, ofLength(maximum + 1)), [
          `${location} Expected a value with a length of at most ${String(maximum)}`,
        ]);
      },
    );
  });

  describe("numbers", () => {
    it.each<[string, string, number, string]>([
      ["matchPercentages", "medium", 0, "Expected a value between 1 and 100"],
      ["matchPercentages", "high", 101, "Expected a value between 1 and 100"],
      ["matchPercentages", "medium", 60.5, "Expected an integer"],
      ["matchLimits", "high", -1, "Expected a value between 0 and 10"],
      ["matchLimits", "medium", 11, "Expected a value between 0 and 10"],
      ["matchLimits", "high", 1.5, "Expected an integer"],
      [
        "minimumSalary",
        "hourly",
        49,
        "Expected a value greater than or equal to 50",
      ],
      [
        "minimumSalary",
        "yearly",
        103999,
        "Expected a value greater than or equal to 104000",
      ],
      ["minimumSalary", "hourly", 85.5, "Expected an integer"],
    ])("should report %s/%s of %s", (key, field, value, message) => {
      assert.deepStrictEqual(
        linesWith(key, { ...valid[key as "matchLimits"], [field]: value }),
        [`${key}/${field} ${message}`],
      );
    });

    it.each<[string, Record<string, number>]>([
      ["matchPercentages", { medium: 1, high: 100 }],
      ["matchLimits", { medium: 10, high: 0 }],
      ["minimumSalary", { hourly: 50, yearly: 104000 }],
    ])("should accept %s at its bounds %j", (key, value) => {
      assert.deepStrictEqual(linesWith(key, value), []);
    });
  });

  describe("list lengths", () => {
    it("should report an empty senders list", () => {
      assert.deepStrictEqual(linesWith("senders", []), [
        "senders Expected a value with a length of at least 1",
      ]);
    });

    it("should report an alias group with no aliases", () => {
      assert.deepStrictEqual(
        linesWith("aliases", [{ name: "Acme", aliases: [] }]),
        ["aliases/0/aliases Expected a value with a length of at least 1"],
      );
    });

    it("should accept every other list empty", () => {
      assert.deepStrictEqual(
        linesFor({
          ...valid,
          profile: { personalFacts: [] },
          blacklist: [],
          aliases: [],
          ignoredTitles: [],
          blacklistReasons: [],
          ignoredTitleReasons: [],
          automaticLow: [],
          inStateTooFar: [],
        }),
        [],
      );
    });
  });
});
