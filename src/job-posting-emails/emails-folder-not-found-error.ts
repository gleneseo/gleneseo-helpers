import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Emails folder does not exist, cannot be read, or its path names something other than a folder
 */
class EmailsFolderNotFoundError extends Schema.TaggedError<EmailsFolderNotFoundError>()(
  "EmailsFolderNotFoundError",
  {
    /** The path given for the Emails folder */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 100;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default EmailsFolderNotFoundError;
