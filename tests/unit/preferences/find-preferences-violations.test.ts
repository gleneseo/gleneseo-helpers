import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path, PlatformError, Record } from "effect";
import findPreferencesViolations from "../../../src/preferences/find-preferences-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";
import FilePath from "../../../src/helpers/file-path.js";

/** A Preferences file that follows every rule, covering every optional key */
const valid = {
  resume: "/path/to/resume.json",
  matchPercentages: { medium: 60, high: 80 },
  matchLimits: { medium: 4, high: 2 },
  domains: ["@linkedin.com", "alerts@ziprecruiter.com"],
  minimumSalary: { hourly: 85, yearly: 180000 },
  blacklist: ["Example Corp"],
  aliases: [{ name: "Example Corp", aliases: ["Example Corp, Inc."] }],
  ignoredTitles: ["Engineering Manager", "C++ Lead-Engineer 2"],
  blacklistReasons: ["Crypto"],
  ignoredTitleReasons: ["Wrong discipline"],
  automaticLow: ["blockchain"],
  inStateTooFar: ["San Francisco"],
};

/**
 * Finds the violations in the given input, formatted as printed lines, in a
 * file system in which only the valid resume exists
 */
const linesFor = (input: unknown) =>
  findPreferencesViolations(
    FilePath.make("/config/preferences.json"),
    input,
  ).pipe(
    Effect.map((violations) => violations.map(formatPreferencesViolation)),
    Effect.provide(
      Layer.mergeAll(
        FileSystem.layerNoop({
          stat: (path) =>
            path === valid.resume
              ? Effect.succeed({ type: "File" } as FileSystem.File.Info)
              : Effect.fail(
                  PlatformError.systemError({
                    _tag: "NotFound",
                    module: "FileSystem",
                    method: "stat",
                    pathOrDescriptor: path,
                  }),
                ),
        }),
        Path.layer,
      ),
    ),
  );

describe("findPreferencesViolations", () => {
  it.effect("should find no violations in a valid Preferences file", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor(valid), []);
    }),
  );

  it.effect(
    "should find no violations when only the required keys are present",
    () =>
      Effect.gen(function* () {
        const {
          resume,
          matchPercentages,
          matchLimits,
          domains,
          minimumSalary,
        } = valid;

        assert.deepStrictEqual(
          yield* linesFor({
            resume,
            matchPercentages,
            matchLimits,
            domains,
            minimumSalary,
          }),
          [],
        );
      }),
  );

  it.effect.each<keyof typeof valid>([
    "resume",
    "matchPercentages",
    "matchLimits",
    "domains",
    "minimumSalary",
  ])("should report a missing required %s key", (key) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor(Record.remove(valid, key)), [
        `${key} Missing key`,
      ]);
    }),
  );

  it.effect("should report an extra key at the root", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor({ ...valid, colour: "blue" }), [
        "colour Expected no excess property",
      ]);
    }),
  );

  it.effect("should report an extra key inside a nested object", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          minimumSalary: { hourly: 85, yearly: 180000, monthly: 15000 },
        }),
        ["minimumSalary/monthly Expected no excess property"],
      );
    }),
  );

  it.effect("should report a Preferences file that is not an object", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor([]), ["(root) Expected object"]);
    }),
  );

  it.effect("should report a value of the wrong type", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor({ ...valid, resume: 42 }), [
        "resume Expected string",
      ]);
    }),
  );

  it.effect("should report an empty string", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor({ ...valid, resume: "" }), [
        "resume Expected a value with a length of at least 1",
      ]);
    }),
  );

  it.effect("should report an empty string inside a list", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, automaticLow: ["blockchain", ""] }),
        ["automaticLow/1 Expected a value with a length of at least 1"],
      );
    }),
  );

  it.effect.each<[number, string]>([
    [0, "Expected a value between 1 and 100"],
    [101, "Expected a value between 1 and 100"],
    [60.5, "Expected an integer"],
  ])("should report a match percentage of %s", ([medium, message]) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, matchPercentages: { medium, high: 80 } }),
        [`matchPercentages/medium ${message}`],
      );
    }),
  );

  it.effect("should accept match percentages of 1 and 100", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          matchPercentages: { medium: 1, high: 100 },
        }),
        [],
      );
    }),
  );

  it.effect.each<[string, string, number, string]>([
    ["matchLimits", "high", -1, "Expected a value greater than or equal to 0"],
    ["matchLimits", "medium", 1.5, "Expected an integer"],
    [
      "minimumSalary",
      "yearly",
      -1,
      "Expected a value greater than or equal to 0",
    ],
    ["minimumSalary", "hourly", 85.5, "Expected an integer"],
  ])("should report %s/%s of %s", ([field, key, value, message]) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          [field]: { ...valid[field as "matchLimits"], [key]: value },
        }),
        [`${field}/${key} ${message}`],
      );
    }),
  );

  it.effect("should accept limits and salaries of 0", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          matchLimits: { medium: 0, high: 0 },
          minimumSalary: { hourly: 0, yearly: 0 },
        }),
        [],
      );
    }),
  );

  it.effect.each(["Engineering, Manager", "Lead_Engineer", "Ingeniero/a"])(
    "should report the ignored title %s that breaks the pattern",
    (title) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({
            ...valid,
            ignoredTitles: ["Engineering Manager", title],
          }),
          [
            "ignoredTitles/1 Expected a job title of only letters, numbers, spaces, hyphens and plus signs",
          ],
        );
      }),
  );

  it.effect("should report an in-state city that contains a comma", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, inStateTooFar: ["San Francisco, CA"] }),
        ["inStateTooFar/0 Expected a city name without commas"],
      );
    }),
  );

  it.effect.each(["domains", "blacklistReasons", "ignoredTitleReasons"])(
    "should report repeated items in %s, which must be unique",
    (field) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({ ...valid, [field]: ["a.com", "a.com"] }),
          [`${field} Expected an array with unique items`],
        );
      }),
  );

  it.effect.each([
    "blacklist",
    "automaticLow",
    "ignoredTitles",
    "inStateTooFar",
  ])("should accept repeated items in %s, which need not be unique", (field) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, [field]: ["Same", "Same"] }),
        [],
      );
    }),
  );

  it.effect("should report an empty domains list", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor({ ...valid, domains: [] }), [
        "domains Expected a value with a length of at least 1",
      ]);
    }),
  );

  it.effect("should report a domains entry that is not a valid Sender", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, domains: ["@linkedin.com", ""] }),
        ["domains/1 Expected a value with a length of at least 1"],
      );
    }),
  );

  it.effect("should report an aliases entry that is missing its name", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, aliases: [{ aliases: [] }] }),
        ["aliases/0/name Missing key"],
      );
    }),
  );

  it.effect("should report every violation in the file in one list", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...Record.remove(valid, "resume"),
          matchPercentages: { medium: 0, high: 80 },
          domains: [],
          extra: true,
        }),
        [
          "extra Expected no excess property",
          "resume Missing key",
          "matchPercentages/medium Expected a value between 1 and 100",
          "domains Expected a value with a length of at least 1",
        ],
      );
    }),
  );

  it.effect(
    "should report a missing resume file after the schema violations",
    () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({
            ...valid,
            resume: "missing.json",
            domains: [],
          }),
          [
            "domains Expected a value with a length of at least 1",
            "resume No resume file found at /config/missing.json",
          ],
        );
      }),
  );
});
