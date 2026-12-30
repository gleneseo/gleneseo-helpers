import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the `parse-job-postings-folder` Helper cannot change its Output
 * directory: creating the `json-output` or `parser-output` folder, writing a
 * Job postings file or the Parser issues report, or removing the Parser issues
 * report of an earlier run
 */
class OutputDirectoryWriteError extends Schema.TaggedError<OutputDirectoryWriteError>()(
  "OutputDirectoryWriteError",
  {
    /** What the Helper was doing to the path when it failed */
    action: Schema.Literals(["create", "write", "remove"]),
    /** The path of the folder or file inside the Output directory */
    path: FilePath,
    /** The underlying error that caused the change to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 93;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;

  /**
   * Builds the function that wraps the file system's error from one change
   * to the Output directory, for `Effect.mapError`
   *
   * @param action - What the Helper was doing to the path
   * @param path - The path of the folder or file inside the Output directory
   * @returns The function from the underlying error to the error
   */
  static failed =
    (action: OutputDirectoryWriteError["action"], path: typeof FilePath.Type) =>
    (cause: unknown) =>
      new OutputDirectoryWriteError({ action, path, cause });
}

export default OutputDirectoryWriteError;
