import os from "node:os";
import { Context, Effect, FileSystem, Layer, PlatformError } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * What is at a path: a regular file, something other than a regular file
 * (such as a directory), nothing, or an error that kept the path from being
 * checked (such as a permission denied)
 */
type FileInspection =
  | { readonly _tag: "RegularFile" }
  | { readonly _tag: "NotRegularFile" }
  | { readonly _tag: "Missing" }
  | {
      readonly _tag: "Uncheckable";
      /** Why the path could not be checked */
      readonly error: PlatformError.PlatformError;
    };

/**
 * Answers questions about paths on the user's machine: where the home
 * directory is, and what is at a given path
 */
class PathInspector extends Context.Service<
  PathInspector,
  {
    /**
     * Finds the current user's home directory, the one `~` stands for
     *
     * @returns An effect that resolves to the home directory's path
     */
    readonly homeDirectory: () => Effect.Effect<typeof FilePath.Type>;

    /**
     * Checks what is at a path, telling a regular file apart from anything
     * else, from nothing, and from a path that cannot be checked
     *
     * @param filePath - The path to check
     * @returns An effect that resolves to what is at the path
     */
    readonly inspectFile: (
      filePath: typeof FilePath.Type,
    ) => Effect.Effect<FileInspection>;
  }
>()("@app/PathInspector") {
  /**
   * Builds a layer that finds the home directory with the given lookup
   *
   * @param homeDirectory - Returns the current user's home directory, which
   * the layer brands as a `FilePath`
   */
  static readonly layerWith = (homeDirectory: () => string) =>
    Layer.effect(
      PathInspector,
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const getHomeDirectory = Effect.fn("path-inspector.home-directory")(
          function* () {
            return yield* Effect.sync(() => FilePath.make(homeDirectory()));
          },
        );

        const inspectFile = Effect.fn("path-inspector.inspect-file")(function* (
          filePath: typeof FilePath.Type,
        ) {
          return yield* fileSystem.stat(filePath).pipe(
            Effect.map((info): FileInspection =>
              info.type === "File"
                ? { _tag: "RegularFile" }
                : { _tag: "NotRegularFile" },
            ),
            Effect.catch((error): Effect.Effect<FileInspection> =>
              Effect.succeed(
                error.reason._tag === "NotFound"
                  ? { _tag: "Missing" }
                  : { _tag: "Uncheckable", error },
              ),
            ),
          );
        });

        return { homeDirectory: getHomeDirectory, inspectFile };
      }),
    );

  static readonly layer = PathInspector.layerWith(os.homedir);
}

export type { FileInspection };
export default PathInspector;
