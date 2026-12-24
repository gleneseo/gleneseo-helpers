import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised after a whole Emails folder has been gone through, when one or more
 * of its Job posting emails could not be parsed
 */
class UnparsedEmailsError extends Schema.TaggedError<UnparsedEmailsError>()(
  "UnparsedEmailsError",
  {
    /** The path of the Emails folder */
    path: FilePath,
    /** The number of Job posting emails that could not be parsed */
    unparsed: Schema.Natural,
    /** The number of Job posting emails in the Emails folder */
    total: Schema.Natural,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 89;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default UnparsedEmailsError;
