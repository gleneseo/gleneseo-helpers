import { Runtime, Schema } from "effect";

/**
 * Raised when listing the Gmail labels or adding a Label to a message fails
 * for any reason other than the ones with their own error
 */
class GmailLabelRequestError extends Schema.TaggedError<GmailLabelRequestError>()(
  "GmailLabelRequestError",
  {
    /** The underlying error that caused the request to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 58;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailLabelRequestError;
