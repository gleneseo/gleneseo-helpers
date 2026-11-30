import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path, PlatformError } from "effect";
import findResumeViolations from "../../../src/preferences/find-resume-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";
import WellKnownFileLocator from "../../../src/config/well-known-file-locator.js";
import FilePath from "../../../src/helpers/file-path.js";

const preferencesPath = FilePath.make("/config/preferences.json");
const home = FilePath.make("/home/test");

/** What a stat of a path finds: an entry of the given type, or a failure */
type StatOutcome = "File" | "Directory" | "PermissionDenied";

/**
 * Finds the resume violations in the given input, formatted as printed lines,
 * with `home` as the home directory, in a file system in which only the
 * given paths exist, with the given types, or fail to stat with the given
 * error
 */
const linesFor = (input: unknown, files: Record<string, StatOutcome>) =>
  findResumeViolations(preferencesPath, input).pipe(
    Effect.map((violations) => violations.map(formatPreferencesViolation)),
    Effect.provide(
      Layer.mergeAll(
        WellKnownFileLocator.layerWith(() => home).pipe(
          Layer.provide(
            FileSystem.layerNoop({
              stat: (path) => {
                const outcome = files[path];
                return outcome === "File" || outcome === "Directory"
                  ? Effect.succeed({ type: outcome } as FileSystem.File.Info)
                  : Effect.fail(
                      PlatformError.systemError({
                        _tag: outcome ?? "NotFound",
                        module: "FileSystem",
                        method: "stat",
                        pathOrDescriptor: path,
                      }),
                    );
              },
            }),
          ),
          Layer.provide(Path.layer),
        ),
        Path.layer,
      ),
    ),
  );

describe("findResumeViolations", () => {
  it.effect("should report a resume path at which nothing exists", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ resume: "/path/to/resume.json" }, {}),
        ["resume No resume file found at /path/to/resume.json"],
      );
    }),
  );

  it.effect(
    "should report a resume path that cannot be checked, with the reason",
    () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor(
            { resume: "/path/to/resume.json" },
            { "/path/to/resume.json": "PermissionDenied" },
          ),
          [
            "resume Could not check the resume file at /path/to/resume.json (PermissionDenied)",
          ],
        );
      }),
  );

  it.effect("should find no violations when the resume is a regular file", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor(
          { resume: "/path/to/resume.json" },
          { "/path/to/resume.json": "File" },
        ),
        [],
      );
    }),
  );

  it.effect("should report a resume path that is a directory", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ resume: "/path/to" }, { "/path/to": "Directory" }),
        ["resume No resume file found at /path/to"],
      );
    }),
  );

  it.effect(
    "should resolve a relative resume path against the Preferences file's directory",
    () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor(
            { resume: "../data/resume.json" },
            { "/data/resume.json": "File" },
          ),
          [],
        );
        assert.deepStrictEqual(yield* linesFor({ resume: "resume.json" }, {}), [
          "resume No resume file found at /config/resume.json",
        ]);
      }),
  );

  it.effect.each(["~/resume.json", "~/./resume.json"])(
    "should expand a leading ~ in %s to the home directory",
    (resume) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({ resume }, { "/home/test/resume.json": "File" }),
          [],
        );
      }),
  );

  it.effect(
    "should expand a resume path of ~ alone to the home directory",
    () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor({ resume: "~" }, { "/home/test": "Directory" }),
          ["resume No resume file found at /home/test"],
        );
      }),
  );

  it.effect("should not expand a ~ that does not start the resume path", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ resume: "~other/resume.json" }, {}),
        ["resume No resume file found at /config/~other/resume.json"],
      );
    }),
  );

  it.effect.each<[string, unknown]>([
    ["a non-string resume", { resume: 42 }],
    ["an empty resume", { resume: "" }],
    ["a missing resume", {}],
    ["a Preferences file that is not an object", ["resume.json"]],
  ])("should ignore %s", ([, input]) =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* linesFor(input, {}), []);
    }),
  );
});
