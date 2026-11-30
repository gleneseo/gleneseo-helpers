import { assert, describe, it } from "@effect/vitest";
import findDuplicateViolations from "../../../src/preferences/find-duplicate-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";

/** Finds the duplicate violations in the given input, formatted as printed lines */
const linesFor = (input: unknown) =>
  findDuplicateViolations(input).map(formatPreferencesViolation);

describe("findDuplicateViolations", () => {
  it.each([
    "domains",
    "blacklist",
    "ignoredTitles",
    "automaticLow",
    "inStateTooFar",
  ])("should report a case-insensitive duplicate in %s", (field) => {
    assert.deepStrictEqual(linesFor({ [field]: ["Same", "Other", "sAME"] }), [
      `${field}/2 Duplicates ${field}/0 (ignoring case)`,
    ]);
  });

  it.each(["blacklistReasons", "ignoredTitleReasons"])(
    "should report a case-sensitive duplicate in %s",
    (field) => {
      assert.deepStrictEqual(
        linesFor({ [field]: ["Same", "same", "Other", "Same"] }),
        [`${field}/3 Duplicates ${field}/0`],
      );
    },
  );

  it("should report each duplicate on its own line", () => {
    assert.deepStrictEqual(
      linesFor({ blacklist: ["Acme", "ACME", "Other", "acme"] }),
      [
        "blacklist/1 Duplicates blacklist/0 (ignoring case)",
        "blacklist/3 Duplicates blacklist/0 (ignoring case)",
      ],
    );
  });

  it("should find no violations in lists without duplicates", () => {
    assert.deepStrictEqual(
      linesFor({
        domains: ["@linkedin.com", "alerts@ziprecruiter.com"],
        blacklist: ["Acme", "Acme Labs"],
        ignoredTitles: ["Engineering Manager"],
        automaticLow: ["blockchain", "crypto"],
        inStateTooFar: ["San Francisco", "San Diego"],
        aliases: [
          { name: "Acme", aliases: ["Acme Inc"] },
          { name: "acme labs", aliases: [] },
        ],
      }),
      [],
    );
  });

  it.each([
    ["a non-object file", ["Same", "same"]],
    ["a list that is not an array", { blacklist: "Same, same" }],
    ["items that are not strings", { blacklist: [1, 1, null, null] }],
    [
      "aliases entries without a string name",
      { aliases: [{ name: 1 }, { name: 1 }, "Same", "Same", {}, {}] },
    ],
  ])("should ignore %s", (_, input) => {
    assert.deepStrictEqual(linesFor(input), []);
  });

  it("should locate a duplicate by its index among items that are not strings", () => {
    assert.deepStrictEqual(
      linesFor({ blacklist: ["Same", 5, "", "", "same"] }),
      [
        "blacklist/3 Duplicates blacklist/2 (ignoring case)",
        "blacklist/4 Duplicates blacklist/0 (ignoring case)",
      ],
    );
  });

  it("should report duplicates in a list when another list is not an array", () => {
    assert.deepStrictEqual(
      linesFor({ domains: "@linkedin.com", blacklist: ["Same", "same"] }),
      ["blacklist/1 Duplicates blacklist/0 (ignoring case)"],
    );
  });

  it("should compare aliases entries by name whatever their other keys", () => {
    assert.deepStrictEqual(
      linesFor({
        aliases: [
          { name: "Acme", note: "Acquired" },
          { name: "acme", aliases: 1 },
        ],
      }),
      ["aliases/1/name Duplicates aliases/0/name (ignoring case)"],
    );
  });

  it("should report an aliases entry whose name repeats", () => {
    assert.deepStrictEqual(
      linesFor({
        aliases: [
          { name: "Example Corp", aliases: ["Example"] },
          { name: "Other Corp", aliases: [] },
          { name: "Example Corp", aliases: ["Example Inc"] },
        ],
      }),
      ["aliases/2/name Duplicates aliases/0/name (ignoring case)"],
    );
  });

  it("should report an aliases entry whose name repeats ignoring case", () => {
    assert.deepStrictEqual(
      linesFor({
        aliases: [
          { name: "Acme", aliases: [] },
          { name: "acme", aliases: [] },
        ],
      }),
      ["aliases/1/name Duplicates aliases/0/name (ignoring case)"],
    );
  });
});
