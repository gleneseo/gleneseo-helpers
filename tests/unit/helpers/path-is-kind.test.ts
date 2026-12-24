import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, PlatformError } from "effect";
import FilePath from "../../../src/helpers/file-path.js";
import pathIsKind from "../../../src/helpers/path-is-kind.js";

const folder = FilePath.make("./folder");
const file = FilePath.make("./file.csv");
const missing = FilePath.make("./missing");
const unreadable = FilePath.make("./unreadable");

/** Fails a stat with a system error of the given tag */
const statFailure = (tag: "NotFound" | "PermissionDenied", path: string) =>
  Effect.fail(
    PlatformError.systemError({
      _tag: tag,
      module: "FileSystem",
      method: "stat",
      pathOrDescriptor: path,
    }),
  );

/** Provides a file system with one folder, one file, and one path whose stat is denied */
const provideFileSystem = Effect.provide(
  FileSystem.layerNoop({
    stat: (path) =>
      path === folder
        ? // a test double needs only the type of the stat result
          Effect.succeed({ type: "Directory" } as FileSystem.File.Info)
        : path === file
          ? // a test double needs only the type of the stat result
            Effect.succeed({ type: "File" } as FileSystem.File.Info)
          : path === unreadable
            ? statFailure("PermissionDenied", path)
            : statFailure("NotFound", path),
  }),
);

describe("pathIsKind", () => {
  it.effect(
    "should be true when the path is a folder and a folder is expected",
    () =>
      Effect.gen(function* () {
        assert.isTrue(yield* pathIsKind(folder, "Directory"));
      }).pipe(provideFileSystem),
  );

  it.effect(
    "should be true when the path is a file and a file is expected",
    () =>
      Effect.gen(function* () {
        assert.isTrue(yield* pathIsKind(file, "File"));
      }).pipe(provideFileSystem),
  );

  it.effect("should be false when the path is of another kind", () =>
    Effect.gen(function* () {
      assert.isFalse(yield* pathIsKind(file, "Directory"));
      assert.isFalse(yield* pathIsKind(folder, "File"));
    }).pipe(provideFileSystem),
  );

  it.effect("should be false when the path does not exist", () =>
    Effect.gen(function* () {
      assert.isFalse(yield* pathIsKind(missing, "File"));
    }).pipe(provideFileSystem),
  );

  it.effect("should be false when the path cannot be read", () =>
    Effect.gen(function* () {
      assert.isFalse(yield* pathIsKind(unreadable, "Directory"));
    }).pipe(provideFileSystem),
  );
});
