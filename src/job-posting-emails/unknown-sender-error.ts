import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when no parser handles the sender of the Job posting email
 */
class UnknownSenderError extends Schema.TaggedError<UnknownSenderError>()(
  "UnknownSenderError",
  {
    /** The path of the email file */
    path: FilePath,
    /** The email's sender, or none when it names none */
    sender: Schema.Option(Schema.String),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 82;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default UnknownSenderError;
