import { assert, describe, it } from "@effect/vitest";
import findOrderingViolations from "../../../src/preferences/find-ordering-violations.js";
import { formatViolationPath } from "../../../src/preferences/format-preferences-violation.js";

/** Values that follow every ordering rule */
const ordered = {
  matchPercentages: { medium: 60, high: 80 },
  matchLimits: { medium: 4, high: 2 },
  minimumSalary: { hourly: 85, yearly: 180000 },
};

/** Finds the ordering violations in the given input, as `<location> <message>` lines */
const linesFor = (input: unknown) =>
  findOrderingViolations(input).map(
    ({ path, message }) => `${formatViolationPath(path)} ${message}`,
  );

describe("findOrderingViolations", () => {
  it("should find no violations when every pair is ordered", () => {
    assert.deepStrictEqual(linesFor(ordered), []);
  });

  it.each([
    [80, 80],
    [90, 80],
  ])(
    "should report matchPercentages/medium %i that is not less than high %i",
    (medium, high) => {
      assert.deepStrictEqual(
        linesFor({ ...ordered, matchPercentages: { medium, high } }),
        [
          `matchPercentages/medium Expected less than matchPercentages/high (${String(high)})`,
        ],
      );
    },
  );

  it.each([
    [2, 2],
    [4, 2],
  ])(
    "should report matchLimits/high %i that is not less than medium %i",
    (high, medium) => {
      assert.deepStrictEqual(
        linesFor({ ...ordered, matchLimits: { medium, high } }),
        [
          `matchLimits/high Expected less than matchLimits/medium (${String(medium)})`,
        ],
      );
    },
  );

  it("should report minimumSalary/yearly below hourly times 2080", () => {
    assert.deepStrictEqual(
      linesFor({ ...ordered, minimumSalary: { hourly: 100, yearly: 207999 } }),
      [
        "minimumSalary/yearly Expected at least minimumSalary/hourly (100) times 2080, which is 208000",
      ],
    );
  });

  it("should accept minimumSalary/yearly of exactly hourly times 2080", () => {
    assert.deepStrictEqual(
      linesFor({ ...ordered, minimumSalary: { hourly: 100, yearly: 208000 } }),
      [],
    );
  });

  it("should compare numbers that break other rules", () => {
    assert.deepStrictEqual(
      linesFor({
        matchPercentages: { medium: 150.5, high: 120 },
        matchLimits: { medium: 0, high: 0 },
        minimumSalary: { hourly: 1.5, yearly: 1 },
      }),
      [
        "matchPercentages/medium Expected less than matchPercentages/high (120)",
        "matchLimits/high Expected less than matchLimits/medium (0)",
        "minimumSalary/yearly Expected at least minimumSalary/hourly (1.5) times 2080, which is 3120",
      ],
    );
  });

  it.each<[string, unknown]>([
    ["a file that is not an object", []],
    [
      "values that are not numbers",
      {
        matchPercentages: { medium: "80", high: 60 },
        matchLimits: { medium: 2, high: null },
        minimumSalary: { hourly: 100, yearly: "1" },
      },
    ],
    [
      "missing values",
      {
        matchPercentages: { medium: 80 },
        matchLimits: { high: 4 },
        minimumSalary: {},
      },
    ],
    [
      "groups that are not objects",
      { matchPercentages: 1, matchLimits: [], minimumSalary: "x" },
    ],
  ])("should skip %s, which the schema reports", (_, input) => {
    assert.deepStrictEqual(linesFor(input), []);
  });
});
