import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the output folder does not exist, cannot be read, or its path names something other than a folder; the Helper never creates it
 */
class OutputFolderNotFoundError extends Schema.TaggedError<OutputFolderNotFoundError>()(
  "OutputFolderNotFoundError",
  {
    /** The path given for the output folder */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 101;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default OutputFolderNotFoundError;
