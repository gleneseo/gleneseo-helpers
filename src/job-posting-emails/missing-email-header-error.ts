import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when a `.txt` Job posting email with Parsed postings lacks the
 * `Subject` or `Received` header every Parsed posting carries
 */
class MissingEmailHeaderError extends Schema.TaggedError<MissingEmailHeaderError>()(
  "MissingEmailHeaderError",
  {
    /** The path of the email file */
    path: FilePath,
    /** The name of the missing header (e.g. `Subject`) */
    header: Schema.String,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 85;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default MissingEmailHeaderError;
