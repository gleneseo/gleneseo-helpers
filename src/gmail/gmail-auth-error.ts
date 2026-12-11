import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when authorizing with Gmail fails: reading the OAuth token, or running the browser consent flow and saving the OAuth token
 */
class GmailAuthError extends Schema.TaggedError<GmailAuthError>()(
  "GmailAuthError",
  {
    /** The path of the OAuth token */
    tokenPath: FilePath,
    /** The underlying error that caused the authorization to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 50;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailAuthError;
