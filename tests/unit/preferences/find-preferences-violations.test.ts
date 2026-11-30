import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path, PlatformError, Record } from "effect";
import findPreferencesViolations from "../../../src/preferences/find-preferences-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";
import FilePath from "../../../src/helpers/file-path.js";
import WellKnownFileLocator from "../../../src/config/well-known-file-locator.js";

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
      WellKnownFileLocator.layerWith(() => FilePath.make("/home/test")).pipe(
        Layer.provideMerge(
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

  it.effect("should report an extra key inside an aliases entry", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          aliases: [
            {
              name: "Example Corp",
              aliases: ["Example Corp, Inc."],
              note: "Acquired",
            },
          ],
        }),
        ["aliases/0/note Expected no excess property"],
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

  it.effect.each<[string, number, string]>([
    ["medium", 0, "Expected a value between 1 and 100"],
    ["high", 101, "Expected a value between 1 and 100"],
    ["medium", 60.5, "Expected an integer"],
  ])("should report a match percentage %s of %s", ([key, value, message]) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          matchPercentages: { ...valid.matchPercentages, [key]: value },
        }),
        [`matchPercentages/${key} ${message}`],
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
    ["matchLimits", "high", 1.5, "Expected an integer"],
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

  it.effect("should accept a High match limit and salaries of 0", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          matchLimits: { medium: 1, high: 0 },
          minimumSalary: { hourly: 0, yearly: 0 },
        }),
        [],
      );
    }),
  );

  it.effect("should report an empty ignored title on a single line", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({
          ...valid,
          ignoredTitles: ["Engineering Manager", ""],
        }),
        [
          "ignoredTitles/1 Expected a job title of only letters, numbers, spaces, hyphens and plus signs",
        ],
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

  it.effect.each(["blacklistReasons", "ignoredTitleReasons"])(
    "should report each repeated item in %s once, even when another item is invalid",
    (field) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({ ...valid, [field]: ["Same", "Same", ""] }),
          [
            `${field}/2 Expected a value with a length of at least 1`,
            `${field}/1 Duplicates ${field}/0`,
          ],
        );
      }),
  );

  it.effect.each([
    "domains",
    "blacklist",
    "automaticLow",
    "ignoredTitles",
    "inStateTooFar",
  ])("should report each repeated item in %s once, ignoring case", (field) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ ...valid, [field]: ["Same", "Same", "SAME"] }),
        [
          `${field}/1 Duplicates ${field}/0 (ignoring case)`,
          `${field}/2 Duplicates ${field}/0 (ignoring case)`,
        ],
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
    "should report match values that are not strictly ordered alongside the schema violations",
    () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({
            ...valid,
            resume: "",
            matchPercentages: { medium: 80, high: 80 },
            matchLimits: { medium: 2, high: 4 },
          }),
          [
            "resume Expected a value with a length of at least 1",
            "matchPercentages Expected medium to be below high",
            "matchLimits Expected high to be below medium",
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
