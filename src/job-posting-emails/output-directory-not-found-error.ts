import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Output directory does not exist, cannot be read, or its path names something other than a folder; the Helper never creates it
 */
class OutputDirectoryNotFoundError extends Schema.TaggedError<OutputDirectoryNotFoundError>()(
  "OutputDirectoryNotFoundError",
  {
    /** The path given for the Output directory */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 101;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default OutputDirectoryNotFoundError;
