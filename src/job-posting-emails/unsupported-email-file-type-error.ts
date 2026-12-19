import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the email file is neither a `.txt` nor an `.html` file
 */
class UnsupportedEmailFileTypeError extends Schema.TaggedError<UnsupportedEmailFileTypeError>()(
  "UnsupportedEmailFileTypeError",
  {
    /** The path of the email file */
    path: FilePath,
    /** The file's extension (e.g. `.eml`), or an empty string when it has none */
    extension: Schema.String,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 81;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default UnsupportedEmailFileTypeError;
