import { Runtime, Schema } from "effect";

/**
 * Raised when the OAuth token file doesn't exist, so the `gmail` Helper has
 * nothing to use and the user has to run `gmail-authorize` first
 */
class GmailTokenMissingError extends Schema.TaggedError<GmailTokenMissingError>()(
  "GmailTokenMissingError",
  {
    /** The path where the OAuth token was expected */
    tokenPath: Schema.NonEmptyString,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 53;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailTokenMissingError;
