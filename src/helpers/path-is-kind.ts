import { Effect, FileSystem } from "effect";
import FilePath from "./file-path.js";

/**
 * Tells whether a path names an existing entry of the given kind. A path
 * whose stat fails, because it does not exist or cannot be read, counts as
 * not of that kind.
 *
 * @param path - The path to check
 * @param kind - The kind the path must have, such as `File` or `Directory`
 * @returns An effect that resolves to true when the path is of that kind
 */
const pathIsKind = (
  path: typeof FilePath.Type,
  kind: FileSystem.File.Type,
): Effect.Effect<boolean, never, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    return yield* fileSystem.stat(path).pipe(
      Effect.map((info) => info.type === kind),
      Effect.orElseSucceed(() => false),
    );
  });

export default pathIsKind;
