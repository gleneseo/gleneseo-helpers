import { assert, describe, it } from "@effect/vitest";
import findRepeatViolations from "../../../src/preferences/find-repeat-violations.js";
import { formatViolationPath } from "../../../src/preferences/format-preferences-violation.js";

/** Finds the repeat violations in the given input, as `<location> <message>` lines */
const linesFor = (input: unknown) =>
  findRepeatViolations(input).map(
    ({ path, message }) => `${formatViolationPath(path)} ${message}`,
  );

describe("findRepeatViolations", () => {
  describe("lists", () => {
    it.each([
      "domains",
      "blacklist",
      "ignoredTitles",
      "blacklistReasons",
      "ignoredTitleReasons",
      "automaticLow",
      "inStateTooFar",
    ])("should report each later repeat in %s, ignoring case", (key) => {
      assert.deepStrictEqual(
        linesFor({ [key]: ["Same", "Other", "sAME", "other", "SAME"] }),
        [
          `${key}/2 Repeats ${key}/0 ("Same"), ignoring case`,
          `${key}/3 Repeats ${key}/1 ("Other"), ignoring case`,
          `${key}/4 Repeats ${key}/0 ("Same"), ignoring case`,
        ],
      );
    });

    it("should report each later repeat in profile/personalFacts, ignoring case", () => {
      assert.deepStrictEqual(
        linesFor({ profile: { personalFacts: ["US citizen", "us Citizen"] } }),
        [
          'profile/personalFacts/1 Repeats profile/personalFacts/0 ("US citizen"), ignoring case',
        ],
      );
    });

    it("should accept the same value in different lists", () => {
      assert.deepStrictEqual(
        linesFor({
          blacklist: ["Acme"],
          ignoredTitles: ["Acme"],
          blacklistReasons: ["Crypto"],
          ignoredTitleReasons: ["Crypto"],
          profile: { personalFacts: ["Acme"] },
        }),
        [],
      );
    });

    it("should accept lists without repeats", () => {
      assert.deepStrictEqual(
        linesFor({
          domains: ["linkedin.com", "alerts@ziprecruiter.com"],
          blacklist: ["Acme", "Acme Labs"],
          profile: { personalFacts: ["US citizen", "Lives in Los Angeles"] },
        }),
        [],
      );
    });
  });

  describe("alias groups", () => {
    it("should report a group name that repeats another group's name, ignoring case", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [
            { name: "Acme", aliases: ["Acme Inc."] },
            { name: "ACME", aliases: ["Acme Labs"] },
          ],
        }),
        ['aliases/1/name Repeats aliases/0/name ("Acme"), ignoring case'],
      );
    });

    it("should report a group's name listed among its own aliases", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [{ name: "Acme", aliases: ["Acme Inc.", "acme"] }],
        }),
        ['aliases/0/aliases/1 Repeats aliases/0/name ("Acme"), ignoring case'],
      );
    });

    it("should report an alias that repeats an alias of another group", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [
            { name: "Acme", aliases: ["Acme Inc."] },
            { name: "Acme Labs", aliases: ["ACME INC."] },
          ],
        }),
        [
          'aliases/1/aliases/0 Repeats aliases/0/aliases/0 ("Acme Inc."), ignoring case',
        ],
      );
    });

    it("should report a group name that repeats an alias of an earlier group", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [
            { name: "Acme", aliases: ["Acme Labs"] },
            { name: "Acme Labs", aliases: ["Acme Labs, Inc."] },
          ],
        }),
        [
          'aliases/1/name Repeats aliases/0/aliases/0 ("Acme Labs"), ignoring case',
        ],
      );
    });

    it("should report an alias repeated within its group", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [{ name: "Acme", aliases: ["Acme Inc.", "Acme Inc."] }],
        }),
        [
          'aliases/0/aliases/1 Repeats aliases/0/aliases/0 ("Acme Inc."), ignoring case',
        ],
      );
    });

    it("should accept groups whose names all differ", () => {
      assert.deepStrictEqual(
        linesFor({
          aliases: [
            { name: "Acme", aliases: ["Acme Inc."] },
            { name: "Acme Labs", aliases: ["Acme Labs, Inc."] },
          ],
        }),
        [],
      );
    });
  });

  it.each<[string, unknown]>([
    ["a file that is not an object", ["Same", "same"]],
    ["lists that are not lists", { blacklist: "Same", aliases: {} }],
    ["a profile that is not an object", { profile: ["Same", "same"] }],
    [
      "entries that are not strings",
      { blacklist: [1, 1, null, null], profile: { personalFacts: [{}, {}] } },
    ],
    [
      "alias groups and names that are not the expected shape",
      {
        aliases: [
          "Acme",
          "Acme",
          { name: 1, aliases: [1] },
          { name: 1, aliases: "1" },
        ],
      },
    ],
  ])("should skip %s, which the schema reports", (_, input) => {
    assert.deepStrictEqual(linesFor(input), []);
  });

  it("should still compare the alias group names that are strings", () => {
    assert.deepStrictEqual(
      linesFor({
        aliases: [{ aliases: ["Acme"] }, { name: "acme", aliases: 1 }],
      }),
      ['aliases/1/name Repeats aliases/0/aliases/0 ("Acme"), ignoring case'],
    );
  });
});
