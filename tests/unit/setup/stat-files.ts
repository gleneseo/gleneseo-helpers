import { Effect, FileSystem, PlatformError } from "effect";

/** What a stat of a path finds: an entry of the given type, or a failure */
type StatOutcome = "File" | "Directory" | "PermissionDenied";

/**
 * Makes a system error with the given reason for a file system method called
 * on a path
 *
 * @param reason - Why the call failed
 * @param method - The file system method that failed
 * @param pathOrDescriptor - The path the method was called on
 * @returns The system error the file system would fail with
 */
const systemError = (
  reason: "NotFound" | "PermissionDenied",
  method: string,
  pathOrDescriptor: string,
) =>
  PlatformError.systemError({
    _tag: reason,
    module: "FileSystem",
    method,
    pathOrDescriptor,
  });

/**
 * Makes a file system `stat` in which only the given paths exist, with the
 * given types, or fail to stat with the given error. Every other path fails
 * with a `NotFound` system error.
 *
 * @param files - The outcome of a stat of each path that is not missing
 * @returns A `stat` to pass to `FileSystem.layerNoop`
 */
const statFiles =
  (
    files: Readonly<Record<string, StatOutcome>>,
  ): FileSystem.FileSystem["stat"] =>
  (path) => {
    const outcome = files[path];
    return outcome === "File" || outcome === "Directory"
      ? Effect.succeed({ type: outcome } as FileSystem.File.Info)
      : Effect.fail(systemError(outcome ?? "NotFound", "stat", path));
  };

export type { StatOutcome };
export { systemError };
export default statFiles;
