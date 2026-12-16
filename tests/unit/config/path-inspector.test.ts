import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Layer } from "effect";
import PathInspector from "../../../src/config/path-inspector.js";
import FilePath from "../../../src/helpers/file-path.js";
import statFiles, { type StatOutcome } from "../setup/stat-files.js";

const home = FilePath.make("/home/test");

/**
 * Makes a path inspector with `home` as the home directory, in a file system
 * in which only the given paths exist, with the given types, or fail to stat
 * with the given error
 */
const makeLayer = (files: Record<string, StatOutcome>) =>
  PathInspector.layerWith(() => home).pipe(
    Layer.provide(FileSystem.layerNoop({ stat: statFiles(files) })),
  );

/** Inspects the given path in a file system holding only the given files */
const inspect = (path: string, files: Record<string, StatOutcome>) =>
  Effect.gen(function* () {
    const inspector = yield* PathInspector;
    return yield* inspector.inspectFile(FilePath.make(path));
  }).pipe(Effect.provide(makeLayer(files)));

describe("PathInspector", () => {
  it.effect("should report the home directory it was built with", () =>
    Effect.gen(function* () {
      const inspector = yield* PathInspector;
      const homeDirectory: typeof FilePath.Type =
        yield* inspector.homeDirectory();
      assert.strictEqual(homeDirectory, home);
    }).pipe(Effect.provide(makeLayer({}))),
  );

  it.effect.each<[string, StatOutcome | undefined, string]>([
    ["a regular file", "File", "RegularFile"],
    ["a directory", "Directory", "NotRegularFile"],
    ["a missing path", undefined, "Missing"],
  ])("should inspect %s", ([, outcome, tag]) =>
    Effect.gen(function* () {
      const inspection = yield* inspect(
        "/f",
        outcome === undefined ? {} : { "/f": outcome },
      );
      assert.strictEqual(inspection._tag, tag);
    }),
  );

  it.effect(
    "should report a path it cannot stat with the reason it could not",
    () =>
      Effect.gen(function* () {
        const inspection = yield* inspect("/f", { "/f": "PermissionDenied" });
        assert.strictEqual(inspection._tag, "Uncheckable");
        if (inspection._tag === "Uncheckable") {
          assert.strictEqual(inspection.error.reason._tag, "PermissionDenied");
        }
      }),
  );
});
