import { Effect, FileSystem } from "effect";
import type FilePath from "./file-path.js";
import pathIsKind from "./path-is-kind.js";

/**
 * Creates a folder, with any missing parents, only when it is not already an
 * existing folder
 *
 * @param directory - The folder's path
 * @returns An effect that resolves once the folder exists, or fails with the
 * file system's error when it cannot be created
 */
const ensureDirectory = Effect.fn("ensure-directory")(function* (
  directory: typeof FilePath.Type,
) {
  if (yield* pathIsKind(directory, "Directory")) {
    return;
  }
  const fileSystem = yield* FileSystem.FileSystem;
  yield* fileSystem.makeDirectory(directory, { recursive: true });
});

export default ensureDirectory;
