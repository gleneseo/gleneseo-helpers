import { assert, describe, it } from "@effect/vitest";
import findMatchOrderingViolations from "../../../src/preferences/find-match-ordering-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";

/** Finds the match ordering violations in the given input, formatted as printed lines */
const linesFor = (input: unknown) =>
  findMatchOrderingViolations(input).map(formatPreferencesViolation);

describe("findMatchOrderingViolations", () => {
  it.each([
    [80, 80],
    [90, 80],
  ])(
    "should report match percentages with medium %s not below high %s",
    (medium, high) => {
      assert.deepStrictEqual(
        linesFor({
          matchPercentages: { medium, high },
          matchLimits: { medium: 4, high: 2 },
        }),
        ["matchPercentages Expected medium to be below high"],
      );
    },
  );

  it.each([
    [2, 2],
    [4, 2],
  ])(
    "should report match limits with high %s not below medium %s",
    (high, medium) => {
      assert.deepStrictEqual(
        linesFor({
          matchPercentages: { medium: 60, high: 80 },
          matchLimits: { medium, high },
        }),
        ["matchLimits Expected high to be below medium"],
      );
    },
  );

  it("should find no violations when both pairs are strictly ordered", () => {
    assert.deepStrictEqual(
      linesFor({
        matchPercentages: { medium: 79, high: 80 },
        matchLimits: { medium: 3, high: 2 },
      }),
      [],
    );
  });

  it("should report both pairs when neither is strictly ordered", () => {
    assert.deepStrictEqual(
      linesFor({
        matchPercentages: { medium: 80, high: 60 },
        matchLimits: { medium: 2, high: 4 },
      }),
      [
        "matchPercentages Expected medium to be below high",
        "matchLimits Expected high to be below medium",
      ],
    );
  });

  it.each<[string, unknown]>([
    ["a file that is not an object", []],
    ["a file without either pair", {}],
    [
      "pairs whose values are not numbers",
      {
        matchPercentages: { medium: "80", high: 60 },
        matchLimits: { high: 4 },
      },
    ],
  ])("should ignore %s, which only the schema rule reports", (_, input) => {
    assert.deepStrictEqual(linesFor(input), []);
  });

  it("should check one pair when the other can't be read", () => {
    assert.deepStrictEqual(
      linesFor({ matchPercentages: null, matchLimits: { medium: 2, high: 4 } }),
      ["matchLimits Expected high to be below medium"],
    );
  });
});
