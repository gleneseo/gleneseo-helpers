import nodePath from "node:path";
import os from "node:os";
import { assert, describe, it } from "@effect/vitest";
import {
  ConfigProvider,
  Effect,
  FileSystem,
  Layer,
  Path,
  PlatformError,
} from "effect";
import findResumeViolations from "../../../src/preferences/find-resume-violations.js";
import formatPreferencesViolation from "../../../src/preferences/format-preferences-violation.js";
import FilePath from "../../../src/helpers/file-path.js";

const preferencesPath = FilePath.make("/config/preferences.json");
const home = "/home/test";

/**
 * Finds the resume violations in the given input, formatted as printed lines,
 * in a file system in which only the given paths exist, with the given types,
 * and with the given environment variables (by default `HOME` set to `home`)
 */
const linesFor = (
  input: unknown,
  files: Record<string, "File" | "Directory">,
  env: Record<string, string> = { HOME: home },
) =>
  findResumeViolations(preferencesPath, input).pipe(
    Effect.map((violations) => violations.map(formatPreferencesViolation)),
    Effect.provide(
      Layer.mergeAll(
        FileSystem.layerNoop({
          stat: (path) =>
            path in files
              ? Effect.succeed({ type: files[path] } as FileSystem.File.Info)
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
        ConfigProvider.layer(ConfigProvider.fromUnknown(env)),
      ),
    ),
  );

describe("findResumeViolations", () => {
  it.effect.each<[string, Record<string, string>]>([
    ["unset", {}],
    ["empty", { HOME: "" }],
  ])(
    "should expand a leading ~ to the operating system's home directory when HOME is %s",
    ([, env]) =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* linesFor(
            { resume: "~/resume.json" },
            { [nodePath.join(os.homedir(), "resume.json")]: "File" },
            env,
          ),
          [],
        );
      }),
  );

  it.effect("should report a resume path at which nothing exists", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* linesFor({ resume: "/path/to/resume.json" }, {}),
        ["resume No resume file found at /path/to/resume.json"],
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
