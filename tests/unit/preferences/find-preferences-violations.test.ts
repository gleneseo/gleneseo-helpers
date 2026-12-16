import { readFileSync } from "node:fs";
import { assert, describe, it } from "@effect/vitest";
import findPreferencesViolations from "../../../src/preferences/find-preferences-violations.js";
import example from "../../../preferences.example.json" with { type: "json" };
import { violationLines } from "../../support/preferences-violation-lines.js";

/** Finds every violation in the given input, as `<location> <message>` lines */
const linesFor = (input: unknown) =>
  violationLines(findPreferencesViolations(input));

describe("findPreferencesViolations", () => {
  it("should find no violations in the example Preferences file, a copy of job-tracking's", () => {
    assert.deepStrictEqual(linesFor(example), []);
  });

  it("should match the example Preferences file shown in the README", () => {
    const readme = readFileSync("README.md", "utf8");
    const shown =
      /preferences\.example\.json\)[^`]*```json\n([\s\S]*?)\n```/.exec(
        readme,
      )?.[1];

    assert.isDefined(shown, "the README shows no example Preferences file");
    assert.deepStrictEqual(JSON.parse(shown), example);
  });

  it("should report every violation of every rule in one list, sorted by location", () => {
    assert.deepStrictEqual(
      linesFor({
        ...example,
        resume: "resume.txt",
        matchPercentages: { medium: 90, high: 80 },
        matchLimits: { medium: 2, high: 2 },
        minimumSalary: { hourly: 100, yearly: 180000 },
        blacklist: ["Acme", "acme"],
        aliases: [{ name: "Acme", aliases: ["ACME"] }],
        colour: "blue",
      }),
      [
        'aliases/0/aliases/0 Repeats aliases/0/name ("Acme"), ignoring case',
        'blacklist/1 Repeats blacklist/0 ("Acme"), ignoring case',
        "colour Expected no excess property",
        "matchLimits/high Expected less than matchLimits/medium (2)",
        "matchPercentages/medium Expected less than matchPercentages/high (80)",
        "minimumSalary/yearly Expected at least minimumSalary/hourly (100) times 2080, which is 208000",
        "resume Expected a path ending in .json",
      ],
    );
  });

  it("should sort locations key by key, keeping the order of violations at the same location", () => {
    assert.deepStrictEqual(
      linesFor({
        ...example,
        blacklist: ["Acme", "Acme Labs", "acme", "Acme!"],
        matchPercentages: { medium: 101, high: 80 },
        "a-b": 1,
      }),
      [
        "a-b Expected no excess property",
        'blacklist/2 Repeats blacklist/0 ("Acme"), ignoring case',
        "blacklist/3 Expected a company name: a letter or digit, then letters, digits, spaces or & + , . ' ( ) -",
        "matchPercentages/medium Expected a value between 1 and 100",
        "matchPercentages/medium Expected less than matchPercentages/high (80)",
      ],
    );
  });

  it("should report a value whose type is wrong once", () => {
    assert.deepStrictEqual(
      linesFor({
        ...example,
        matchPercentages: { medium: "90", high: 80 },
        blacklist: [1, 1],
      }),
      [
        "blacklist/0 Expected string",
        "blacklist/1 Expected string",
        "matchPercentages/medium Expected number",
      ],
    );
  });

  it("should report a file that is not an object once, at (root)", () => {
    assert.deepStrictEqual(linesFor([]), ["(root) Expected object"]);
  });
});
